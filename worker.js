// v34: "where": the city, country and network a request comes from, signed with YB_WORKER_KEY, for the sign-in mails (Apps Script v293). Open like health,
//      because it is asked before the sign-in. It tells the caller only about their own connection. Everything else is as in v33.
// v33: LOCK. When the Secret YB_WORKER_KEY exists, every action except health needs a pass from the app or from Apps Script (v286+).
//      Without that Secret the worker answers everyone, as before, so this file can go up before the app does. health shows locked: true / false.
//      testCreateInvoice is removed: opening its address created a real invoice for a real client. health no longer tells password lengths.
//      getDocument finds a new document by the app's own ID also through the list of the last days. listInvoices / listOpenInvoices include
//      today's invoices in Israel time, and listInvoices says so when a page failed, instead of giving a shorter list.
// app1/app2 bypass Caspit's FW+LB; app.caspit.biz blocks Cloudflare IPs (Caspit support, task 240174).
// Cloudflare Worker egress IPs rotate, so any single host can get blocked → try them in order and
// route subsequent calls through whichever host issued the token.
// v32: Caspit's app1 answered the login with a 404 error page (22/12/2026) and the worker treated it as a wrong password, so it stopped
//      without trying app2 / app. Now only 400 / 401 stop the login; a 403 / 404 / 5xx page, a timeout or a network error goes on to the
//      next host, and a second round follows if there is time. A GET that meets such a page mid-way logs in through another host and is
//      repeated once (a POST never is, so no document can be created twice). Errors are one short Hebrew line, not a piece of HTML.
// v31: createDocument email subject follows the document type and number + the right business name:
//      "קבלה 01/30243 | י.ב.אחזקות", "חשבונית מס 01/… | י.ב.אחזקות", "הצעת מחיר 01/… | י.ב.אחזקות".
//      It was always "הצעת מחיר מ-Y.B. אחזאות" (wrong type for receipts and invoices, and a typo in the name).
//      Optional input.EmailSubject overrides it. Receipts: default payment type is now 9 = bank transfer (4 is Visa Leumi).
// v28: getContacts returns full contact fields (Phone, Email, Address, City, OsekMorshe)
//      for display in the document creation UI.
const CASPIT_HOSTS = ['https://app1.caspit.biz/api/v1', 'https://app2.caspit.biz/api/v1', 'https://app.caspit.biz/api/v1'];
let activeBase = CASPIT_HOSTS[0];
const CASPIT_BASE_URL = CASPIT_HOSTS[0]; // legacy ref (health/back-compat)

let tokenCache = {
  token: '',
  expiresAt: 0
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Max-Age': '86400'
};

