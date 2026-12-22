# v1123 — PO import finds the matching existing project (22/12/2026)

Needs Apps Script **v269** and the new **gmail-po-import.gs** (both go live with one New version on the existing deployment).

## Yaniv's choices
- Match by quote number first, then price + words.
- On a match: pre-select it and show a badge.
- No match: Existing Project with nothing picked, as before.
- Candidates: only the list shown today (ממתין להצעה / ניתנה הצעה), same client.

## How it works
- **Sure (green):** the PO's "פרטים" line (or anywhere else in the PO) has a quote number such as 01/900261, and the job has it in הצעת מחיר. If the price differs, the badge warns with the job's price.
- **Likely (amber, "לבדוק"):** same client, same total price, and at least half of the PO's words (at least 2) are in the job's description. Words are compared by their first letters (מדפים ≈ מדפיות); generic words are ignored.
- Several jobs fit equally: nothing is picked and the badge names them.
- One job is never given to two PO lines.
- Nothing is written before Confirm. Confirm works as before.

## Code
- gmail-po-import.gs: `POREF(text)` → `{ref, quotes}`, added to every `found` item of `POSCAN_RETURN`.
- Code.gs v269: `getPendingQuote` also returns `quote` (cols.invoiceQuote). `ybVersion` 269.
- index.html: `_poMatchAll`, `_poMatchId`, `_poMatchHtml`, `_poMatchPaint`, `_poWordScore`, `_poSamePrice`, state `_poMatch`. `YB_AS_NEED = 269`.
- Also fixed: going New Row → Existing left the list showing a job that was no longer picked.

## Tests
- testAS269 7/7 (real sheet data + real text of POG2603295).
- test1123 17/17. POG2603295 → G0601.
- Not checked on the live app.
