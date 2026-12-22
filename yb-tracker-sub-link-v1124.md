# v1124 + Apps Script v270 — 📲 link for the subcontractor to fill in his own details (22/12/2026)

**Status:** built and tested, not deployed. Live site on 22/12/2026 was v1123.
**Deploy order:** Code.gs v270 (New version on the existing deployment) → GitHub: `kablan.html` (new file next to index.html), `sw.js`, `index.html` v1124. Copy page sections 1, 5, 6, 2.

## Request and Yaniv's choices
When the app asks for a subcontractor's details, send him a WhatsApp link so he fills them in. When he finishes, the app is filled and Yaniv can send the details to the client on WhatsApp under "בבקשה לפתוח כרטיס ספק לקבלן:".
- **Form:** business name, ח.פ / עוסק, address, contact, phone, email, bank details, and only a photo of אישור ניהול חשבון.
- **To the client:** text + the photo, through the share sheet. Yaniv picks the chat each time.
- **Where:** the 👷 places (pop-up, purple banner, Edit Job block) and the 🤝 block in Edit Job. Not in New Job: there it says the link comes after saving.

## Flow
1. `_scAsk` makes a personal link `kablan.html#<token>` (30 days, one submission) and opens wa.me to his number, or the contact picker if there is no number.
2. He fills in the form. All fields and the photo are required.
3. The server fills name / contact / phone on the 👷 job. For 🤝 it fills the name only if it was empty (Suby Payments groups by name).
4. The app checks 9 s after start, when it comes back to the front, and every minute while a link is open. It shows a green banner and pops up `_scCard` once.
5. `_scSend` shares the editable text + photo, then marks the card as sent. "בקש שוב" makes a new link and kills the old one.

## Server (Code.gs v270, `YBSCROUTE`)
- Sheet **Supplier Cards** (system sheet, so client scans and the AI skip it), one row per job + kind, all cells as text. moveJob moves it.
- Photo: private Drive folder "YB Tracker — Supplier Cards/<client>".
- Public by token: `subFormGet`, `subFormSubmit`. They never return bank details, the client or the job.
- Owner: `subCardNew`, `subCardList`, `subCardPhoto`, `subCardSent`. They require the signed login token (sent in the POST body), unlike most other actions. An old login shows "צריך להתחבר מחדש".

## Notes
- Bank details are kept in memory in the app, never in localStorage.
- `sw.js` skips kablan.html; otherwise opening the form on Yaniv's own phone would replace the app's offline copy.
- kablan.html contains the Apps Script address, as the public index.html already does. Most other server actions still work without a login for anyone who has that address (known since v1026).

## Tests
- testAS270 27/27. test1124 27/27 (app + form + the real server code together). test1109 32/32, 1122 17/17, 1123 17/17, 1113 19/19.
- Not tested: a real iPhone, real WhatsApp, real Drive.