const ybOriginal = {
  async fetch(request, env) {
    try {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      const url = new URL(request.url);
      const action = url.searchParams.get('action') || 'health';

      if (action === 'health') {
        return json({ ok: true, service: 'yb-caspit-proxy', version: 'worker-proxy-34',
          hosts: CASPIT_HOSTS, activeBase: activeBase,
          hasUser: !!env.CASPIT_USER, hasPassword: !!env.CASPIT_PWD, hasOsekMorshe: !!env.CASPIT_OSEK_MORSHE, locked: !!env.YB_WORKER_KEY });
      }

      if (action === 'testAuth') {
        const token = await getCaspitToken(env, true);
        return json({ ok: true, tokenReceived: !!token, tokenLength: token.length });
      }

      if (action === 'getContacts') {
        const contacts = await getContacts(env);
        return json(contacts);
      }

      if (action === 'createContact') {
        if (request.method !== 'POST') return json({ status: 'error', error: 'createContact requires POST', warnings: [] }, 405);
        const body = await request.json();
        const result = await createContact(env, body);
        return json(result);
      }

      if (action === 'getDocument') {
        const rawId    = url.searchParams.get('documentId') || '';
        const number   = url.searchParams.get('number')     || '';
        const trxTypeId = url.searchParams.get('trxTypeId') || '16';

        const idsToTry = [];
        if (rawId) {
          idsToTry.push(rawId);
          if (!rawId.startsWith('doc')) idsToTry.push('doc' + rawId);
        }

        for (const id of idsToTry) {
          const res = await caspitFetch(env, `/Documents/${encodeURIComponent(id)}`, { method: 'GET' });
          if (res.ok) {
            const parsed = safeJson(await res.text());
            if (parsed && !parsed.ExceptionMessage) return json({ ok: true, rawResponse: parsed });
          }
        }

        if (/^YB-/i.test(rawId)) {   // v33: the app asks whether a document it sent exists
          const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
          for (let pg = 0; pg < 5; pg++) {
            const rl = await caspitFetch(env, `/Documents?trxTypeId=${encodeURIComponent(trxTypeId)}&datStart=${day(-5)}&datEnd=${day(2)}&page=${pg}`, { method: 'GET' });
            if (!rl.ok) break;
            const pl = safeJson(await rl.text()), rows = (pl && pl.Results) || [];
            const hit = rows.find(d => String(d.DocumentId || '').toLowerCase() === rawId.toLowerCase());
            if (hit) return json({ ok: true, rawResponse: hit });
            if (!rows.length || pg + 1 >= Number(pl.TotalPages || 1)) break;
          }
        }

        if (number) {
          const res2 = await caspitFetch(env, `/Documents?trxTypeId=${encodeURIComponent(trxTypeId)}&Number=${encodeURIComponent(number)}&page=0`, { method: 'GET' });
          if (res2.ok) {
            const parsed2 = safeJson(await res2.text());
            const results2 = parsed2 && parsed2.Results ? parsed2.Results : [];
            if (results2.length > 0) return json({ ok: true, rawResponse: results2[0] });
          }
          const res3 = await caspitFetch(env, `/Documents?trxTypeId=${encodeURIComponent(trxTypeId)}&Number=${encodeURIComponent(number)}&page=1`, { method: 'GET' });
          if (res3.ok) {
            const parsed3 = safeJson(await res3.text());
            const results3 = parsed3 && parsed3.Results ? parsed3.Results : [];
            if (results3.length > 0) return json({ ok: true, rawResponse: results3[0] });
          }
        }

        return json({ ok: false, error: `Document not found: id=${rawId} number=${number}` }, 404);
      }

      if (action === 'listDocuments') {
        const number = url.searchParams.get('number') || '';
        const page = url.searchParams.get('page') || '0';
        if (!number) return json({ ok: false, error: 'Missing number' }, 400);
        const result = await listDocuments(env, number, page);
        return json(result);
      }

      if (action === 'listDocsByDate') {
        const trxTypeId = url.searchParams.get('trxTypeId') || '';
        const datStart  = url.searchParams.get('datStart')  || '';
        const datEnd    = url.searchParams.get('datEnd')    || '';
        const page      = url.searchParams.get('page')      || '0';
        if (!trxTypeId) return json({ ok: false, error: 'Missing trxTypeId' }, 400);
        const res = await caspitFetch(env,
          `/Documents?trxTypeId=${encodeURIComponent(trxTypeId)}&datStart=${encodeURIComponent(datStart)}&datEnd=${encodeURIComponent(datEnd)}&page=${encodeURIComponent(page)}`,
          { method: 'GET' }
        );
        const text = await res.text();
        const parsed = safeJson(text);
        if (!res.ok) return json({ ok: false, error: `Caspit listDocsByDate HTTP ${res.status}`, rawResponse: parsed });
        const docs = Array.isArray(parsed) ? parsed : (parsed && parsed.Results ? parsed.Results : (parsed || []));
        return json(docs);
      }

      if (action === 'createDocument') {
        if (request.method !== 'POST') return json({ documentId: '', number: '', status: 'error', warnings: ['createDocument requires POST'], rawResponse: null }, 405);
        const body = await request.json();
        const result = await createDocument(env, body);
        return json(result);
      }

      if (action === 'getDocPdf') {
        const rawDocId = url.searchParams.get('docId') || '';
        const docNum   = url.searchParams.get('docNumber') || '';
        const trxType  = url.searchParams.get('trxTypeId') || '';
        if (!docNum) return json({ ok: false, error: 'Missing docNumber' }, 400);
        const token = await getCaspitToken(env);

        let lastStatus = 0;
        const tryPdf = async (docId) => {
          if (!docId) return null;
          const tk = tokenCache.token || token;   // v32: the search above may have moved to another host
          const u = `${activeBase}/Pdf/${encodeURIComponent(docId)}?token=${encodeURIComponent(tk)}&documentNumber=${encodeURIComponent(docNum)}&trxTypeId=${encodeURIComponent(trxType)}`;
          let r;
          try { r = await fetch(u, { headers: { 'Caspit-Token': tk } }); }
          catch(_) { return null; }
          lastStatus = r.status;
          if (!r.ok) return null;
          const buf = await r.arrayBuffer(); const bytes = new Uint8Array(buf);
          let isPdf = false, lim = Math.min(bytes.length, 16) - 3;
          for (let i = 0; i < lim; i++) { if (bytes[i]===0x25&&bytes[i+1]===0x50&&bytes[i+2]===0x44&&bytes[i+3]===0x46) { isPdf = true; break; } }
          if (!isPdf) return null;
          let b = ''; for (let i=0;i<bytes.length;i++) b+=String.fromCharCode(bytes[i]);
          return btoa(b);
        };

        try {
          const seqNum = docNum.includes('/') ? docNum.split('/').pop() : docNum;
          const cands = [];
          const push = (v) => { v = (v===0?'0':(v||'')); v = String(v); if (v && cands.indexOf(v) === -1) cands.push(v); };
          if (rawDocId) { push(rawDocId); if (!rawDocId.startsWith('doc')) push('doc' + rawDocId); }

          for (const pg of [0, 1]) {
            try {
              const lres = await caspitFetch(env, `/Documents?trxTypeId=${encodeURIComponent(trxType)}&Number=${encodeURIComponent(docNum)}&page=${pg}`, { method: 'GET' });
              if (!lres.ok) continue;
              const ldata = safeJson(await lres.text());
              const lresults = ldata && ldata.Results ? ldata.Results : (Array.isArray(ldata) ? ldata : []);
              const found = lresults.find(d => (d.Number||'') === docNum);
              if (found && found.DocumentId) {
                push(found.DocumentId);
                if (!String(found.DocumentId).startsWith('doc')) push('doc' + found.DocumentId);
              }
              if (found) break;
            } catch(_) {}
          }

          push('doc' + seqNum);
          push(seqNum);

          for (const id of cands) {
            const pdf = await tryPdf(id);
            if (pdf) return json({ ok: true, pdf });
          }

          return json({ ok: false, error: `PDF not found — num=${docNum} type=${trxType} lastStatus=${lastStatus} tried=[${cands.join(', ')}]` }, 200);
        } catch(pe) { return json({ ok: false, error: String(pe.message||pe) }, 200); }
      }

      if (action === 'listOpenInvoices') {
        const query = url.searchParams.get('query') || '';
        const today = new Date(), past = new Date(today);
        past.setFullYear(past.getFullYear() - 2);
        const datStart = past.toISOString().slice(0, 10), datEnd = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);   // v33: today in Israel is included

        const r0 = await caspitFetch(env, `/Documents?trxTypeId=1&datStart=${datStart}&datEnd=${datEnd}&page=0`, { method: 'GET' });
        const p0 = safeJson(await r0.text());
        if (!r0.ok) return json({ ok: false, error: `Caspit listOpenInvoices HTTP ${r0.status}`, rawResponse: p0 }, 500);
        const totalPages = parseInt((p0 && p0.TotalPages) || 1);
        let allDocs = (p0 && p0.Results) ? [...p0.Results] : [];

        const maxPage = Math.min(totalPages, 15);
        for (let pg = 1; pg < maxPage; pg++) {
          const rPg = await caspitFetch(env, `/Documents?trxTypeId=1&datStart=${datStart}&datEnd=${datEnd}&page=${pg}`, { method: 'GET' });
          const pPg = safeJson(await rPg.text());
          if (pPg && pPg.Results) allDocs.push(...pPg.Results);
        }

        allDocs = allDocs.filter(d => Number(d.TrxTypeId) === 1);

        let open = allDocs.filter(d => {
          const eff = (d.EffectiveTotal !== undefined && d.EffectiveTotal !== null) ? Number(d.EffectiveTotal) : Number(d.Total || 0);
          return eff > 0.5;
        });

        if (query) {
          const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 3);
          open = open.filter(doc => {
            const desc = [doc.CustomerBusinessName || '', doc.Number || '', doc.Details || '', doc.Comments || ''].join(' ').toLowerCase();
            return words.some(w => desc.includes(w));
          });
        }

        open.sort((a, b) => new Date(b.Date || 0) - new Date(a.Date || 0));

        const slim = open.slice(0, 60).map(d => ({
          DocumentId: d.DocumentId || '',
          Number: d.Number || '',
          CustomerId: d.CustomerId || '',
          CustomerBusinessName: d.CustomerBusinessName || '',
          Date: d.Date || '',
          Total: Number(d.Total || 0),
          EffectiveTotal: (d.EffectiveTotal !== undefined && d.EffectiveTotal !== null) ? Number(d.EffectiveTotal) : Number(d.Total || 0)
        }));
        return json(slim);
      }

      if (action === 'listInvoices') {
        const query = url.searchParams.get('query') || '';
        const today = new Date(), past = new Date(today);
        past.setFullYear(past.getFullYear() - 2);
        const datStart = past.toISOString().slice(0, 10), datEnd = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);   // v33: today in Israel is included

        const r0 = await caspitFetch(env, `/Documents?trxTypeId=1&datStart=${datStart}&datEnd=${datEnd}&page=0`, { method: 'GET' });
        const p0 = safeJson(await r0.text());
        if (!r0.ok) return json({ ok: false, error: `Caspit listInvoices HTTP ${r0.status}`, rawResponse: p0 }, 500);
        const totalPages = parseInt((p0 && p0.TotalPages) || 1);
        let allDocs = (p0 && p0.Results) ? [...p0.Results] : [];

        const maxPage = Math.min(totalPages, 20);
        for (let pg = 1; pg < maxPage; pg++) {
          const rPg = await caspitFetch(env, `/Documents?trxTypeId=1&datStart=${datStart}&datEnd=${datEnd}&page=${pg}`, { method: 'GET' });
          if (!rPg.ok) return json({ ok: false, error: `Caspit listInvoices HTTP ${rPg.status}` }, 500);   // v33: a missing page is not a full list
          const pPg = safeJson(await rPg.text());
          if (pPg && pPg.Results) allDocs.push(...pPg.Results);
        }

        allDocs = allDocs.filter(d => Number(d.TrxTypeId) === 1);

        if (query) {
          const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 3);
          allDocs = allDocs.filter(doc => {
            const desc = [doc.CustomerBusinessName || '', doc.Number || '', doc.Details || ''].join(' ').toLowerCase();
            return words.some(w => desc.includes(w));
          });
        }

        allDocs.sort((a, b) => new Date(b.Date || 0) - new Date(a.Date || 0));

        const slim = allDocs.slice(0, 300).map(d => ({
          DocumentId: d.DocumentId || '',
          Number: d.Number || '',
          CustomerId: d.CustomerId || '',
          CustomerBusinessName: d.CustomerBusinessName || '',
          Date: d.Date || '',
          Description: (function(){
            if (d.Details && String(d.Details).trim()) return String(d.Details).trim().slice(0, 200);
            var lns = (d.DocumentLines || []).map(function(l){ return (l.ProductName || l.Details || '').trim(); }).filter(Boolean);
            return lns.join(', ').slice(0, 200);
          })(),
          Total: Number(d.Total || 0),
          EffectiveTotal: (d.EffectiveTotal !== undefined && d.EffectiveTotal !== null) ? Number(d.EffectiveTotal) : Number(d.Total || 0)
        }));
        return json(slim);
      }
      if (action === 'searchQuotes') {
        const number = url.searchParams.get('number') || '';
        const query  = url.searchParams.get('query')  || '';
        const today = new Date(), past = new Date(today), future = new Date(today);
        past.setFullYear(past.getFullYear() - 2);
        future.setDate(future.getDate() + 2); // v30: buffer so quotes dated "today" (Israel TZ) aren't cut by a UTC datEnd
        const datStart = past.toISOString().slice(0, 10), datEnd = future.toISOString().slice(0, 10);
        const seq = (n) => { const m = String(n || '').match(/\d+/g); return m ? parseInt(m[m.length - 1], 10) : 0; };
        let results = [];

        if (number) {
          const r = await caspitFetch(env, `/Documents?trxTypeId=16&Number=${encodeURIComponent(number)}&page=0`, { method: 'GET' });
          const p = safeJson(await r.text());
          results = p && p.Results ? p.Results : (p && p.TrxTypeId === 16 ? [p] : []);
        } else {
          const r0 = await caspitFetch(env, `/Documents?trxTypeId=16&datStart=${datStart}&datEnd=${datEnd}&page=0`, { method: 'GET' });
          const p0 = safeJson(await r0.text());
          const totalPages = parseInt(p0 && p0.TotalPages || 1);
          let allDocs = (p0 && p0.Results) ? [...p0.Results] : [];

          const maxPage = Math.min(totalPages, 15); // v30: fetch ALL pages (was page 0 + last 2)
          for (let pg = 1; pg < maxPage; pg++) {
            const rPg = await caspitFetch(env, `/Documents?trxTypeId=16&datStart=${datStart}&datEnd=${datEnd}&page=${pg}`, { method: 'GET' });
            const pPg = safeJson(await rPg.text());
            if (pPg && pPg.Results) allDocs.push(...pPg.Results);
          }

          allDocs = allDocs.filter(d => d.TrxTypeId === 16);

          if (query) {
            const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 3);
            allDocs = allDocs.filter(doc => {
              const lines = (doc.DocumentLines || []).map(l => l.ProductName || l.Details || '').join(' ');
              const desc = [doc.Details || '', doc.Comments || '', lines, doc.CustomerBusinessName || '', doc.Number || ''].join(' ').toLowerCase();
              return words.some(w => desc.includes(w));
            });
          }

          allDocs.sort((a, b) => seq(b.Number) - seq(a.Number)); // v30: sort by quote NUMBER desc
          results = allDocs;
        }

        results = results.filter(d => d.TrxTypeId === 16);
        return json(results.slice(0, 30)); // v30: 30 (was 10)
      }

      if (action === 'debugQuotes') {
        const today = new Date(), past = new Date(today);
        past.setFullYear(past.getFullYear() - 1);
        const datStart = past.toISOString().slice(0,10), datEnd = today.toISOString().slice(0,10);
        const r = await caspitFetch(env, `/Documents?trxTypeId=16&datStart=${datStart}&datEnd=${datEnd}&page=0`, { method: 'GET' });
        const raw = await r.text();
        const p = safeJson(raw);
        const first = p && p.Results && p.Results[0] ? p.Results[0] : null;
        return json({ ok: true, totalPages: p && p.TotalPages, totalCount: p && p.TotalCount, firstDocAllFields: first, rawKeys: first ? Object.keys(first) : [] });
      }

      if (action === 'updateDocument') {
        if (request.method !== 'POST') return json({ error: 'POST required' }, 405);
        let body = await request.json();

        const docNumber = body.Number || '';
        if (docNumber) {
          try {
            const srRes = await caspitFetch(env, `/Documents?trxTypeId=16&Number=${encodeURIComponent(docNumber)}&page=0`, { method: 'GET' });
            const srData = safeJson(await srRes.text());
            const found = srData && srData.Results && srData.Results.find(d => d.Number === docNumber);
            if (found) {
              const realId = [found.DocumentId, found.AllocationNumber]
                .find(v => v && !/[֐-׿\/]/.test(String(v)));
              if (realId) body.DocumentId = realId;
              if (found.RowVersion) body.RowVersion = found.RowVersion;
              if (found.BusinessId) body.BusinessId = found.BusinessId;
              if (found.TrxCodeNumber) body.TrxCodeNumber = found.TrxCodeNumber;
              if (found.DocumentNumberBranch) body.DocumentNumberBranch = found.DocumentNumberBranch;
              if ((!body.DocumentLines || !body.DocumentLines.length) && found.DocumentLines && found.DocumentLines.length) {
                body.DocumentLines = found.DocumentLines;
              }
            }
          } catch(lookupErr) {}
        }

        // Whitelist only fields Caspit PUT accepts — sending readonly/computed fields causes 400
        const allowed = ['DocumentId','TrxTypeId','Date','CustomerId','CustomerBusinessName',
          'CustomerOsekMorshe','CustomerAddress','CustomerCity','CustomerPhone','CustomerEmail',
          'Details','Comments','DocumentLines','DocumentNumberBranch','DocumentSource',
          'TrxCodeNumber','ChargeVAT','RowVersion','BusinessId','RelatedDocuments'];
        const clean = {};
        allowed.forEach(k => { if (body[k] !== undefined) clean[k] = body[k]; });
        const res = await caspitFetch(env, '/Documents', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(clean)
        });
        const text = await res.text();
        const parsed = safeJson(text);
        if (!res.ok) return json({ ok: false, error: `Caspit HTTP ${res.status}`, rawResponse: parsed, sentDocumentId: body.DocumentId, docNumber }, 500);
        return json({ ok: true, rawResponse: parsed });
      }

      if (action === 'getLog') {
        const logid = url.searchParams.get('logid') || '';
        if (!logid) return json({ ok: false, error: 'Missing logid' }, 400);
        const res = await caspitFetch(env, `/Log?logid=${encodeURIComponent(logid)}`, { method: 'GET' });
        const text = await res.text();
        const parsed = safeJson(text);
        if (!res.ok) return json({ ok: false, error: `Caspit getLog HTTP ${res.status}`, rawResponse: parsed }, 200);
        const rec = parsed && parsed.Results && parsed.Results[0] ? parsed.Results[0] : parsed;
        return json({ ok: true, logId: logid, content: (rec && rec.Content) || '', record: rec, rawResponse: parsed });
      }

      return json({ ok: false, error: 'Unknown action', action }, 400);

    } catch (err) {
      return json({ documentId: '', number: '', status: 'error', warnings: [], error: String(err && err.message ? err.message : err), rawResponse: null }, 500);
    }
  }
};

