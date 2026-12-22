# PO import fix — unit "יח" without an apostrophe (22/12/2026)

**Correction:** the only cause was the missing apostrophe. A delivery date alone never broke the import (POG2603258 has one); it only ended up inside the description.

## Symptom
POG2603295 (GOLMAT, "קיבוע מדפים", ₪400) showed in the "Attach PO to Existing Project" modal as ₪0 × 1 = ₪0 with the description "—".

## Cause
`POPARSEITEMSLOCAL` in gmail-po-import.gs did not match the item line.

- The unit is printed **"יח"** without the apostrophe in this PO. This is what broke the match.
- The PO also has a **"ת. אספקה" (delivery date)** column, which some POs have and some don't.

The Google Docs text of the PDF (which is what POREADPDF produces) was verified by a temporary Drive conversion; the temp file was trashed afterwards:

`1 4402EX קיבוע מדפים 25/12/26 1.000 יח 400.000 ILS 400.00`

The older format still has to parse too: `1 4753EX … 1.000 יח' 1,400.000 ILS 1,400.00`.

When no item is found, POSCAN_RETURN falls back to `desc:'—', price:0`.

## Fix (gmail-po-import.gs only, no Code.gs / HTML change)
- The regex now accepts an optional `dd/mm/yy` before the quantity, and the unit `יח` with an optional `'` / `׳`.
- Any trailing date is also stripped from the description.
- Tested:
  - The real POG2603295 text → קיבוע מדפים · 1 · 400.
  - The old format still parses.
  - A two-line PO parses.
- Deploy:
  1. Paste the file.
  2. Save.
  3. New version on the existing deployment. The web app runs a versioned snapshot of the whole project.
  4. Rescan in the app. The thread is not labelled until the PO is confirmed.
- The copy page (section 4) has the new file. Source is `b1041/gpo/gmail-po-import.gs`; backup is `gmail-po-import-v1074.gs`.

## Note
Code.gs also has an older `parsePOLineItems` / `scanPOEmailsOnly`. It is used only if POSCAN_RETURN is missing, so it was not changed.
