# v1128 — supplier card on WhatsApp in two steps (23/12/2026)

**Status:** built and tested, not deployed (GitHub had v1126). Needs Apps Script v273, unchanged from v1127.

## Report
Yaniv: "sending suby's data on WhatsApp doesn't work". He did not say on which device or what he saw. The live version was v1126.

## Most likely cause
- The app shared the text and the photo together (`navigator.share({files, text})`). On iPhone this is a known open problem: WebKit bug 251500, "Navigator.share not capable of sharing image AND text". One of the two is dropped.
- On a computer, WhatsApp may not be in the browser's share menu at all.
- Not confirmed on his device.

## Now (`_scSend`, `_scSendPhoto`, `_scAllSent`)
1. The details as text: a wa.me link that opens WhatsApp with the (edited) text.
2. The photo alone through the share sheet. On a computer the photo is copied as an image, to be pasted in the chat; if copying fails it is downloaded.
- On the phone the card is marked as sent only after both steps. On a computer he taps "✓ סמן כנשלח". Before this, a share that delivered only half was marked as sent.
- The finished step is remembered for an hour (`yb_scStep`), because coming back from WhatsApp may reload the app.

## Same pattern elsewhere, not changed
- Quote PDF on WhatsApp (v1077) and expense invoice on WhatsApp (v1112) also share a file + text together. There the text is also copied to the clipboard.

## Tests
test1127 38/38 (updated for two steps), test1128 6/6 (computer), test1126 19/19, 1125 19/20 (only the renamed button text; the test is updated), 1124 27/27, 1109 32/32, 1122 17/17.