async function getCaspitToken(env, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && tokenCache.token && tokenCache.expiresAt > now) return tokenCache.token;
  if (!env.CASPIT_USER) throw new Error('Missing secret CASPIT_USER');
  if (!env.CASPIT_PWD) throw new Error('Missing secret CASPIT_PWD');

  const _user = String(env.CASPIT_USER||'').trim();
  const _pwd  = String(env.CASPIT_PWD||'').trim();
  const _osek = String(env.CASPIT_OSEK_MORSHE||'').trim();

  const caspitQ = function(s){
    return String(s).replace(/[%&=+#?\s\\^`"'<>{}|\[\]]/g, function(ch){
      return '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0');
    });
  };
  let _qs = `user=${caspitQ(_user)}&pwd=${caspitQ(_pwd)}`;
  if (_osek) _qs += `&osekmorshe=${caspitQ(_osek)}`;

  const HEADERS = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  };
  const started = Date.now();
  let tried = [];
  for (let round = 0; round < 2; round++) {
    if (round > 0) { if (Date.now() - started > 9000) break; await new Promise(r => setTimeout(r, 1200)); tried = []; }
    for (const base of hostOrder()) {
      const name = base.replace(/^https:\/\/([^.]+).*$/, '$1');
      let res, text;
      try {
        res = await fetch(`${base}/token?${_qs}`, { method: 'GET', headers: HEADERS, signal: AbortSignal.timeout(7000) });
        text = await res.text();
      } catch (netErr) { tried.push(`${name}: אין תשובה`); hostDown(base); continue; }
      if (res.status === 400 || res.status === 401) throw new Error(`כספית דחתה את ההתחברות (${name}: ${res.status}). צריך לבדוק משתמש וסיסמה ב-Worker`);
      if (!res.ok) { tried.push(`${name}: ${res.status}`); hostDown(base); continue; }
      const token = parseToken(text);
      if (!token || token.length < 20 || /[<>\s]/.test(token)) { tried.push(`${name}: תשובה לא תקינה`); hostDown(base); continue; }
      activeBase = base;
      tokenCache = { token, expiresAt: Date.now() + 8 * 60 * 1000 };
      return token;
    }
  }
  throw new Error(`כספית לא זמינה כרגע, נסה שוב בעוד כמה דקות (${tried.join(' · ')})`);
}

