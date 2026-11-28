# YB Tracker — subcontractor jobs (brainstorm 27/11/2026 → STAGE 1 + SUBY PAYMENTS BUILT, awaiting deploy)

STATUS 28/11: stage 1 = HTML v1017 + Apps Script v238; "Suby Payments" screen = HTML v1018 + Apps Script v239 (v239 contains v238 and v237). Not deployed when written. Mirror: apps-script-v239.js in the repo. Deploy = paste Code.gs into the editor, save, New version on the existing deployment, upload index.html v1018 (+ HANDOFF/SESSION-LOG). The `Subcontractors` tab is created on the first save; v239 adds column 10 `clientPaid` automatically.

PROBLEM: Yaniv gets a subcontractor price, adds his %, quotes the client one price. The job then shows the whole income as gross profit. He needs (1) what he owes the subcontractor, (2) materials (varies), (3) his real gross profit = income − subcontractor − own costs. Optional per job.

DECISIONS: one job at the full price · the sub's price counts as a cost WHEN THE JOB IS MARKED בוצע (paid is a separate tick) · materials "varies" → existing expenses on-me/on-client switch + asked per quotation in the briefing · ONE subcontractor per quotation · price entered BEFORE VAT · a "🤝 name ₪cost · שולם/לא שולם" line at the end of הערות (own notes untouched).

BUILT (stage 1, v1017/AS v238): briefing question "מי מבצע את העבודה?" (self / with subcontractor: name from past subs + who buys materials; AI writes supervision steps/tools; banner; Skip keeps a flagged briefing) · edit-job 🤝 block (name, cost, paid + date, live "נשאר לי" summary; prefilled from the linked briefing) · 🤝 tag in the job list · backend: sheet Subcontractors, `counted` delta logic in עלויות, survives "expenses on client", actions getJobSub / setJobSub / listSubNames.

BUILT (Suby Payments, v1018/AS v239, 28/11): drawer item "💸 Suby Payments" inside Task Manager — remind him to pay the subcontractor only AFTER the client paid.
- Client-paid signal = a receipt created in Account Manager → Invoice/Receipt. Jobs are NOT linked to Caspit invoice numbers, so right after the receipt the app asks "which subcontractor job was in this invoice?" (list of done jobs with an unpaid sub and no client payment yet; name-matched to the Caspit customer, else all of them; pre-ticked only if exactly one match). Manual tick/undo also available on the cards.
- Screen: "מוכנים לתשלום" (client paid, sub not) / "ממתינים ללקוח" (job בוצע, no client payment yet). "✓ שילמתי לקבלן" (two taps) sets the same paid flag as the job block + refreshes the 🤝 note line.
- Reminder: red badge on the drawer item and on the Task Manager header + green banner on the main screen (dismissible until the list changes); polled every 10 min and on return to the app.
- Backend: Subcontractors column 10 clientPaid; actions listSubPayments / setSubClientPaid / setSubPaid. Only jobs with status בוצע appear.

NOT BUILT: "what I owe" overall list · quote price calculator (his price + my % → client price) · per-line subcontractors · gross-profit report split line · linking Caspit invoices to jobs.

KEY FACTS: gross profit = sheet formula income − costs; `_updateJobCosts` sets costs = Expenses total (expenses on me) and `recalcJobCosts('client')` clears costs → the sub cost therefore lives in its own sheet and is re-added by both. Profit per hour is misleading on sub jobs (supervision hours). Withholding tax on subcontractors: ask his accountant.
