# Progress log

Session log. Append-only. Entry format: see `.claude/rules/orchestration.md`.

## 2026-12-23 — harness — init
Done: created the SDD harness (agents, skills, rules, hooks, templates), git init.
Check: hooks exercised manually (see docs/harness.md → "Testing the hooks").
Next: the user puts documentation into .source-docs/ → /sdd-ingest → /sdd-constitution → /sdd-specify 000-project-setup.
Open questions: stack, input method, target patient group — from the documentation.

## 2026-12-26 — harness — rework into an agent factory (agent-factory-spec)
Done: Lead/Builder/Judge/Verifier/Reviewer/Helper roles; run state machine in .claude/factory (run.mjs + state.mjs, run.json);
deterministic Judge on a clean worktree of the candidate SHA; machine verdicts bound to SHA + spec hash; bounded rework, helper rounds;
owner gates /sdd-approve <id> design and result; stop-guard, git-guard; /factory-run replaces /sdd-feature; ADR 0001.
Fixed: relPath treated paths on another drive as inside the project (Windows).
Check: node --test .claude/factory/test/run.test.mjs → 10/10 pass; hook smoke checks (gate exit 2 on code, push blocked).
Next: customer documentation into .source-docs/ → /sdd-ingest → /sdd-constitution → /factory-run project skeleton.
Open questions: none for the harness; the separate self-hosted factory (spec Phase 0) is out of scope here.