// v32: a host that just failed goes to the end of the line for 2 minutes
const downUntil = {};
function hostDown(base) { downUntil[base] = Date.now() + 120000; }
function hostOrder() { const n = Date.now(), bad = b => (downUntil[b] || 0) > n ? 1 : 0; return CASPIT_HOSTS.slice().sort((a, b) => bad(a) - bad(b)); }
function isHostPage(res) { return [403, 404, 502, 503, 504].indexOf(res.status) !== -1 && /text\/html/i.test(res.headers.get('content-type') || ''); }

async function caspitFetch(env, path, options = {}) {
  const send = (token) => fetch(`${activeBase}${path}`, { ...options, headers: { 'Caspit-Token': token, 'Accept': 'application/json, text/json, */*', ...(options.headers || {}) } });
  const isGet = String(options.method || 'GET').toUpperCase() === 'GET';
  let res = await send(await getCaspitToken(env, false));
  if (isGet && isHostPage(res)) { hostDown(activeBase); res = await send(await getCaspitToken(env, true)); }   // the server itself failed → another host
  else if (res.status === 401 || res.status === 403) res = await send(await getCaspitToken(env, true));
  return res;
}

async function createContact(env, input) {
  if (!input || typeof input !== 'object') throw new Error('Missing JSON body');
  const timestamp = Date.now();
  const appType = Number(input.type || 1);
  const name = String(input.name || '').trim();
  const contactName = String(input.contactName || '').trim();
  const taxId = String(input.taxId || '').trim();
  const phone = String(input.phone || '').trim();
  const email = String(input.email || '').trim();
  const address = String(input.address || '').trim();
  const city = String(input.city || '').trim();
  if (!name) throw new Error('Missing contact name');
  const contactId = String(input.ContactId || input.contactId || `YB-CONTACT-${timestamp}`);
  const caspitContact = { ContactId: contactId, ContactType: 0, BusinessName: name, OsekMorshe: taxId, Name: contactName || name, Address1: address, City: city, Phone: phone, Mobile: phone, Email: email, ChargeVAT: true, IsIsraeli: true, IsOccasional: false, AppClientType: appType === 2 ? 'Individual' : 'Business' };
  const res = await caspitFetch(env, '/Contacts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/json, */*' }, body: JSON.stringify(caspitContact) });
  const text = await res.text();
  const parsed = safeJson(text);
  if (!res.ok) return { contactId, status: 'error', error: `Caspit createContact failed: HTTP ${res.status}`, rawResponse: parsed };
  const returnedId = (parsed && (parsed.ContactId || parsed.Id || parsed.id)) || contactId;
  return { contactId: String(returnedId), status: 'created', rawResponse: parsed };
}

