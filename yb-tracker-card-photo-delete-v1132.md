# YB Tracker v1132 + Apps Script v274 — delete the photo of אישור ניהול חשבון (22/12/2026)

Status: built and tested, handed to Yaniv. **Deploy Code.gs v274 first (New version on the existing deployment), then index.html v1132.** GitHub had v1131 at delivery.

## Yaniv's choices
- "🗑️ מחק תמונה" in the subcontractor's card only marks the photo. It is deleted on 💾 שמור; until then there is "בטל".
- After deleting, the card still counts as full, with no reminder. Only for the subcontractor where he deleted it; for the others the photo is still required.

## Behaviour
- The photo is taken off his card, his open jobs' cards, and finished jobs' cards that show the same photo. The file goes to the Google Drive trash.
- Deleting only the photo does not reset "נשלח ללקוח". Any other edit still does.
- Sending such a card: WhatsApp text only, without "מצורף אישור ניהול חשבון"; email without an attachment.
- A new photo can be added later; the card then works as before.
- With an older Apps Script the app says the photo was not deleted and that v274 is needed.

## Code
- Server: `subCardSave` accepts `noPhoto=1`. Marker: Mime column = `none` with an empty file id. `ybScFull` accepts it, `ybScPub` returns `noPhoto`. `chF` = changes that reset "sent".
- Fixed too: the text "undefined" in Token/Expires (`ybScWrite`).
- App: `_cd.del`, `_cdPhotoDel`, `_cdPhotoUndo`, `_cdPhotoLoad`, `_cdMissing`. `YB_AS_NEED` = 274.

## Tests
test1132 23/23 (app with the real Code.gs in a mock). Server tests 270–273 and app tests 1109, 1123–1125, 1127, 1130, 1131 pass; 1126 has one outdated check (see v1131). Not tested on a real iPhone or against the real sheet and Drive.
