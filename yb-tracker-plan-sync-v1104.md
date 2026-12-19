# YB Tracker v1104: day plans stay the same on every device

**Status:** built and tested (test1104 14/14), not deployed. HTML only, no Apps Script change.

## Problem (Yaniv, 19/12/2026)
"Why is the weekly planning PDF different on the Mac and my iPhone?" Then: "Two different day plannings. I need it to be the same. At the moment the iPhone is the updated one."

**Cause:** every device keeps its plans in `localStorage yb_dayPlans`. Each place fetched a day from the sheet only when the device had **no copy at all**:
- `_pdWeekLoad` fetched only missing days;
- `_pdOpenDay` and `_pdAutoLoad` used the local copy first.

So a day changed on the iPhone stayed old on the Mac. This affected Day Planning, the weekly view, the weekly PDF and the notes card.

**Sheet check (Google Sheets connector, 19/12):** "Day Plans" holds plans through 28.12, last saved today at 12:45. The sheet looks current, so the Mac will copy from it.

## Fix: `_pdSync(opts)` (inserted before `_pdChips`)
- **How it decides what to reload:**
  - It reads `getDayPlans&list=1`, which gives, per day, the last "Updated" time plus the counts of jobs, mt and coord rows. That's the day's signature (`_pdSigOf`).
  - It compares that signature with `pl.srvSig`, saved the last time the day was loaded from the sheet.
  - A day that changed elsewhere, or exists only in the sheet, is reloaded with `getDayPlans&day=…` and `_pdFromRows`.
  - This device's AI notes, `stepsSug` and `built` for that day are kept.
- **Removing days:**
  - A day that no longer has rows in the sheet is removed on this device.
  - This only applies to days in the range of the list (the 14 latest days) and only when the list isn't empty.
  - Days with 0 rows in the list are treated as removed.
- **Never touched:**
  - a day with unsaved changes on this device (`pl.dirty`); those are saved to the sheet first, by the existing 7-second push;
  - the day open in Day Planning while an add/edit box is open (`_pdBusyDay`).
- **Requests:** they run one after another, because Apps Script answers one request at a time per user.
- **After a sync:** the planner and the notes card are re-rendered. On the pick screen, the selected jobs are reset to the new plan when the selection hadn't been changed.
- **When it runs:**
  - App start: `_pdStartup` runs the sync before `_pdAutoLoad`, so today's jobs come from the fresh plan.
  - Back to the app: at most once a minute, after 2.5 s.
  - Opening Day Planning: `_pdLoadPast` now calls `_pdSync({force:true})`.
  - The weekly view and its week buttons: `_pdWeekLoad` calls `_pdSync({keys: week})`. The 📅 weekly-PDF icon waits for it.
- **Limits:**
  - After this device saves a day, the next sync reloads it once, because the server's time changed. That's harmless.
  - Two edits on two devices within the same minute with the same row counts can be missed until the next change. The time is stored to the minute.
  - Whichever device saves a day last wins.
- **First run on the Mac:** none of its days has `srvSig` yet, so every listed day is reloaded once from the sheet, in the background, at app start.

## Tests
- test1104 14/14:
  - changed day reloaded with its note, and this device's AI note kept;
  - dirty day not overwritten and later saved;
  - deleted day removed;
  - days that exist only in the sheet are loaded;
  - only one request at a time;
  - no reloads when nothing changed;
  - the weekly view reloads a changed day;
  - the 📅 PDF shows a job just added on the other device;
  - a day with an open edit box is left alone until the box closes.
- Regression: test1093–test1103 fail only their old title checks.

## Deploy
index.html v1104 only. Once it's on both devices, open the app on the Mac: it copies every planned day from the sheet in the background.