async function getDocument(env, documentId) {
  const res = await caspitFetch(env, `/Documents/${encodeURIComponent(documentId)}`, { method: 'GET' });
  const text = await res.text();
  const parsed = safeJson(text);
  if (!res.ok) return { ok: false, documentId, status: 'error', error: `Caspit getDocument failed: HTTP ${res.status}`, rawResponse: parsed };
  return { ok: true, documentId, number: parsed && parsed.Number ? parsed.Number : '', status: 'found', rawResponse: parsed };
}

async function listDocuments(env, number, page = '0') {
  const res = await caspitFetch(env, `/Documents?page=${encodeURIComponent(page)}&number=${encodeURIComponent(number)}`, { method: 'GET' });
  const text = await res.text();
  const parsed = safeJson(text);
  if (!res.ok) return { ok: false, number, status: 'error', error: `Caspit listDocuments failed: HTTP ${res.status}`, rawResponse: parsed };
  return { ok: true, number, status: 'listed', rawResponse: parsed };
}

// v28: returns full contact fields for display in the document creation UI
async function getContacts(env) {
  const rawContacts = await getContactsRaw(env);
  return rawContacts.map(c => ({
    Id:         String(c.ContactId || c.Id || c.id || ''),
    Name:       String(c.BusinessName || c.Name || c.ContactName || ''),
    Phone:      String(c.Phone || c.Mobile || ''),
    Email:      String(c.Email || ''),
    Address:    String(c.Address1 || c.Address || ''),
    City:       String(c.City || ''),
    OsekMorshe: String(c.OsekMorshe || c.TaxId || '')
  })).filter(c => c.Id && c.Name && c.Name.trim()).sort((a, b) => a.Name.localeCompare(b.Name, 'he'));
}