## 2026-12-26 — knowledge + constitution — ingest and ratification
Done: domain-researcher digested .source-docs/space-workshop-harness.md into docs/knowledge/ (10 files, src refs); owner answered Q-05/07/08/13 (D-06…D-09), documented defaults D-10; constitution v1.0.0 written, clinical-safety-reviewer PASS_WITH_NOTES, all 8 notes applied (deviations from rehab-safety.md recorded).
Check: grep "(src:" docs/knowledge/*.md → every file referenced; clinical-safety-reviewer → PASS_WITH_NOTES, 0 blockers.
Next: owner confirms the constitution → merge PR → /factory-run 000-project-setup.
Open questions: none blocking.

## 2026-12-26 — 000-project-setup — design (spec v3, plan v2, tasks)
Done: spec-writer spec v1→v3 (17 ACs, assumptions A-1, A-3…A-7); clinical + UX spec reviews PASS_WITH_NOTES, all notes folded; architect plan v2, research, data-model, contracts (game-module, input-source, rehab-test-api), ADR 0002–0009 (0009 = browser Back via history entries); clinical + UX plan reviews PASS_WITH_NOTES, all notes folded; task-planner tasks.md (65 tasks); /sdd-analyze CRITICAL 0 HIGH 0.
Check: AC grep coverage spec/plan/tasks ≥1 each; features.json ACs == spec block.
Next: owner `/sdd-approve 000-project-setup design`, then the run starts.
Open questions: confirm assumptions A-1, A-3…A-7 at the gate.

## 2026-12-26 — 000-project-setup — design revision (plan v3)
Done: architect pinned frame metrics in contracts/game-module.md (header 60, footer ≤ 2 rows/112, control column 240+12, marker 24, title row 28) after the 001 UX re-review; tasks.md updated (T-011, T-050…T-053, T-080/081, T-101/102).
Check: AC grep coverage ≥ 1 in spec/plan/tasks.
Next: owner design gate.

## 2026-12-26 — 001-circuit-board — design (spec v3, plan v4, tasks)
Done: spec v1→v3 (20 ACs); spec reviews clinical + UX PASS_WITH_NOTES, folded; plan v1 → reviews FAIL (clinical: easeBoard bypassed the never-harder rule; UX: field budgets ignored the 000 footer) → plan v2–v4 fixes; re-reviews PASS_WITH_NOTES; ADR 0010–0012 (renumbered from 0009–0011 to avoid a clash with 000's ADR 0009); tasks.md 83 tasks; /sdd-analyze CRITICAL 0 HIGH 0.
Check: AC grep coverage ≥ 1 in spec/plan/tasks; features.json ACs == spec block.
Next: owner design gate; run only after 000 is done.
Open questions for the gate: A-1 step-back-up after easing; lower bound 40…56 (default 48); obstacle cap 1; multi-parameter step-up (Q3); wires may cross.

## 2026-12-27 — 000-project-setup — design gate
Done: owner approved the design (/sdd-approve 000-project-setup design, hook recorded hashes); PR #4 merged earlier: harness.json Judge/verify/devServer commands set from plan "Harness commands".
Check: [approve-hook] design approved.
Next: run.mjs start 000-project-setup, Builder T-001.

## 2026-12-27 — 000-project-setup — T-001 (attempt 1, SHA b1e2de1)
Done: project scaffold (Vite 8 + React 19 + TS 6 strict, Vitest, Playwright, ESLint 10 + Prettier), CLAUDE.md Project commands, .claude/rules/stack.md; harness.json already matched the plan.
Check: npm ci && npm run check && npm run build → exit 0; playwright --list exits 1 on an empty suite (expected until the first e2e spec, T-043).
Next: T-010/T-011 (dictionary).

## 2026-12-27 — 000-project-setup — Foundational T-010…T-033 (attempt 1, SHA 75b75bb)
Done: dictionary + t(), game-module contract + shared contract helpers, ease acceptance, ids/seed/logger, lifecycle machine, check module, appReducer, repository queue + memory store, focus manager, mode detection + SimInputSource, tokens/styles, Button/ScreenHeading, app shell, test-mode install + __rehabTest v1.
Check: npm run check → 11 files, 162 tests pass; npm run build green; grep __rehabTest dist/ → no match.
Carry-over notes for later tasks: (1) the sim→INPUT bridge lives in the test API; when GameFrame (T-051) subscribes to input it must move there or inputs double; (2) repair text is computed inside the test API until T-041 progress.ts; (3) acceptEase returns its log line, the caller logs it; (4) boot HYDRATE is empty until T-073/T-075.
Next: T-034 e2e fixtures, then US1.

## 2026-12-27 — 000-project-setup — US1 station + rooms (attempt 1, SHA 337ae34)
Done: T-034 e2e fixtures; T-040/041 repair progress (A-6); T-042 room registry + original SVG icons; T-043/044 StationScreen (+ minimal history/settings screens); T-045/046 RoomRepairScreen. Playwright chromium + webkit installed locally (same as judge.setup).
Check: npm run build && npx playwright test e2e/room.spec.ts e2e/station.spec.ts → 63 passed; npm run check → 173 unit tests pass.
Next: US2 game frame (T-050…).

## 2026-12-27 — 000-project-setup — T-050/T-051 game frame (attempt 1, SHA e12cabe)
Done: GameFrame + FrameControls with pinned metrics; sim→INPUT bridge moved into GameFrame; interim minimal reminder (T-055 replaces); test-mode marker in the control column (stacked marker in T-081).
Check: e2e frame+station+room → 108 passed; npm run check → 173 unit pass.
Carry-over: (1) stacked header progress is absolutely centred, may overlap buttons at 200% text → T-101; (2) field reducedMotion uses only the in-app setting, not the device preference → settings/reduced-motion tasks; (3) acceptEase log wiring still pending (frame doesn't call ease yet).

## 2026-12-27 — 000-project-setup — US2 T-052…T-057 (attempt 1, SHA 9f45297)
Done: PauseScreen; ReminderCard (non-modal, Escape closes, focus restore); ConfirmDialog for reset/repeat. Flake in openReady analysed: per-test 30 s budget exhausted by a reload-heavy test, not a race → playwright timeout 60 s.
Check: full e2e → 276 passed; frame.spec webkit repeat-each=5 → 165/165; npm run check → 173 unit pass.
Carry-over: residual WebKit click "stable"-wait hang seen once in 330 stress runs → watch in T-120 hardening / Judge.
Next: T-058/T-059 history mirroring + visibility, T-060/T-061 Back e2e.

## 2026-12-27 — 000-project-setup — US2 end + US3 persistence (attempt 1, SHA cf5420c)
Done: T-058…T-062 Back via history entries, visibility pause, station after frame use; T-070…T-077 IndexedDB schema v1, validation + quarantine, boot restore, storage-failure notice, test-API failure simulators. One T-074 test defect (innerText vs textContent) fixed by the test author.
Check: npm run build && npx playwright test → 366 passed; npm run check → 266 unit pass.
Open risk: occasional WebKit worker hang seen twice (T-057 stress, T-061 first run) → address in T-120 before candidate.
Next: US6 test-mode marker + CSP (T-080…T-082).

## 2026-12-27 — 000-project-setup — T-110…T-121 (attempt 1, SHA a745c87)
Done: README + project commands (b23cdbe), hardening (a745c87); T-111 clean clone: npm ci/typecheck/lint/test/build all exit 0.
Check: T-121 Judge suite in a clean clone: setup/typecheck/lint/test/build exit 0; e2e run 1 exit 1 (webkit storage-failure.spec.ts:471, click on «Зрозуміло» never "stable" for 60 s), run 2 exit 0 (871 passed).
Next: root-cause the WebKit stable-wait hang (3rd sighting: T-057 stress, T-061, T-121) before submitting the candidate; no timeout/retry workaround.

## 2026-12-27 — 000-project-setup — WebKit stable-wait investigation (attempt 1, SHA a745c87)
Done: trace of the failed click shows no "element is not stable" retries and no screencast frames for 60 s → WebKit stopped delivering animation frames (renderer stall), not a moving element; app uses no requestAnimationFrame, only a 120 ms colour transition. Repro attempts: storage-failure.spec webkit ×100 → 100 passed; webkit + webkit-touch full suite ×2, 8 workers → 1148 passed, 0 failed.
Check: T-111 all exit 0; T-121 Judge suite: e2e run 2 → 871 passed (run 1 had the single WebKit stall).
Next: submit candidate; if the Judge fails on the same stall twice → helper round / owner decision (e.g. WebKit build or retries policy).
Open questions: environment-level WebKit (Windows build 2413) frame stall.

## 2026-12-27 — 000-project-setup — rework attempt 3 (SHA 57c5711)
Done: verification a2 → AC-10 FAIL (D-2: failed write swallowed, history entry lost). Fixes: T-902 retry kept puts with next write (f218edb), T-904 replay kept puts when page hidden (dab9773), T-903 ignore stale pointer presses on Button (57c5711, Verifier UX note on fast multi-click).
Check: npm run check → 298 passed; npm run build && npx playwright test → 880 passed, 23 skipped.
Next: candidate → Judge → Verifier (live Chrome, no downloads) → reviewers. Attempt 3 is the last: any FAIL → BLOCKED for the owner.
Open questions: owner asked that browser agents download nothing in her Chrome (no GIF export).

## 2026-12-27 — 000-project-setup — verification a3 → BLOCKED (attempt 3, SHA 4fd590d)
Done: Judge a3 PASS; Verifier a3 live in Chrome: 15 PASS, AC-12 MANUAL, AC-10 FAIL (D-3). a1 (title) and a2 (retry with next write) confirmed fixed; T-903 stale-press fix confirmed; no regressions found.
Check: D-3 repro — fail a save, complete, storage recovers, real reload with no other save → completion lost (history 1 → 0). Cause: hide handler (src/app/AppProvider.tsx:175-178) only queues replayKept() (repository.ts:290-291); the IndexedDB write starts after the handler returns and a real reload ends the page first. T-904's e2e waits for the write before reloading, so it stayed green.
Next: owner decision. Options: (1) one more attempt — synchronous journal of kept writes (localStorage) replayed at boot; (2) change the write-failed notice so it doesn't promise a retry and accept the rare loss (spec/notice change); then `! node .claude/factory/run.mjs resume 000-project-setup`.
Open questions: above.

## 2026-12-27 — 000-project-setup — final reviews → BLOCKED (attempt 3+1, SHA 6a2c3cc)
Done: Judge PASS; Verifier PASS (16 PASS, AC-12 MANUAL; D-3 fixed by T-905 journal); clinical-safety PASS_WITH_NOTES (N1/Q1: reminder not reshown after a reload-restored pause); code-reviewer FAIL (journal keeps a superseded put while the newer write is in flight → stale boot replay can overwrite a newer game record; minor: no notice when the boot replay fails); ux-accessibility FAIL (WCAG 4.1.3: frame progress/completed/interrupted text not in a live region; medium: reminder text scrolled out of view at 200% on phones, reset-group outline mimics the focus ring; low: wording, focus details).
Check: reviews saved verbatim in specs/000-project-setup/reviews/final-*.md; UX verdict recorded → blocked (attempt limit); code-reviewer verdict refused by run.mjs because the run was already blocked (its FAIL is in the saved report).
Next: owner decides on one more attempt, Q1 (reminder after reload) and optional wording changes; then `! node .claude/factory/run.mjs resume 000-project-setup`.

## 2026-12-27 — 000-project-setup — owner decisions after final reviews
Done: owner chose: fix only the two blocking defects (journal write-ahead T-906, frame live region T-907) plus three wording changes (T-908); Q1 answered "no reminder after a reload-restored pause, keep as is"; remaining review notes deferred to later features.
Next: owner runs `! node .claude/factory/run.mjs resume 000-project-setup`; then T-906 → T-907 → T-908 → candidate → Judge → Verifier → reviewers.

## 2026-12-28 — 000-project-setup — T-906 write-ahead journal (attempt 3, SHA 69476ed)
Done: owner resumed the run; test-engineer wrote 7 journal tests (5 red, 2 guards), implementer made the journal write-ahead and added a never-storable-value test.
Check (implementer's report): vitest src/platform/storage → 65 passed; npm run check → 322 passed; npm run build → exit 0; npm run e2e → 886 passed, 23 skipped.
Next: T-907 (frame live region) → T-908 (texts) → candidate → Judge → Verifier → reviewers.
Open questions: two tabs share one journal key, so an ordinary save in one tab can clear the other tab's journaled failed puts (multi-tab use is not covered by the spec); note for the reviewers.

## 2026-12-28 — 000-project-setup — T-907 frame status live region (attempt 3, SHA 539722e)
Done: e2e/status-region.spec.ts (9 red → green); progress, completed and interrupted texts share one role=status region that survives pause (GameFrame renders one <main>; PauseScreen exports its parts). The completed/interrupted text now sits between the title row and the task text.
Check (implementer's report): status-region.spec → 9 passed; npm run check → 322 passed; npm run build → exit 0; npm run e2e → 895 passed, 23 skipped.
Next: T-908 (texts) → candidate → Judge → Verifier → reviewers.
Open questions for the UX reviewer: interrupted text is already present when the region mounts, so it may not be announced; the message over scrolled content in the wide layout is untested; no real screen reader tested (MANUAL).

## 2026-12-28 — 000-project-setup — T-908 owner-accepted wording (attempt 3)
Done: «Не скидати», «останні зміни», pause line «Відпочинь скільки потрібно.»; new e2e checks for the pause line (frame, layout).
Check: npm run check → 322 passed; npm run build → exit 0; full e2e on the same code: run 1 exit 1 (webkit layout.spec.ts:289, rAF wait never resolved), run 2 exit 1 (webkit focus.spec.ts:172, 48.6 s stable-wait stall), run 3 exit 0 (904 passed, 23 skipped, 14.0 min). The run 1 test repeated ×40 with and ×40 without the change → 80 passed.
Next: candidate → Judge → Verifier → reviewers.
Open questions: WebKit frame stall (earlier: T-057, T-061, T-121) is not root-caused. Runs 1-2 took 18.7 min against the usual ~10.7; the laptop battery was at 4% right after them, so slow power is suspected, not proven. Run 3 was on AC power. The Judge limit is 15 min per command.

## 2026-12-28 — 000-project-setup — Judge PASS, paused for the day (attempt 3, SHA 0f7cfdb)
Done: T-906, T-907, T-908 committed; candidate 0f7cfdb; Judge PASS in a clean checkout. The owner asked to stop for today after the Judge.
Check: run.mjs judge → setup, typecheck, lint, test, build, e2e all exit 0 (e2e 904 passed, 23 skipped, 11.1 min); evidence/judge-0f7cfdb-a3.json.
Next: owner runs `! node .claude/factory/run.mjs resume 000-project-setup`; then Verifier (qa-evaluator, live Chrome, no downloads) on 0f7cfdb → code, clinical-safety and UX reviewers → owner acceptance. No code changes before that: they would void the Judge PASS.
Open questions: for the reviewers: two tabs share one journal key (T-906); interrupted text may not be announced on return, message over scrolled content untested (T-907); WebKit frame stall not root-caused (T-908 entry). For 001-circuit-board the Lead offered the owner a small playable slice first in the plan.

## 2026-12-29 — 000-project-setup — final reviews → two FAILs (attempt 3, SHA 0f7cfdb)
Done: Verifier PASS (16 PASS, AC-12 MANUAL); clinical-safety PASS_WITH_NOTES; T-906, T-907, T-908 confirmed fixed. code-reviewer FAIL: (R1) a failed read at boot leaves the app writing default records to the unread database and journal, so a stored level 5 becomes 1 (AC-10, AC-9); (R2, = O-8) a failed boot replay of the journal shows no notice (AC-10). ux-accessibility FAIL: (R3) with a storage notice at 200% text on a phone the frame's middle shrinks to 0 px (390×844) and «До станції» goes off-screen (844×390), hiding the reminder and the focused button (AC-13, AC-12, WCAG 1.4.4, 2.4.7).
Check (Lead): reviewer's storage script rerun → level 5 overwritten by 1, no notice on failed replay; own Playwright measurement at 200% → middle 0 px with the notice vs 236 px without (390×844), 10 vs 98 px and «До станції» at x 841–929 of 844 (844×390).
Next: owner decides on one more round (R1–R3). The code-review FAIL was held back until the UX review finished, so both sets of findings are on the same SHA.
Open questions: non-blocking notes, for the owner to include or defer: focus skips the reminder when a dialog closes after the page was hidden; sticky message can hide a focused field control (matters from 001); shared journal key for two tabs (O-11); queued writes not journaled (O-10); record the "no reminder after reload" decision in docs/knowledge/decisions.md and the contract.

## 2026-12-29 — 000-project-setup — owner decision after the second final reviews
Done: owner chose one more round that fixes only the three blocking defects: R1 → T-909, R2 → T-910, R3 → T-911. All other notes of the 2026-12-29 reviews are deferred to later features.
Next: owner runs `! node .claude/factory/run.mjs resume 000-project-setup`; then T-909 → T-910 → T-911 → candidate → Judge → Verifier → reviewers.

## 2026-12-29 — 000-project-setup — T-909 unread saved data is never overwritten (attempt 3, SHA 2817f1a)
Done: e2e reproduces the overwrite (12 red → green, 6 reset guards); boot decision moved to src/app/boot-session.ts: if restore fails, the session runs on a memory store without a journal and shows storage-unavailable.
Check (implementer's report): npm run check → 329 passed; storage-failure.spec → 45 passed; npm run build → ok; npm run e2e → 922 passed, 23 skipped (11.5 min).
Next: T-910 (notice when the boot replay fails) → T-911 (notice at 200% text on phones) → candidate.
Open questions: none.

## 2026-12-29 — 000-project-setup — T-910 notice when the boot replay cannot save (attempt 3, SHA 3de8c0e)
Done: 2 unit and 2 e2e tests red → green; replayJournal sends write-failed (not awaited) when its write fails.
Check (implementer's report): npm run check → 332 passed; storage-failure.spec → 51 passed; npm run build → exit 0; npm run e2e → 928 passed, 23 skipped (11.7 min).
Next: T-911 (frame with a storage notice at 200% text on phones) → candidate → Judge → Verifier → reviewers.
Open questions: write-failed and read-failed can show together; included in the T-911 tests.

## 2026-12-29 — 000-project-setup — T-911 frame usable with storage notices at 200% text (attempt 3, SHA ac72b6a)
Done: 18 layout tests red → green; notices share one scrolling area; in the short 200% layout notices and controls form the start column and the middle the end column.
Check (implementer's report): npm run check → 332 passed; npm run build → exit 0; npm run e2e → 946 passed, 23 skipped (12.4 min). After the full e2e only a CSS comment and the tick changed; T-911 tests, check and build were rerun. Lead looked at 4 of the screenshots: controls, progress and the focused button are visible.
Next: candidate → Judge → Verifier (Chrome) → reviewers.
Open questions for the reviewers: two notices at 200% on phones smaller than the AC-12 sizes (667×375, 360×640) push footer controls off-screen; at 200% portrait the reminder text is scrolled above «Зрозуміло» on arrival (deferred note); CSS subgrid needs iOS 16+ / Chrome 117+ (no browser floor in the documents); at 844×390 / 100% a future game with two service controls will not fit while a notice shows.

## 2026-12-29 — 000-project-setup — verification → FAIL on AC-13 (attempt 3, SHA a59fa62)
Done: Judge PASS (946 e2e passed, 23 skipped). Verifier: 15 PASS, AC-12 MANUAL, AC-13 FAIL (D-4); T-909, T-910, T-911 confirmed at the sizes they target. D-4: at 200% text on the area iPhone Safari leaves with its toolbars showing, (a) 390×664 with a notice puts «До станції», «Повторити» and «Почати з першого рівня» outside the view; (b) 750×342 without a notice leaves the middle 6 px high (54 px without the test-mode marker, per the Verifier).
Check (Lead): own Playwright measurement in Chromium and WebKit → (a) «До станції» at x 558–646 of 390; (b) middle 6 px; 390×844 and 844×390 fine with and without a notice. (a) comes from the frame rule added in T-911 (`height < 15rem` and `width < 38.75rem`), which has no minimum width, so a narrow portrait frame gets the landscape layout.
Next: owner decides: one more round for D-4, or limit the 200% requirement to the five AC-12 sizes (spec change, new design approval). Reviewers have not run on a59fa62.
Open questions: AC-13 names no screen sizes; the Verifier failed it because iOS Safari is the main entry. Minor: O-13 (focus lost after dismissing a notice by tap on touch WebKit), O-14 (a few text lines at 150% on 844×390 with a notice).

## 2026-12-29 — 000-project-setup — owner decision after the AC-13 FAIL
Done: owner chose to fix D-4 for iPhone → T-912; the spec stays as it is.
Next: owner runs `! node .claude/factory/run.mjs resume 000-project-setup`; then T-912 → advisory code and UX review of 0f7cfdb..HEAD before the candidate (advice only, no verdicts recorded) → candidate → Judge → Verifier → reviewers.

## 2026-12-29 — 000-project-setup — advisory code review of 0f7cfdb..a59fa62 (no verdict)
Done: issues 1 and 2 of the 0f7cfdb review confirmed fixed; no defect introduced by T-909..T-911. New finding on an older path: unusable write-journal data is dropped at boot without a notice (AC-10) → T-913, added by the Lead because the final review would fail on it.
Check (Lead): reviewer's script rerun → journaled level 6 that fails the guard: level 5 restored, no notice, journal gone; the same record in IndexedDB: level 6, read-failed, 1 quarantined.
Next: T-912 → T-913 → advisory UX review → candidate.
Open questions (minor, deferred): write-failed promises a retry that does not happen after a failed quarantine; an invalid history record is quarantined again at every boot; no test for the App.tsx notice layout effect, which may also move the player's scroll position; no `pageshow` handling (a page from the back/forward cache could save older progress).

## 2026-12-29 — 000-project-setup — T-912 frame at 200% text on iPhone Safari's visible area (attempt 3, SHA a78498d)
Done: layout matrix extended with 390×664 and 750×342 (0, 1, 2 notices) and a smaller-phone sweep (36 red runs → green); two small-phone layouts, minimum width for the T-911 rule; pause/back/resume always pinned.
Check (implementer's report): npx playwright test layout → 153 passed; npm run check → 332 passed; npm run build → exit 0; npm run e2e → 964 passed, 23 skipped (13.2 min).
Next: T-913 → candidate; advisory UX review runs alongside the T-913 tests.
Open questions: limits at 200% recorded in contracts/game-module.md: portrait under about 520 px high with a notice and landscape under about 326 px high can still cut some controls; 360×640 with a notice has a 108 px middle.

## 2026-12-29 — 000-project-setup — advisory UX review of a78498d (no verdict)
Done: the 0f7cfdb blocker (frame + notice at 200%) confirmed fixed live in Chrome; 585 screen/size/text/notice combinations swept. New finding: room, and tightly history/settings, with a notice at 150–200% text leave less than one line for the message (AC-13) → T-914, added by the Lead because the final review would fail on it.
Next: T-913 → T-914 → candidate → Judge → Verifier → reviewers.
Open questions (deferred): an arriving notice moves controls the player may be reaching for; weak scroll cue for a cut-off notice in landscape; 4 px gap between the middle's control and the footer at 390×664 / 200%; keyboard scrolling of room/history in real Safari to check by hand.

## 2026-12-30 — 000-project-setup — T-913 unusable write-journal data is kept and reported (attempt 3, SHA 5a5b59d)
Done: 19 unit tests red → green, 1 e2e (reload); journal-recovery.ts sorts the journal at boot, unusable data goes to quarantine before it leaves the journal, notice read-failed.
Check (implementer's report): npm run check → 350 passed; storage-failure.spec → 54 passed; npm run build → exit 0; npm run e2e → 967 passed, 23 skipped (13.2 min).
Next: T-914 (other screens with a notice at large text) → candidate; advisory code review of T-913 alongside.
Open questions: none for the owner; residual risks are in the implementer's report and data-model.md.

## 2026-12-30 — 000-project-setup — advisory code review of 5a5b59d (no verdict)
Done: no finding that would fail the final review; 3,000 fuzz runs with random storage failures and page deaths → 0 lost or regressed saves. Notes 1 and 3 (held entry replayed by a later version; untested fallback) → small task T-915.
Next: T-914 → T-915 → candidate → Judge → Verifier → reviewers.
Open questions: accepted limit: when localStorage refuses every write, even a shorter one, and the quarantine copy fails too, an older ordinary put can stay journaled.

## 2026-12-30 — 000-project-setup — T-914 screens readable with storage notices at large text (attempt 3, SHA e5a4507)
Done: 46 red T-914 runs → green, CSS only; 60/60 screenshots at 100% text byte-identical before and after.
Check (implementer's report): layout → 207 passed; npm run check → 350 passed; npm run build → ok; npm run e2e → 1021 passed, 23 skipped, 954 s. One webkit-touch stall in an intermediate run (fixtures.ts:641, page.evaluate timeout 120 s), not repeated.
Next: bring the e2e suite well under the Judge limit of 900 s without losing coverage → T-915 → candidate.
Open questions: none yet.

## 2026-12-30 — 000-project-setup — T-916 e2e suite under the Judge limit (attempt 3, SHA c2568cb)
Done: trace recording off (a failed test still leaves the error, a DOM snapshot and a screenshot), animation-frame waits replaced by a size check plus forced layout; same 1044 listed tests; broken layout rules still fail in a copy.
Check (test-engineer's report): npm run check → 350 passed; npm run e2e → 1021 passed, 23 skipped, 455 s (before: 954 s).
Next: T-915 → candidate → Judge → Verifier → reviewers.
Open questions: none.

## 2026-12-30 — 000-project-setup — T-915 entries judged unusable are never replayed (attempt 3, SHA 5ac1a25)
Done: unusable journal entries are marked in the journal before the quarantine copy; 3 tests red → green, 1 guard.
Check (implementer's report): npm run check → 354 passed; npm run build → exit 0; npm run e2e → 1021 passed, 23 skipped (7.6 min).
Next: candidate → Judge → Verifier → reviewers.
Open questions: none.

## 2026-12-30 — 000-project-setup — candidate cb6c2b0 passed all gates (attempt 3, SHA cb6c2b0)
Done: Judge PASS (354 unit, e2e 1021 passed, 23 skipped, 454 s); Verifier 16 PASS, AC-12 MANUAL; code, clinical and UX reviews PASS_WITH_NOTES.
Check (Lead's rerun): npm run check → 354 passed; npm run build → ok; Playwright storage-failure, persistence, reset, prod-build → 111 passed.
Next: owner: phone checklist in verification.md, then /sdd-approve 000-project-setup result. After it: push feat branch, PR, merge.
Open questions, all minor, to carry into 001: (1) first: reminder text scrolled above «Зрозуміло» at 150-200% text; (2) completion praise off-screen at 200% on small phones; (3) history order scrambled after a reload (sort by completedAt); (4) input accepted behind an open dialog, repeat dialog can get stuck (before camera games); (5) failed-read notice should say earlier progress is unchanged; (6) taps within ~300 ms after «Зрозуміло» ignored in Chromium; (7) O-15, O-16 label and heading clipping at 200%; (8) D-06 wording for a reload-restored pause.

## 2026-12-30 — 000-project-setup — owner's iPhone test and device retest (SHA cb6c2b0, not accepted)
Done: the owner reports that «Зробити крок» does not react on a real iPhone. qa-evaluator retested desktop, emulated Android and iPhone; report: evidence/qa/retest-devices.md (gitignored).
Check: iPhone emulation 12/12 runs pass, fault not reproduced; desktop 8/8 pass; Android 7/8 at 0.5 s between taps, 4/8 at about 0.2 s.
Findings: D1 (medium) the T-903 guard silently drops a second tap within ~300 ms on a button that appears in the same place (Android); D2 (medium) the step button is shown disabled before «Почати» with only 60% opacity as a cue; D3 (possible) the guard drops iOS clicks without a pointerdown; D4 (low) 640×280 at 200% text.
Next: owner's answers about the iPhone; decision to rework D1-D3.
Open questions: was the button pale, was «Почати» → «Зрозуміло» pressed, does «Пауза» work, which iPhone/iOS/browser.

## 2026-12-30 — 000-project-setup — owner declined cb6c2b0, fixes T-917..T-920 planned
Done: the owner believes the iPhone button was the disabled one (D2) and asked to fix everything. Tasks written: disabled step button, lost quick taps, reminder and praise scrolled away, history order and input behind a dialog.
Next: the owner cancels the run (no reject transition exists from ready_for_owner), then the Lead starts a new run on the same branch. Reviewers of the new candidate use base 44c9446, not the new run's base.
Open questions: none. Still deferred: O-15, O-16, D4 (very small screens at 200% text), notice wording after a failed read.

## 2026-12-30 — 000-project-setup — new run started; T-920 history order and input behind a dialog (attempt 1, SHA 5fb32bf)
Done: the owner cancelled the old run, new run on the same branch (review base stays 44c9446). 11 unit tests red → green.
Check (implementer's report): npm run check → 367 passed; Playwright reset, reminder, persistence, history-settings, test-mode → 177 passed.
Next: T-917 → T-918 → T-919 → candidate.
Open questions: none.

## 2026-12-30 — 000-project-setup — T-917 say how to start instead of a disabled step button (attempt 1, SHA 6a2b6f3)
Done: the check field shows no step button while it cannot act; the frame shows a start/continue line in every game; contract rule added.
Check (implementer's report): npm run check → 368 passed; Playwright start-hint, layout, frame, focus, reminder, status-region, reset, test-mode, a11y → 871 passed, 23 skipped.
Next: T-918 → T-919 → candidate. At 200% text on 390×664 the line is below the fold (the named button is in view): consider in T-919.
Open questions: none.

## 2026-12-30 — 000-project-setup — T-918 no lost taps, no reset by a fast tap series (attempt 1, SHA 9813cf1)
Done: each click is matched to its press at document level; destructive confirm buttons ignore a press within 500 ms of the previous one (Lead's choice over a permanently dead button area). Found on the way: a fast tap series at 200% text on small phones could reset the level (emulation).
Check (implementer's report): npm run check → 382 passed; Playwright quick-taps, frame, reset, focus, station, reminder, start-hint, room, back, history-settings, a11y → 814 passed, 59 skipped (36 new: touch or mouse cases that do not apply to a project).
Next: T-919 → candidate.
Open questions: on a real iPhone: near-miss taps, VoiceOver activation of the confirm button, real tapping speed.

## 2026-12-30 — 000-project-setup — T-919 reminder opens at its text, praise in view (attempt 1, SHA d6cd090)
Done: sticky «Зрозуміло» with the reminder text shown from its start, praise scrolled into view on completion, headings focused without a late scroll.
Check (implementer's report): npm run check → 382 passed; npm run build → ok; full npm run e2e → 1189 passed, 570 s.
Next: candidate → Judge → Verifier → reviewers (review base 44c9446).
Open questions: none. For the reviewers: the button is lower (48 px) than its neighbours at 200% text; its focus ring is clipped by a few px at 390×664 / 200%.

## 2026-12-30 — 000-project-setup — Judge FAIL on 8ef2f9a: e2e hung, not a test failure (attempt 1 → 2)
Done: e2e hit the 900 s limit. Evidence: the last dev-server output came at 570 s (the suite's usual length), then silence; 15 min later one Playwright worker was still waiting for an orphaned WebKitNetworkProcess whose browser process had gone. The individual results were lost: the evidence keeps only the tail of stderr. Leftover processes of this Judge run stopped by PID, ports 5180 and 4180 free.
Check: the same suite on the same product code passed before the commit → 1189 passed, 570 s (implementer).
Next: the Judge again on unchanged code. If the hang repeats, a helper round on the WebKit shutdown, not a longer limit.
Open questions: the cause is inside Playwright WebKit on Windows or its load; not proven. Earlier single WebKit stalls are recorded under T-908 and T-914.

## 2026-12-30 — 000-project-setup — Judge PASS, Verifier FAIL on 96e9454 (attempt 2 → 3)
Done: Judge PASS on unchanged code (1189 passed, 59 skipped, 555 s), so the earlier hang was not a product failure. Verifier: 14 PASS, AC-12 MANUAL, AC-4 and AC-13 FAIL: V-1 near-miss taps beside a button that replaced another are lost for good (WebKit emulation), V-2 confirm buttons ignore calm taps after a palm-and-finger touch. T-917, T-919, T-920 hold.
Check: verification.md; evidence/qa/negative-a8b.spec.ts, negative-a8e.spec.ts.
Next: T-921. The near-miss exception came from the Lead's clarification of T-918 and is narrowed now.
Open questions: O-17 to O-20 (minor) recorded in verification.md.

## 2026-12-30 — 000-project-setup — T-921 a calm tap on a button always acts (attempt 3, SHA c49422a)
Done: clicks matched to presses by pointerId from the newest calm press on; the gone-button box applies only within a fast series.
Check (implementer's report): npm run check → 396 passed; Verifier reproductions a8e 8 passed, a8b 9 passed; full e2e run 1 → 1 failed, 1208 passed, 99 skipped; run 2, unchanged code → 1209 passed, 99 skipped. The failed test ([webkit] storage-failure.spec.ts:1156, «Назад» never became stable within 60 s, no click was sent) passed 30 of 30 repeats.
Next: candidate → Judge → Verifier → reviewers.
Open questions: WebKit under Playwright on this laptop stalls now and then (this run, the hang on 8ef2f9a, T-908, T-914). Cause not proven. It can fail the Judge without a product defect; no retries or longer limits were added.

## 2026-12-31 — 000-project-setup — be96c74: UX review FAIL, run blocked (attempt limit)
Done: Judge PASS (1209 passed, 99 skipped, 575 s); Verifier 16 PASS, AC-12 MANUAL; code and clinical reviews PASS_WITH_NOTES; UX FAIL for one cause: a held Enter key runs through several controls.
Check (Lead's rerun of the reviewer's hold.cjs and flash.cjs): confirmed in Chromium and WebKit; from «Пауза» the task resumes after about 0.5 s and completes by 0.65 s; the dialogs flash 11-14 times a second. Space is not affected.
Next: the owner resumes the run → T-922 → candidate → Judge → Verifier → reviewers.
Open questions, minor, for 001: room cards outside the press rule for double clicks; unused parts of presses.ts; COMPLETE behind a dialog; Button.tsx header text; the start line below the fold at 200% text; O-17 to O-23.

## 2026-12-31 — 000-project-setup — T-922 done (resumed run, attempt 3, SHA 293ad3b)
Done: the owner resumed the run; red tests for a held Enter (e2e/held-key.spec.ts), then the fix: repeated Enter keydowns on any button are cancelled in the press tracker's page-wide listener.
Check (implementer): held-key.spec.ts 18 failed before, 50 passed after; npm run check 397 passed; full e2e 1259 passed, 124 skipped, 0 failed (9.8 min).
Next: candidate → Judge → Verifier → reviewers.
Open questions: none new. A standalone throwaway demo of 001 was made for the owner outside the repository; it is not product code.

## 2026-12-31 — 000-project-setup — READY_FOR_OWNER (attempt 3, SHA 4e26cd8)
Done: Judge, Verifier and all three reviewers passed on 4e26cd8; the held Enter defect is fixed (T-922).
Check: Judge clean checkout → 397 unit passed, e2e 1259 passed, 124 skipped (585 s); Verifier → 16 PASS, AC-12 MANUAL; code, clinical and UX reviews → PASS_WITH_NOTES. Lead's rerun of hold.cjs → one activation per hold in Chromium and WebKit.
Next: the owner checks on her phone, then /sdd-approve 000-project-setup result → push feat/000-project-setup, PR, merge → 001-circuit-board design gate.
Open questions, minor, for 001: text below the fold at 200% (start hint, reminder; put "stop and rest" first); N11 several quick separate Enter presses can close the reminder and resume; room cards outside the pointer press rule; O-17 to O-23; listener cleanup not unit-tested.

## 2026-12-31 — 000-project-setup — DONE (attempt 3, SHA 4e26cd8)
Done: the owner accepted the result with /sdd-approve 000-project-setup result; run record written.
Check: approve hook → result approval recorded for 4e26cd8; only specs/ files changed after it. AC-12 is counted as passed on the owner's acceptance; no separate phone report was given.
Next: push feat/000-project-setup, PR, merge → check that the 001-circuit-board artifacts match the finished frame → its design gate.
Open questions, minor, for 001: as listed in the READY_FOR_OWNER entry above.
