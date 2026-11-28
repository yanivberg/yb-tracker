# YB Tracker — subcontractor jobs (brainstorm 27/11/2026 → STAGE 1 BUILT, awaiting deploy)

STATUS 27/11: built as HTML v1017 + Apps Script v238 (v238 contains v237 too). Not deployed when written. Mirror: apps-script-v238.js in the repo. Deploy = paste Code.gs into the editor, save, New version on the existing deployment, upload index.html v1017 (+ HANDOFF/SESSION-LOG). The `Subcontractors` tab is created on the first save.

PROBLEM: Yaniv gets a subcontractor price, adds his %, quotes the client one price. The job then shows the whole income as gross profit. He needs (1) what he owes the subcontractor, (2) materials (varies), (3) his real gross profit = income − subcontractor − own costs. Optional per job.

DECISIONS: one job at the full price · the sub's price counts as a cost WHEN THE JOB IS MARKED בוצע (paid is a separate tick) · materials "varies" → existing expenses on-me/on-client switch + asked per quotation in the briefing · stage 1 only · ONE subcontractor per quotation · price entered BEFORE VAT · a "🤝 name ₪cost · שולם/לא שולם" line at the end of הערות (own notes untouched).

BUILT (stage 1): briefing question "מי מבצע את העבודה?" (self / with subcontractor: name from past subs + who buys materials; AI writes supervision steps/tools; banner; Skip keeps a flagged briefing) · edit-job 🤝 block (name, cost, paid + date, live "נשאר לי" summary; prefilled from the linked briefing) · 🤝 tag in the job list · backend: sheet Subcontractors, `counted` delta logic in עלויות, survives "expenses on client", actions getJobSub / setJobSub / listSubNames.
NOT BUILT: stage 2 "what I owe" list · stage 3 quote calculator (his price + my % → client price) · per-line subcontractors · gross-profit report split line.

KEY FACTS: gross profit = sheet formula income − costs; `_updateJobCosts` sets costs = Expenses total (expenses on me) and `recalcJobCosts('client')` clears costs → the sub cost therefore lives in its own sheet and is re-added by both. Profit per hour is misleading on sub jobs (supervision hours). Withholding tax on subcontractors: ask his accountant.
