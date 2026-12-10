# YB Tracker — Suby Payments "paid in advance" (HTML v1050 + Apps Script v248) and recent small UI changes

Status: built and tested locally 10/12/2026; deployment NOT yet confirmed by Yaniv. Deploy order: Code.gs v248 first (New version on the EXISTING deployment), then index.html v1050. v248 includes v247; v1050 includes v1037–v1049.

## v1048 — Import PO Emails: Skip
Third radio "Skip" on every PO card + "All → Skip" in the Set-all bar. Skipped PO is written nowhere; its email is labelled as handled with the rest (skip = forever). Confirm now stops if a PO is left on "Existing Project" with no project picked (before, it was silently dropped while its email was labelled → PO vanished from later scans). Toast: "✓ N items processed · M skipped". Test: test1048.js (19). Mixed-email note: threadIds are labelled together (flat list, not mapped per PO), so skipping one PO of a two-PO email settles the other too.

## v1049 — Suby Payments moved under Account Manager
Drawer: "Suby Payments" is now the FIRST item inside Account Manager (purple like its neighbours). The red "ready to pay" badge (`subPayBadgeAm`, renamed from subPayBadgeTm) is on the Account Manager header and on the row; removed from Task Manager. Test: test1049.js (12).

## v1050 + AS v248 — "💸 שילמתי מראש" (pay the subcontractor first, bill the client later)
- Button on every card that is still waiting for the client, plus a NEW section "🔨 עבודות שעוד לא הסתיימו — אפשר לשלם מראש" for jobs still in execution. Popup with date (default today, max today, can pick an earlier day) → `setSubPaid` (existing action, same paid flag + date as the job's own "שולם" tick in Manage Jobs) → card leaves the list.
- AS v248: `listSubPayments&all=1` also returns unpaid sub rows (cost > 0) of jobs with status בתהליך ביצוע / ממתין לביצוע / להוציא חש; every row has `done` and `status`. Without all=1 same as before. Quote-stage jobs (ממתין להצעה / ניתנה הצעה) are NOT listed.
- Client: `_spWaiting()` = !clientPaid && done!==false (feeds the "which job was on this receipt" question); `_spProgress()` = done===false; badge counts only clientPaid ("ready"). Old AS (no `done` field) → rows treated as done, new section empty.
- Tests: test1050.js (14), testAS248.js (10); regressions green (testAS247 32, testAS 11, test1043/1047/1048/1049).

## Open
Not tested on a real phone / real sheet. Older open items unchanged (v1037–v1049 / AS v245–v248 deployment unconfirmed, unreachable SURVEY_POST_ACTIONS block in doPost, failing checkForPurchaseOrderEmails trigger, 118 dateless jobs, ybLogAnalysis bug).
