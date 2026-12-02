# Job stages (שלבי ביצוע) on the 📋 תדריך — HTML v1041 + Apps Script v246, reorder in HTML v1042 (01–02/12/2026)
Yaniv's spec (answers): stage = a work step; added with ＋ on the תדריך, AI can suggest and he approves, manual add also; learning = show in 💫 tips + pre-fill new jobs + save to the sheet; placement = where the תדריך is shown (accordion).

## v1042 addition — reorder stages (HTML only, AS stays v246)
Yaniv's answers: drag handle · a "סדר" button (reorder mode) · done stages move freely · the order he leaves is the learned order (already what the sheet's Order column stores).
- Header button "סדר" (only with ≥2 stages; id stgBtns-i, rebuilt by `_stgRefresh`) → `_stg.order = key`; list shows only rows `.stgRow` with a ≡ grip (`.stgGrip`, touch-action:none) and a hidden `#stgOrdMark`. Header then shows only "סיום".
- Drag: `_stgDragStart` makes a fixed floating ghost (clone), the real row is the placeholder (opacity .25) and is moved in the DOM by comparing the ghost centre with sibling midpoints (`_stgDragPlace`). rAF loop auto-scrolls the nearest scrollable ancestor when the finger is within 90 px of the top/bottom edge.
- ⚠ Listeners are on `window` (pointermove/up/cancel, touchmove preventDefault), NOT on the grip: re-inserting the row drops pointer capture on the grip, and the first version never got pointerup (found by the test).
- Drop → `_stgDragEnd(false)` reads the `data-id` order; unchanged order = no write, no save; changed = `_stgMutate` (dirty, debounce, POST whole list in the new order).
- `_stgOpen()` is true while order mode or a drag is active, so the 500 ms tick does not re-render under the finger. Stale mode (marker missing) resets; closing the accordion clears add/edit/order and cancels a drag.
- Tests: Playwright 18 checks PASS (button only with ≥2 stages, grips, no tick/edit/delete in order mode, ghost, tick survival, order stored + POSTed, done flag travels, drag to top, no-op drag saves nothing, timer still ticks, closing clears mode, button appears when a 2nd stage is added) + the 32 v1041 checks still PASS. Not tested on a real iPhone (pointer events + touch-action:none on iOS Safari).

## HTML v1041 (index.html)
- Block `_stgBlockHtml(i,p)` replaces the read-only "שלבי ביצוע" section inside `_surveyPanelHtml(p,i)`. Rows: tick (done + doneAt), ✏️ inline edit, ✕ delete; header buttons ✨ הצע / ＋. Accordion header badge `· done/total` (id stgBadge-i).
- Store: localStorage `yb_jobStages` = {key:{jobId,client,cat,desc,upd,dirty,stages:[{id,t,done,doneAt,src}]}}; key = job id, or `n:`+_efLoose(title) when the job has no id (local only, never POSTed). Max 200 entries (oldest by upd dropped).
- Until the first change the list is VIRTUAL: seeded from `_briefingStepsFor` (ids b0,b1…), nothing stored. No fake briefing is created for jobs without one (panel shows the stage block + a note).
- src values: brief | manual | ai | hist. Dedupe by `_efLoose` text.
- Sync: change → 1.2 s debounce → POST text/plain `?action=saveJobStages` (whole list). `dirty` cleared only on `{ok:true}`; `_stgFlushAll` retries 6 s after load and on every later change. Old Apps Script (before v246) answers 'OK' → stays dirty, harmless.
- Opening the accordion (`_stgOnOpen`, once per job per session): getJobStages (a) loads own rows from the sheet if this phone has no entry (other device), (b) when the job has no stages at all asks `similar=1` and offers the best similar job's TICKED stages as grey suggestions (src hist). Nothing is written until he taps ＋ / "קבל הכל".
- ✨ = suggestJobStages (AI, ~28 s client timeout). Same approve-first rule.
- Tick-guard: the 500 ms tick skips renderProjectBtns while `_stgOpen()` (add or edit input open). A stale flag (input not in DOM) is reset. Closing the accordion clears add/edit.
- Version spots (title, Version:, heroVersion), "AS v246 expected" in 3 places, probe `j.v >= 246`, notes block lists the 3 new actions.

## Apps Script v246 (Code.gs, 127 `action === '` matches, was 123)
- Sheet `Job Stages`: Updated | JobID | Client | Category | Description | Order | Stage | Done | DoneAt | Source. Created on first save, added to `isSystemSheet`.
- saveJobStages (POST body JSON; replaces ALL rows of the job under LockService), getJobStages (own + optional similar), suggestJobStages (Gemini 2.5 Flash JSON; without GEMINI_API_KEY returns history-only stages).
- Learning rule: only jobs with ≥1 TICKED stage are "real history" (`ybStgSimilar`); unticked stages are stored as planned and ignored for learning. getJobTips now adds `REAL WORKING STAGES …` and `STAGES ALREADY ON THIS JOB …` to its prompt and the job ids to the allowed `learned.from` set.
- doPost routes saveJobStages to doGet (keeps e.postData). ybVersion → 246.
- ⚠ FOUND, NOT CHANGED: in doPost the v236 `SURVEY_POST_ACTIONS` block (saveProjectSurvey / savePreProjectSurvey) sits after `return doGet(syntheticE)` inside the AI_ACTIONS `if` → unreachable, so those two POSTs still end in 'OK' and the sheets `Pre-Project Surveys` / `Job Surveys` are likely still not filled. Fixing it would start writing briefings to the sheet (behaviour change) — ask Yaniv first.

## v1041 tests
Playwright (http://localhost, mocked /exec) 32 checks PASS — virtual seed, tick, doneAt, POST body, dirty/flush, add + Enter keeps focus, typed text survives ticks, duplicate refused, edit, delete, AI suggest filtered + nothing saved before approval, accept one/all, similar prefill (hist), no-job-id local only, load from sheet, failed save retry, closing clears state, timer still ticks, no page errors. Node mock test of the sheet helpers 11 PASS. acorn parse OK for the HTML script blocks and Code.gs; `findColumns` byte-identical.
Not tested live: the real Gemini answer, the real sheet creation, iPhone keyboard behaviour.
Deploy order: Code.gs v246 as New version on the EXISTING deployment (also carries v245) → then index.html (v1042 includes v1037–v1041).