async function getContactsRaw(env) {
  const all = [];
  let page = 0;
  while (true) {
    const res = await caspitFetch(env, `/contacts?page=${page}`, { method: 'GET' });
    const text = await res.text();
    if (!res.ok) throw new Error(`Caspit contacts failed: HTTP ${res.status} / ${text}`);
    const data = JSON.parse(text);
    const results = data.Results || data.results || [];
    all.push(...results);
    const totalPages = Number(data.TotalPages || data.totalPages || 0);
    if (!results.length) break;
    if (totalPages && page + 1 >= totalPages) break;
    page++;
    if (page > 100) throw new Error('Contacts pagination safety stop at page 100');
  }
  return all;
}

async function createDocument(env, input) {
  const warnings = [];
  if (!input || typeof input !== 'object') throw new Error('Missing JSON body');
  const trxTypeId = Number(input.TrxTypeId || 0);
  if (!trxTypeId) throw new Error('Missing TrxTypeId');
  const doc = buildCaspitDocument(input, warnings);
  const res = await caspitFetch(env, '/documents/', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/json, */*' }, body: JSON.stringify(doc) });
  const text = await res.text();
  const parsed = safeJson(text);
  if (!res.ok) return { documentId: doc.DocumentId, number: '', status: 'error', warnings, error: `Caspit create document failed: HTTP ${res.status}`, rawResponse: parsed };
  const docNumber = parsed && parsed.Number ? parsed.Number : '';
  if (input.SendByEmail && input.Email && docNumber) {
    try {
      const emailDetails = { To: String(input.Email), Subject: emailSubjectFor(input, docNumber), Body: '' };
      const encodedId = encodeURIComponent(doc.DocumentId);
      const emailRes = await caspitFetch(env, `/EmailDocument/${encodedId}?documentNumber=${encodeURIComponent(docNumber)}&trxTypeId=${Number(input.TrxTypeId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, */*' },
        body: JSON.stringify(emailDetails)
      });
      if (!emailRes.ok) warnings.push('Email send HTTP ' + emailRes.status);
    } catch(emailErr) { warnings.push('Email send failed: ' + String(emailErr.message || emailErr)); }
  }
  return { documentId: doc.DocumentId, number: docNumber, status: 'created', warnings, rawResponse: parsed };
}

