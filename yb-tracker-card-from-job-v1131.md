# YB Tracker v1131 — 📇 כרטיס ספק opens the full card from a job (22/12/2026)

Status: built and tested, handed to Yaniv. When delivered, GitHub still had v1129, so v1131 also brings v1130 (one subcontractor block). **Only index.html changes; Code.gs stays v273.**

## Yaniv's choices
- In a job, "📇 כרטיס ספק" opens the subcontractor's card from Data › Subcontractors, not the send window.
- It is the same button whether or not the card was sent. Sending to the client is inside the card.
- Closing the card returns to the job's form, with what was typed.
- The button is always there, also with no card or a partial one. Then the 📲 link button is next to it.

## Behaviour
- Text line above the button: sent / not sent yet / partial and what is missing / link waiting.
- Name, contact and phone come from the job when he has no card yet.
- "💬 שלח ללקוח" from a card opened from a job: the job's client is already picked. After sending, the job counts as sent too. If the job had no card of its own, his card is attached to it first (subCardCopy, then subCardSent). Only when the job's saved subcontractor is the same person.
- "בקש שוב" moved from the job into the card: "📲 בקש ממנו למלא שוב".
- The green and purple home banners still go straight to sending.

## Code
`_scRowHtml` (rewritten), `_scFull(client, jobId, kind)`, `_scJobSent(x, fc)`, `_cdOpen(name, job)`, `_cd.job`, `_scCard(..., job)`. `_oneNameChanged` repaints 300 ms later, so a tap right after typing a name is not lost.

## Tests
test1131 23/23. Regressions 1109, 1122–1127, 1130 pass, apart from two outdated checks: a version-title check in 1122, and one in 1126 that expected no card button when the job holds another subcontractor's card (now it opens the right person's own card; checked). Not tested on a real iPhone or against the real sheet.
