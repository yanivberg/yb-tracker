# YB Tracker v1109 + Apps Script v262: supervision jobs 👷

**Status:** built and tested (test1109 32/32, testAS262 15/15), not deployed.
**Deploy:**
1. Paste Code.gs v262, save, and make a New version on the EXISTING deployment.
2. Upload index.html v1109.

gmail-po-import.gs is unchanged: detection happens in the app. The copy page is at Version 68.

## Request (Yaniv, 20/12/2026)
He sometimes gives a job to a subcontractor, supervises it, and gets 10% of the sub's approved quotation. Golmat then sends a PO whose description says "עמלת התנהלות מול קבלן". He wants:
- the PO import to recognise these jobs, and a manual way to mark one;
- after the job is created, a form for the sub's business name, what the sub does, and the approved quotation file;
- the file stored in Drive per job, like sketches;
- the sub's details on the job cards.

**His answers:**
- **Price:** the PO amount is his commission. With no PO, he sets the price by hand.
- **Sub payment:** the client pays the sub directly. So there's no cost on his side and the job stays out of Suby Payments.
- **Detection:** the exact phrase plus close variants.
- **Asking for details:** a pop-up right after creation, plus a main-screen banner until the details are filled.
- **Extra fields:** contact name and phone, commission % per job, and several files per job.
- **Drive:** the same job folder as the sketches.
- **Where details show:** Manage Jobs cards, Edit/New Job, the day card, Day Planning and the weekly PDF.
- **New drawer item:** Subcontractors, a directory of subcontractors, placed under Data.
- **Invoice:** yes, suggest the text "עמלת התנהלות מול קבלן — <sub> — <job>".

## Apps Script v262
- **Sheet "Supervision"** (system sheet), columns: JobID | Client | SubName | Contact | Phone | SubDesc | SubTotal | Pct | Commission | Updated.
- **`YBSUPROUTE`**, routed from both doGet and doPost:
  - `getJobSup`;
  - `setJobSup`: POST or GET. `on=0` removes the row. Only the fields that are sent change; the PO import first writes a flag-only row. Commission = total × pct / 100, with pct 10 by default;
  - `listSup`;
  - `listSubDirectory`: the supervision rows plus the 🤝 Subcontractors rows (name, cost, paid).
- **Sketches sheet:** new 11th column `Kind`. `'subq'` marks an approved sub quotation.
  - `addSketch` accepts `kind`. `listSketches&kind=subq` lists only those.
  - Plain `listSketches`, `sketchIndex` (the 📐 badge) and quote-email attachments ignore them.
  - An old 10-column sheet gets the Kind header automatically.
- moveJob also moves Supervision rows. `ybVersion` → 262.

## App v1109
The code is in the `_sup*` module, inserted before `_ajSubBoxHtml`.
- **Detection:** `_SUP_RX` matches "עמלת התנהלות / ניהול / פיקוח / תיאום", "התנהלות מול קבלן", "פיקוח על קבלן" and "ניהול קבלן". RTL marks are stripped first.
- **Local copy:** `localStorage yb_supIdx`, keyed client|jobId. `_supRefresh` (listSup) runs 15 s after start and when Manage Jobs opens.
- **Edit Job:** a purple block under 🤝 (`_supBoxHtml('mj')`).
  - Fields: name (datalist of names used before, including 🤝 names), contact, phone, what the sub does, approved total, % (default 10).
  - It shows "העמלה שלי" and a **"= מחיר העבודה"** button. It warns when the job price ≠ the commission, says "(PO)" when the price came from a PO, and hints when there's no PO.
  - The file box (`_skMount('mjSupFiles', …, 'subq')`) uses the same paste/upload/viewer as sketches; the label defaults to "הצעה שאושרה".
  - Turning 👷 on turns 🤝 off, and the other way round.
  - **Saving** (`mjSave`):
    - if there's no PO and no price, `_supAutoPrice` sets price = commission;
    - updateJobFull runs first, then 🤝 setJobSub, then setJobSup.
- **New Job:** the same block (`#ajSupWrap`). There are no files here. After addJob, setJobSup is saved and a pop-up says "צרף עכשיו".
- **PO import:** each card has a "👷 עבודת פיקוח" checkbox (`_poSup[idx]`), auto-ticked with a "זוהה" chip.
  - After Confirm, the ticked jobs (new or existing) get flag-only rows.
  - Then a pop-up says "מלא עכשיו" (`_supAsk`) → `_supOpenJob` opens Manage Jobs → that job's edit form → scrolls to the 👷 block.
- **Main-screen banner** `#supMissBannerSetup`: "👷 חסרים פרטי קבלן ב-<job> (שם · סכום · הצעה) +N". It stays until name, total and at least one file are all present.
- **Other screens:**
  - Manage Jobs card: a 👷 tag plus a line "sub · הצעה ₪ · % = ₪ · 📎".
  - Day card body (`_supDcBox`): sub, what he does, total = commission, contact with 📞 tel link, "📄 ההצעה שאושרה" (`_supFilesOpen`), or "מלא פרטים".
  - Day Planning: the weekly view and weekly PDF show "· 👷 <sub>" on the job; the coordination tab shows "👷 name · contact 📞".
  - Invoice (old Caspit document flow + the per-line edit panel): `_supInvText` replaces the line description unless it was edited.
- **Drawer › Profile › 👷 Subcontractors** (`openSubDir`, under Data):
  - Each subcontractor (grouped by normalised name) has contact, 📞, job counts and total commissions.
  - Open a sub to see 👷 jobs (📄 files, "עבודה ›") and 🤝 jobs (cost, paid).
  - Search by name, job or client.

## Notes
- test1079's two "old AS" checks expect the text "צריך v260"; the message now says v262, so those failures are expected. Older tests fail only their title checks.
- **Not done:**
  - no 👷 icon in the crowded day-card header; the details are inside the card body;
  - Profile → Data shows no separate folder, because the quotes live in the sketches folders.