// v31: the subject of the document email (Caspit sends it)
const BUSINESS_NAME = '\u05d9.\u05d1.\u05d0\u05d7\u05d6\u05e7\u05d5\u05ea';   // י.ב.אחזקות
const DOC_TYPE_NAMES = {
  1: '\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea \u05de\u05e1',                        // חשבונית מס
  2: '\u05e7\u05d1\u05dc\u05d4',                                                          // קבלה
  3: '\u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea \u05de\u05e1 \u05e7\u05d1\u05dc\u05d4', // חשבונית מס קבלה
  16: '\u05d4\u05e6\u05e2\u05ea \u05de\u05d7\u05d9\u05e8'                              // הצעת מחיר
};
function emailSubjectFor(input, docNumber) {
  const custom = String(input.EmailSubject || '').trim();
  if (custom) return custom.substring(0, 200);
  const typeName = DOC_TYPE_NAMES[Number(input.TrxTypeId)] || '\u05de\u05e1\u05de\u05da';   // מסמך
  return typeName + (docNumber ? ' ' + docNumber : '') + ' | ' + BUSINESS_NAME;
}

function buildCaspitDocument(input, warnings) {
  const trxTypeId = Number(input.TrxTypeId);
  const chargeVAT = input.ChargeVAT !== false;

  if (trxTypeId === 2) {
    const rdoc = {
      DocumentId: String(input.DocumentId || `YB-R-${Date.now()}`).substring(0, 50),
      TrxTypeId: 2,
      Date: input.Date || todayIsoDate(),
      CustomerId: String(input.CustomerId || input.ContactId || ''),
      CustomerBusinessName: String(input.CustomerBusinessName || 'Customer'),
      Details: String(input.Details || '').substring(0, 1000),
      Comments: String(input.Comments || '').substring(0, 5000),
      ReceiptLines: buildReceiptLines(input.ReceiptLines || [], input)
    };
    if (input.DocumentSource !== undefined && input.DocumentSource !== '') rdoc.DocumentSource = Number(input.DocumentSource);
    if (input.DocumentNumberBranch !== undefined && input.DocumentNumberBranch !== '') rdoc.DocumentNumberBranch = Number(input.DocumentNumberBranch);
    if (input.TrxCodeNumber !== undefined && input.TrxCodeNumber !== '') rdoc.TrxCodeNumber = Number(input.TrxCodeNumber);
    if (input.ReceiptCurrencySymbol) rdoc.ReceiptCurrencySymbol = String(input.ReceiptCurrencySymbol);
    if (Array.isArray(input.RelatedDocuments) && input.RelatedDocuments.length) {
      rdoc.RelatedDocuments = input.RelatedDocuments.map(function(rd) {
        var r = {
          TrxTypeId: Number(rd.TrxTypeId || 1),
          DocumentRelation: Number(rd.DocumentRelation || 1)
        };
        if (rd.DocumentId) r.DocumentId = String(rd.DocumentId);
        if (rd.DocumentNumber) r.DocumentNumber = String(rd.DocumentNumber);
        if (rd.DocumentSum !== undefined && rd.DocumentSum !== '') r.DocumentSum = Number(rd.DocumentSum);
        if (rd.Date) r.Date = rd.Date;
        return r;
      });
    }
    return rdoc;
  }

  const doc = {
    DocumentId: String(input.DocumentId || `YB-${Date.now()}`).substring(0, 50),
    TrxTypeId: trxTypeId,
    Date: input.Date || todayIsoDate(),
    CustomerId: String(input.CustomerId || input.ContactId || ''),
    CustomerBusinessName: String(input.CustomerBusinessName || 'Customer'),
    CustomerOsekMorshe: input.CustomerOsekMorshe || undefined,
    CustomerAddress:    input.CustomerAddress    || undefined,
    CustomerCity:       input.CustomerCity       || undefined,
    CustomerPhone:      input.CustomerPhone      || undefined,
    CustomerEmail:      input.CustomerEmail      || undefined,
    Details: String(input.Details || '').substring(0, 1000),
    Comments: String(input.Comments || '').substring(0, 5000),
    DocumentLines: buildDocumentLines(input.DocumentLines || [], chargeVAT)
  };
  if (input.DocumentSource !== undefined && input.DocumentSource !== '') doc.DocumentSource = Number(input.DocumentSource);
  if (input.DocumentNumberBranch !== undefined && input.DocumentNumberBranch !== '') doc.DocumentNumberBranch = Number(input.DocumentNumberBranch);
  if (input.TrxCodeNumber !== undefined && input.TrxCodeNumber !== '') doc.TrxCodeNumber = Number(input.TrxCodeNumber);
  else if (trxTypeId === 1 || trxTypeId === 16) doc.TrxCodeNumber = 3;
  return doc;
}

