# YB Tracker v1075 + AS v256 (18/12/2026): send a quote to the client without forwarding

Status: built and tested; NOT deployed. It builds on v1074 / AS v255 / the new gmail-po-import.gs, which are also not deployed yet.

**Deploy:**
1. In Apps Script, paste Code.gs v256 and gmail-po-import.gs (from v1074), save.
2. Make one New version on the existing deployment.
3. Upload index.html v1075.

The copy page (Version 33) has the 4 sections: https://claude.ai/artifact/9YKHxGCdRCyysSm9cAaPPU

## The problem
- Yaniv gets the quote email in iCloud, then forwards it to the client. iPhone Mail adds the forward header lines, so he has to delete them every time.
- He sends it to himself first so he can review it.
- Root cause: since AS v203 quotes are NOT emailed by Caspit. Caspit's EmailDocument returns 500. Instead, Apps Script `emailQuote` → `emailQuotePdfViaGmail` sends the cleaned PDF from Yaniv's Gmail account to yanivberg@icloud.com.
- The greeting dialog "📧 שליחת הצעה במייל" already existed (v949/v982/v984): templates GOLMAT/ROLLMAT → ריקי, PAL YAM → שירה, BILLINSKY → אילנית, plus clients the app has learned.

## Yaniv's choices
- Keep the review copy to iCloud, then a "📤 שלח ללקוח" button sends the identical email straight to the client.
- The client's address is saved per client and can be edited.
- The button is on both a home-screen card and in Edit Quote.
- Send from iCloud if possible. He did NOT choose Reply-To or a BCC copy.

## Changes
**AS v256**
- `emailQuote` takes `toClient=1`. It needs a valid address in `to`; it doesn't fall back to iCloud.
- `emailQuotePdfViaGmail(..., opts)`: when `opts.fromIcloud` is set and `GmailApp.getAliases()` contains yanivberg@icloud.com (any letter case), it sets `from` to that address. Otherwise it sends from Gmail.
- The reply is `{ok, mailSent, from: 'icloud'|'gmail'}`.
- The review copy is unchanged and never uses the alias.
- ybVersion 256.

**HTML v1075**
- The review dialog has a new field "📤 מייל הלקוח", prefilled from localStorage `quoteMailTo` {key: email}.
- Client key `_qsKey`: maps the sheet client or the Caspit name to GOLMAT / ROLLMAT / PAL YAM / BILLINSKY, otherwise the name in upper case.
- ✉️ שלח and דלג both add the quote to `yb_quoteSend`: [{docId, docNum, client, to, subject, body, ts}], at most 20.
- Home card `quoteSendBanner` / `quoteSendBannerSetup`: blue and minimized ("📤 לשליחה ללקוח: גולמט 01/…"). Expanded, it shows the list with "📤 שלח ללקוח" and ✕, and "חסר מייל לקוח" when there's no address.
- The "📤 שליחת הצעה ללקוח" box (`_qsOpen`): To / subject / text can be edited. The button reads "📤 שלח ל-<address>" and stays disabled without a valid address. It POSTs `emailQuote {docId, docNum, to, subject, body, toClient:1}`.
  - On success: the quote leaves the list and is saved in `yb_quoteSent` {num: {to, at}}; the toast says iCloud or Gmail.
  - On failure: the quote stays in the list.
- Edit Quote list: each quote shows "✅ נשלחה ללקוח dd/mm" and "📤 שלח ללקוח" / "שלח שוב ללקוח". The edit form also has the button.
  - An older quote's email is built from the client's template, with the first line as the job title.
  - Saving an edit that sends the review copy adds the quote to the waiting list.
- AS probe → 256. Changelog added.

## Tests
- test1075: 25/25. Covers the review copy to iCloud, the saved address, the waiting card, the prefilled send box, toClient=1, removal/sent mark, missing or invalid address, server failure keeping the quote, the skip path, the Edit Quote list, Caspit name → template, and the already-sent notice.
- testAS256: 6/6. No alias → Gmail; alias → iCloud; no address refused; review copy never uses the alias; v256.
- Regressions: test1074 13/14 and testAS255 7/8 (version checks only); test1061 20/20. Acorn and node --check OK.

## v1076 (HTML only, 18/12/2026)
- Yaniv asked for a shortcut to his iCloud mail on the waiting-quotes card, with these choices: open the iPhone Mail app, header only.
- The open card's header has "✉️ פתח את המייל", a link to `message://` that opens iOS Mail at the inbox. It doesn't show on the minimized line.
- test1076 5/5. The copy page (Version 34) has index v1076.
- Deploy order is unchanged: AS v256 (+ gmail-po-import.gs) → index.html v1076.

## Note for Yaniv
To have clients see the email from iCloud, add yanivberg@icloud.com in Gmail settings → Accounts → "Send mail as". iCloud needs an app-specific password for SMTP smtp.mail.me.com:587. After that the app uses it automatically; until then, clients see it from the Gmail address.
