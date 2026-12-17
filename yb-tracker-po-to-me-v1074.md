# YB Tracker v1074 + AS v255 + gmail-po-import.gs (18/12/2026) — import only POs addressed to י.ב.אחזקות

Status: built and tested locally; NOT deployed.

Deploy:
1. In Apps Script, paste Code.gs v255 AND the new gmail-po-import.gs, save.
2. Create one New version on the EXISTING deployment.
3. Upload index.html v1074.

The Worker is unchanged (v31 is live). v1073 was found live on GitHub Pages (Chrome tab title 18/12). Copy page Version 32 has 4 sections (Code.gs, index.html, Worker, gmail-po-import.gs): https://claude.ai/artifact/9YKHxGCdRCyysSm9cAaPPU

## Request (Yaniv)
- "Add to step 3 — GOLMAT/ROLLMAT only: import only PDFs that contain under לכבוד: י.ב.אחזקות - ברג אחזקת מבנים / הקציר 9 / הדר-עם / טלפון 0543452684 / עוסק מורשה 060139755. Also import if very similar (י.ב אחזקות, י.ב.אחזקות, יניב ברג, ברג אחזקת מבנים). Ask me."
- Answers:
  - Match on any one of: name variants, tax no., phone, address.
  - **Only under לכבוד.**
  - Not-mine POs: "can it be sent to the client via PDF in WhatsApp?" → confirmed: list as "not for you" + a WhatsApp button, then marked handled.
- He then pasted gmail-po-import.gs. The browser read of the Apps Script editor was blocked by the browser tool's output filter; Claude did not work around it.

## Real evidence (Gmail, read-only, 17/12/2026)
Golmat (purchasing1@golmat.co.il) sends Yaniv copies of POs issued to other suppliers:
- POG2603235 → שילת מעבדות אש (Yaniv's subcontractor)
- POG2603245/6 → חנוך זיסו
- POG2603052 → פנחס היישריק

A real PO to Yaniv (POG2603021) reads under "לכבוד:":
- "י.ב אחזקות - ברג אחזקת מבנים"
- "הקציר 9"
- "הדר עם"
- "טלפון: 054-3452684"
- "מס. עוסק מורשה: 060139755"

The PDF text has RTL marks (U+202A–U+202C). Sample PDFs and pdftotext output are in the scratchpad po1/.

## The live PO detector is gmail-po-import.gs (NOT Code.gs)
- `POGETTHREADS`: `has:attachment -label:PO_Processed filename:הדפסת` (30) + Pal-Yam `"הזמנת רכש" ("פל ים" OR "פל-ים" OR "t-p-y")` (30).
- `POSCAN_RETURN` (app scan + hourly alert) and `POIMPORT_RETURN` (legacy runPOImport) accept a PDF when either holds:
  - the file name has POG/POR digits or "הדפסת";
  - the file name / subject / sender / first 600 body chars mention Pal-Yam.
- `PODETECTCLIENT` decides the client from the PDF text: פל ים / ט.פ.י / t-p-y / 513327064 → PAL-YAM; רולמט / POR → ROLLMAT; else GOLMAT.
- `POEXTRACTPO`, `POREADPDF` (Drive v3 multipart upload → Docs txt export), `POPARSEITEMSLOCAL`, `POADDROW`.
- Code.gs `scanPOEmailsOnly` etc. are older fallbacks.

## Changes
- **gmail-po-import.gs:**
  - `POTOBLOCK(text)`: RTL marks stripped; the text after "לכבוד" up to "הזמנת רכש" (≤ 400 chars). With no "לכבוד", the first 1500 chars.
  - `POADDRESSEDTOME(text)`: letters/digits only. Matches on יבאחזקות / ברגאחזקתמבנים / יניבברג, or digits 060139755 / 0543452684 (leading 0 optional), or הקציר9 + הדרעם together. Returns {ok, to (first line of the block), hasHeader}.
  - `POISTOME(client, text)`: PAL-YAM is always true.
  - `POALLMSG` keeps {msgId, att index} per deduped attachment (`getAttMeta`).
  - `POSCAN_RETURN`:
    - Not-mine GOLMAT/ROLLMAT POs go to `notMine` [{poNumber, client, to, hasHeader, fileName, threadId, msgId, att, total}].
    - A thread with only not-mine POs is left out of `threadIds`, so the app's Confirm doesn't label it.
    - A repeated PO settles its thread the same way.
  - `POIMPORT_RETURN` skips not-mine POs and doesn't label a thread that had only those.
  - `POSCAN` logs To/Mine.
- **Code.gs v255:**
  - New action `getPOPdf&msg&att` → {ok, name, b64}. Read-only. Serves only PDFs named with הדפסת or POG/POR.
  - `POHOURLYCHECK` stores `known` = all unprocessed thread ids, so not-mine threads don't force an hourly re-scan.
  - ybVersion 255. Action count +1.
- **index.html v1074 (Import PO Emails screen):**
  - Section "🚫 לא מיועד לי.ב.אחזקות (N)" with cards: client, PO, ₪, "לכבוד: <supplier>". It is kept in localStorage `yb_poNotMine` (merged by msgId|att|PO) until handled.
  - "📤 שלח ב-WhatsApp" fetches the PDF (`_poNmPrep`). The second tap, "📤 שתף עכשיו ב-WhatsApp", opens `navigator.share({files:[pdf], text})` (iPhone needs a fresh tap). Without file sharing: the PDF downloads and wa.me opens with the text.
  - After sharing, or with "✓ סמן כטופל", `labelPOEmails` runs for that thread (once no other open not-mine PO of the same thread is left), and the card is removed.
  - Only-not-mine scans show the section instead of "No new PO"; Confirm stays hidden.
  - AS probe → 255. Changelog.

## Tests
- po1/t.js: 18/18. The 4 real PDFs (1 mine, 3 others with "to"); variants (name, dots, tax, phone, address; street alone no); Yaniv's number outside לכבוד doesn't count; PAL-YAM.
- testAS255: 8/8 (scan: found / notMine / msg+att / threadIds; getPOPdf ok / refuses a non-PO / unknown; version).
- test1074: 14/14 (section, hidden confirm, stored, PDF fetch, share file + text, label T1, "סמן כטופל" labels T2, mixed scan without duplicates, threadIds).
- Regressions: test1073 18/19 (title only); test1061 20/20. Acorn OK on all three files.

## Risk / verify after deploy
- Matching was tested on pdftotext output. The live code reads Google Docs' txt export, where the order of the "לכבוד" block may differ.
- After deploy, run `POSCAN` in the editor and check that "To:" and "Mine:" look right for a real PO to Yaniv.
- A PO wrongly marked not-mine can't be imported from the app (Yaniv did not choose "import anyway").