function buildReceiptLines(lines, input) {
  const DEFAULT_BANK_TRANSFER = 9;   // v31: Caspit 9 = העברה בנקאית (4 = ויזה לאומי)
  if (lines && lines.length) {
    return lines.map((l, i) => {
      const ln = {
        Number: l.Number || i + 1,
        PaymentTypeId: Number(l.PaymentTypeId || input.PaymentTypeId || DEFAULT_BANK_TRANSFER),
        Payment: Number(l.Payment || l.Amount || 0),
        PaymentDate: l.PaymentDate || input.PaymentDate || todayIsoDate(),
        Rate: Number(l.Rate || 1)
      };
      if (l.BankId !== undefined && l.BankId !== '') ln.BankId = Number(l.BankId);
      if (l.AccountNumber) ln.AccountNumber = String(l.AccountNumber);
      if (l.CheckNumber) ln.CheckNumber = String(l.CheckNumber);
      if (l.BranchOrValidTo) ln.BranchOrValidTo = String(l.BranchOrValidTo);
      return ln;
    });
  }
  const amount = Number(input.Payment || input.Amount || 0);
  if (!amount) throw new Error('Receipt requires a payment amount (Payment)');
  const single = {
    Number: 1,
    PaymentTypeId: Number(input.PaymentTypeId || DEFAULT_BANK_TRANSFER),
    Payment: amount,
    PaymentDate: input.PaymentDate || todayIsoDate(),
    Rate: 1
  };
  if (input.BankId !== undefined && input.BankId !== '') single.BankId = Number(input.BankId);
  if (input.AccountNumber) single.AccountNumber = String(input.AccountNumber);
  return [single];
}

function buildDocumentLines(lines, defaultChargeVAT) {
  if (!lines || !lines.length) throw new Error('DocumentLines is required');
  return lines.map((line, index) => {
    const productName = String(line.ProductName || line.Description || '').trim();
    const details = String(line.Details || line.Description || productName || '').trim();
    const qty = Number(line.Qty || line.Quantity || 1);
    const unitPrice = Number(line.UnitPrice || line.Price || line.LineTotal || 0);
    const chargeVAT = line.ChargeVAT !== undefined ? !!line.ChargeVAT : defaultChargeVAT;
    if (!productName && !details) throw new Error(`Document line ${index + 1} is missing ProductName/Details/Description`);
    if (!unitPrice) throw new Error(`Document line ${index + 1} is missing UnitPrice/Price`);
    return { Number: line.Number || index + 1, ProductName: productName || details, Details: details || productName, Qty: qty, UnitPrice: unitPrice, CurrencySymbol: line.CurrencySymbol || '\u20aa', Rate: Number(line.Rate || 1), ChargeVAT: chargeVAT };
  });
}

function parseToken(text) {
  const raw = String(text || '').trim();
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string') return parsed;
    if (parsed && typeof parsed.Token === 'string') return parsed.Token;
    if (parsed && typeof parsed.token === 'string') return parsed.token;
  } catch (_) {}
  const xmlMatch = raw.match(/<string[^>]*>([^<]+)<\/string>/i);
  if (xmlMatch && xmlMatch[1]) return xmlMatch[1].trim();
  return raw.replace(/^"|"$/g, '').trim();
}

function todayIsoDate() { return new Date().toISOString().slice(0, 10); }
function safeJson(text) { try { return text ? JSON.parse(text) : null; } catch (_) { return text || null; } }
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }); }

// ── v33: the lock ──
const YB_GATE_CORS = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json;charset=UTF-8', 'Cache-Control': 'no-store' };

// pass = "<expires ms>.<HMAC-SHA256 of it, base64url>", made by Apps Script v286 (ybWorkerPass)
async function ybPassOk(pass, secret) {
  const m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(pass || '');
  if (!m || !secret || Number(m[1]) < Date.now()) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const sig = Uint8Array.from(atob(m[2].replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
  return crypto.subtle.verify('HMAC', key, sig, enc.encode(m[1]));
}

// v34: → {ok, t: "<base64url JSON {x: expires ms, c: city, n: country, o: network}>.<HMAC-SHA256 of 'where|' + it>"}. The prefix keeps it from ever being a pass.
async function ybWhere(request, env) {
  const cf = request.cf || {}, cut = (v) => String(v || '').replace(/[\u0000-\u001f<>"&]/g, ' ').trim().slice(0, 60);
  let land = cut(cf.country);
  if (land === 'T1') land = 'Tor (hidden)';
  else if (/^[A-Z]{2}$/.test(land)) { try { land = new Intl.DisplayNames(['en'], { type: 'region' }).of(land) || land; } catch (_) {} }
  if (!env.YB_WORKER_KEY || !land) return new Response(JSON.stringify({ ok: false }), { headers: YB_GATE_CORS });
  const enc = new TextEncoder(), b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const body = b64(enc.encode(JSON.stringify({ x: Date.now() + 900000, c: cut(cf.city), n: land, o: cut(cf.asOrganization) })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.YB_WORKER_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Response(JSON.stringify({ ok: true, t: body + '.' + b64(await crypto.subtle.sign('HMAC', key, enc.encode('where|' + body))) }), { headers: YB_GATE_CORS });
}

export default {
  ...ybOriginal,
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.searchParams.getAll('action').join() === 'where') return ybWhere(request, env);
    const open = !env.YB_WORKER_KEY || request.method === 'OPTIONS' || (request.method === 'GET' && url.searchParams.getAll('action').join() === 'health');
    if (!open && !(await ybPassOk(url.searchParams.get('yt'), env.YB_WORKER_KEY))) {
      return new Response(JSON.stringify({ ok: false, error: 'YB_GATE: sign in to YB Tracker again' }), { status: 401, headers: YB_GATE_CORS });
    }
    url.searchParams.delete('yt');   // the original code never sees the pass
    return ybOriginal.fetch(new Request(url.toString(), request), env, ctx);
  }
};
