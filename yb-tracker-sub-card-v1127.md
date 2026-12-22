# v1127 + Apps Script v273 — one supplier card per subcontractor, in the drawer (22/12/2026)

**Status:** built and tested, not deployed. Includes v1125–v1126 and Apps Script v271–v272.
**Deploy:** Code.gs v273 (New version on the existing deployment), then index.html v1127. kablan.html and sw.js are unchanged since v1124.

## Yaniv's choices
- Edit everything: business, contact, bank details, photo of אישור ניהול חשבון.
- A saved change updates all his open jobs; finished jobs stay as they were.
- Send to: the client on WhatsApp, the client by email, the subcontractor himself to check.
- No card yet: fill it in here, or send him the link.

## App (drawer › Subcontractors, module `_cd*`)
- Every name has a "📇 כרטיס ספק" button with its state: מלא / חלקי / הקישור אצלו / אין עדיין.
- `_cdOpen(name)`: full-screen card. Shows the newest card known for him. 💾 is active only after a change; sending needs a saved card; closing with unsaved changes asks first.
- "שלח ללקוח" opens the usual send sheet (`_scCard` with kind 'dir'), with a choice of client. The email option is also in the send sheet of a job's card.
- "שלח לו לבדיקה" = `_cdCheck`: his details to his own number, asking him to confirm.
- Email address: the one last used for cards at that client (`yb_scMailTo`), else the quote address.
- Bank details are in memory only.

## Server (v273)
- Kind `dir` rows in "Supplier Cards": JobID DIR-…, client ALL. New columns `By` (me = typed by Yaniv) and `Aka` (earlier names).
- `subCardSave`: saves the card, then `ybScSpread` updates the open jobs with his name. 👷: name, contact, phone. 🤝: name. Job cards are written only when the card is complete (all fields + photo).
- Any real change clears "sent" on his open jobs, so the reminder asks to send the new details to the client. Saving without a change does not.
- Renaming: finished jobs keep the old name; `Aka` lets the directory and the picker show him as one entry under the new name. A name that another card already has is refused.
- `subCardMail`: one address, text + photo, from the iCloud address when Gmail has it as an alias, then marks as sent.
- `subCardNew` with kind 'dir': a link that is not tied to a job; when filled in, his open jobs are updated the same way.
- All owner actions need the signed login.

## Tests
testAS273 21/21, test1127 34/34 (app and the real server code together), test1126 19/19, 1125 20/20, 1124 27/27, 1109 32/32, 1122 17/17. Not tested: real iPhone, real WhatsApp, real Gmail sending.
