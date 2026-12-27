---
feature: 000-project-setup
verified_at: 2026-12-27 19:20
candidate_sha: 57e3e953a47346703e48d00261cc94f766158c31
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: REJECT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context. Revision check: `git rev-parse HEAD` = `57e3e953a47346703e48d00261cc94f766158c31`
(the candidate). The only working-tree change is `specs/features.json` (status mirror), so the code is the candidate.
`sha256sum specs/000-project-setup/spec.md` = `0e9ef93c…7c15`, which matches the brief.

**Browser: unavailable.** This session has no Claude in Chrome tools (`ToolSearch "claude-in-chrome"` → no matching tools).
Under the mandate, every AC whose plan verification method includes a live Chrome check (`C` in plan.md "AC traceability" and
"Browser verification") is `UNVERIFIED (browser unavailable)`, even when the automated suite passes. That covers every user-facing
AC. Playwright e2e (Chromium, WebKit, WebKit touch emulation) is recorded below as supporting evidence. It is emulation,
not a live check in Chrome, and not iOS Safari on a device.

## Checks
Run by the Verifier on the candidate working tree. Logs: `specs/000-project-setup/evidence/qa/`.

| Command | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 (`qa/typecheck.log`) |
| `npm run lint` | ✅ exit 0. ESLint `--max-warnings=0`; Prettier: "All matched files use Prettier code style!" (`qa/lint.log`) |
| `npm run test` | ✅ 17 files, 283 tests passed (`qa/unit.log`) |
| `npm run build` | ✅ exit 0, `dist/assets/index-*.js` 257.30 kB (`qa/build.log`) |
| `npx playwright test` (= `npm run e2e`) | ✅ 871 passed, 23 skipped, 0 failed (10.4 min), exit 0 (`qa/e2e.log`). The skips are by design: the keyboard focus-indicator ×20 and keyboard-walk ×1 tests run only in the desktop projects, and the tap walk ×2 runs only in the touch project |
| Judge (clean worktree, `npm ci` from the lockfile) | ✅ `evidence/judge-57e3e95-a1.json`: setup, typecheck, lint, test, build and e2e all exit 0, `cleanCheckout: true`, result PASS |
| Verifier negative cases `npx playwright test -c specs/000-project-setup/evidence/qa/negative.config.ts` | ✅ 9 passed, exit 0, no console errors (`qa/negative.log`) |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome (Claude in Chrome) |
|---|---|---|---|
| AC-1 | **FAIL** | `e2e/station.spec.ts` "AC-1: station is titled…" ✅; `src/i18n/uk.test.ts` ✅; ESLint no-literal rule ✅. **Defect:** the browser tab title is the literal `<title>Космічна майстерня</title>` in `index.html:6`. It is not taken from the dictionary (`'app.title'` in `src/i18n/uk.ts:16` exists, but nothing sets `document.title`: `grep document.title src` finds nothing). The AC requires *every* user-visible string to come from the single shared dictionary, and the lint rule covers only JSX. Every other string comes from `t()`: the only Cyrillic outside `uk.ts` is in comments | browser unavailable |
| AC-2 | UNVERIFIED | `e2e/station.spec.ts` (8 AC-2 tests) ✅; `src/domain/progress.test.ts` ✅. Own N1: repair points 0→1→2, unchanged (2) after reset and after a new completion at level 1, never "%" | browser unavailable |
| AC-3 | UNVERIFIED | `e2e/room.spec.ts` (name, message, only «Назад»/«До станції», focus on «Назад», both lead to the station, ×5 rooms) ✅ | browser unavailable |
| AC-4 | UNVERIFIED | `e2e/frame.spec.ts` (elements per state, every visible button acts, repeat confirm/cancel/Escape, repeat after completion, pinned metrics) ✅; `lifecycle.test.ts`, `generator-contract.test.ts`, `ease.test.ts` ✅. Own N6: «Повторити» after completion → same level, `ready`, progress 0, historyCount unchanged | browser unavailable |
| AC-5 | UNVERIFIED | `e2e/reminder.spec.ts` (named region, not a dialog, no digits, one close button, never covers «Назад»/pause at 5 viewports, «Назад» works by click and keyboard while open, resume keeps progress) ✅ | browser unavailable |
| AC-6 | UNVERIFIED | `e2e/frame.spec.ts` "completion feedback… reduced motion… one history entry", "five rapid «Наступний рівень» → +1" ✅. Own N6: after reload a completed task stays `completed` with historyCount 1; a double «Наступний рівень» → level 2 | browser unavailable |
| AC-7 | UNVERIFIED (+ MANUAL part) | `e2e/frame.spec.ts` leave/hide tests, `e2e/back.spec.ts` ✅; `nav-history.test.ts`, `visibility.test.ts` ✅. Own N4: hidden with the reminder open → paused; hidden while paused → stays paused; `completeTask()` while paused credits nothing; hidden on completed → no change. Own N9: browser Back on the pause screen → station, `interrupted`, progress kept, URL keeps `?input=sim` | browser unavailable. Real minimise / Android back / iOS swipe: MANUAL |
| AC-8 | UNVERIFIED | `e2e/reset.spec.ts` (dialog text, verb labels, focus on «Залишити», Escape/backdrop/Back/close cancel, confirm only Плата, double confirm one effect) ✅; `e2e/station.spec.ts` repair kept ✅. Own N5: reload with the reset dialog open → no reset, level 2 kept, dialog gone | browser unavailable |
| AC-9 | UNVERIFIED (+ MANUAL part) | `e2e/persistence.spec.ts` (3 tests) ✅; `idb.test.ts`, `repository.test.ts` ✅. Own N6: level and history survive two reloads | browser unavailable. Close/reopen on the phone: MANUAL |
| AC-10 | UNVERIFIED | `e2e/storage-failure.spec.ts` (write failure, invalid record quarantined with the raw original, future record version, future DB version → memory, player DB untouched) ✅; `repository.test.ts`, `validation.test.ts` ✅. Own N8: repeated write failures → the notice is shown once and stays dismissed (`dismissed:["write-failed"]`, not re-shown); the app stays navigable; after `simulateStorageFailure('none')` saves commit (`pendingWrites` 0) | browser unavailable |
| AC-11 | UNVERIFIED | `e2e/history-settings.spec.ts` (empty state with no digits, statement, reduced-motion default follows the media query both ways, «Назад») ✅; `reduced-motion.test.ts` ✅ | browser unavailable |
| AC-12 | UNVERIFIED (+ MANUAL part) | `e2e/layout.spec.ts` (state set S × 5 viewports × 200% text, pause controls without scrolling, dialogs/reminder at 844×390, resize with the dialog open, static safe-area/orientation/fullscreen checks) ✅ | browser unavailable (plan: `resize_window` walk). Notch/home indicator and real rotation: MANUAL |
| AC-13 | UNVERIFIED (+ MANUAL part) | `e2e/a11y.spec.ts` (targets ≥ 44×44 with no overlap in S × 5 viewports × 200%; axe WCAG 2.2 AA 0 violations; focus outline ≥ 2 px with ≥ 3:1 contrast; keyboard-only walk; tap-only walk; state as text; reduced motion → no animations) ✅ | browser unavailable. iOS text size and 200% zoom on the device: MANUAL |
| AC-14 | UNVERIFIED | `e2e/test-mode.spec.ts` ✅, `e2e/prod-build.spec.ts` (prod `?input=sim` → no marker, no entry, no API) ✅, `mode.test.ts` ✅. Own N7: after a sim completion, `/`, `/?input=SIM`, `/?input=sim2`, `/?input=` and `/#input=sim` all open normal use (no API, marker or check entry; player station still «Станцію ще не відремонтовано»; localStorage, sessionStorage and cookies empty) | browser unavailable |
| AC-15 | **PASS** | Judge `judge-57e3e95-a1.json`: clean worktree, `npm ci` from the lockfile, then typecheck, lint, test and build each exit 0. Re-run by the Verifier: all exit 0. Commands are documented in `CLAUDE.md` "Project commands" and `README.md:26-38` | n/a (not a browser check) |
| AC-16 | UNVERIFIED | `e2e/frame.spec.ts` "pause screen" (one activation by click and keyboard; resume, «Назад» and reset each in one action with the reminder open) ✅; `e2e/layout.spec.ts` pause controls in view ✅. Own N3: a double click on pause → paused once; resume → active, progress kept | browser unavailable |
| AC-17 | UNVERIFIED | `e2e/focus.spec.ts`, `e2e/reset.spec.ts` (focus trap ×10 Tab, return to opener), `e2e/reminder.spec.ts` (focus on «Зрозуміло», no trap, focus after close), `e2e/room.spec.ts` ✅; `focus-target.test.ts` ✅ | browser unavailable. Screen reader on the device: optional MANUAL |

Browser console: not observed in Chrome (browser unavailable). In the Verifier's Playwright negative run (Chromium) `console.error`
and `pageerror` were collected in every test: none (`CONSOLE ERRORS: []` ×9). `[rehab] write failed …` / `write skipped …`
warnings appear only in tests that deliberately simulate storage failure.

### Own negative and regression cases (`evidence/qa/negative.spec.ts`, log `evidence/qa/negative.log`)
| # | Case | Expected | Actual | Result |
|---|---|---|---|---|
| N1 | complete → next level → complete → (next) → reset → complete at level 1 | repair never decreases, no "%" | points 0,1,2,2,2; texts «Станцію ще не відремонтовано», «Відновлено 1 рівень станції», «Відновлено 2 рівні станції» ×3; level after reset 1 | ✅ |
| N2 | `loseTracking()` mid-task, then `input(step)` and `completeTask()`, then `restoreTracking()` | paused, nothing credited, no auto-resume | `paused`, done 1 (unchanged), history 0; still `paused` after restore | ✅ |
| N3 | two synchronous clicks on pause | one pause; resume keeps progress | paused + reminder; resume → `active`, done 1 | ✅ |
| N4 | hide/show with the reminder open, while paused, while completed | paused / paused / completed; no credit | `paused`, `paused`, `completeTask` while paused → still `paused`, done 0; completed stays completed, history 1 | ✅ |
| N5 | reload with the reset dialog open at level 2 | no reset | station, dialog null, level 2, history 1 | ✅ |
| N6 | completion survives reload; repeat after completion; double «Наступний рівень»; reload | completed kept; repeat adds no history; level +1 once; persisted | as expected (level 2, history 2 after the second completion) | ✅ |
| N7 | normal mode after sim, malformed switch values | normal use, nothing remembered | all five URLs: API undefined, no marker, no entry, repair «не відремонтовано», storage empty | ✅ |
| N8 | repeated write failures, dismiss, recovery | notice once per session, app usable, saves resume | `dismissed:["write-failed"]`, not re-shown, `pendingWrites` 0 after recovery | ✅ |
| N9 | browser Back on the pause screen | acts as «Назад» | station, `interrupted`, progress 1 kept, URL `?input=sim` | ✅ |

Two first-run failures of N1 and N8 were errors in the Verifier's script, not product defects: «Почати з першого рівня» is (correctly,
per AC-4) not offered in `completed`, and an interrupted task must be resumed with «Продовжити» before stepping. I corrected the script
and re-ran it, and the log above is from the second run.

## Requires manual human verification
Owner checklist (plan.md "Browser verification", D-09). Real phone and computer. Emulation results do not count for these.
- [ ] Open `npm run dev -- --host` on the phone over LAN: the station and the five rooms in portrait and landscape; no horizontal scroll (AC-2, AC-12).
- [ ] Safe-area clearance on the iPhone: nothing under the notch, the rounded corners or the home indicator (AC-12).
- [ ] Rotate the phone with the reset dialog open: the dialog stays open, its buttons are reachable, and the state is unchanged (AC-12).
- [ ] With `?input=sim` on the dev server: start the check task, minimise the browser, return → pause screen, progress kept (AC-7).
- [ ] Android system back / iOS edge swipe on the room, history, settings and game screens behaves like «Назад» (AC-7).
- [ ] iOS Settings → Text Size large, and Safari page zoom 200%: all text and controls readable and usable (AC-13).
- [ ] Reload and close/reopen the tab on the phone: levels, the active task and history are kept (AC-9).
- [ ] Optional: VoiceOver spot check of names and focus moves (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | UNVERIFIED in Chrome; automated ✅ | e2e AC-16/AC-7 suites; N3, N9. Stopping is never a failure: interrupted text «Завдання чекає на тебе…», no history entry |
| Input loss | UNVERIFIED in Chrome; automated ✅ | N2: `loseTracking()` → paused, nothing credited, no auto-resume; N4 hidden → paused |
| Session limit | n/a | no session timers by decision (constitution "Deviations"); none introduced |
| Camera / input refusal | n/a | no camera in 000 (input via buttons / sim) |

## Reviews
- clinical-safety-reviewer: pending (after the Verifier).
- code-reviewer: pending.
- ux-accessibility-reviewer: pending. Observation for UX: in `completed` and `interrupted` the test-only check field still shows a
  disabled «Зробити крок» (`src/games/check/CheckField.tsx`). It is test-mode only and outside the AC-4 service-control list, but
  worth a look against "every shown control shall perform its action".

## Unfinished tasks and issues
- Tasks: all tasks in `tasks.md` are ticked (72 `[x]`, 0 `[ ]`).
- **Defect D-1 (AC-1):** `index.html:6` hard-codes the document title instead of taking it from `src/i18n/uk.ts` `'app.title'`. A
  separate copy of a user-visible string (the browser tab, task switcher, bookmarks) lies outside the single dictionary and outside the
  no-literal lint rule.
- **Blocker for acceptance:** no live Chrome check was possible (Claude in Chrome tools not present in this session), so AC-1…AC-14,
  AC-16 and AC-17 cannot be PASS.

## Recommendation
**Send back.** Fix D-1 (AC-1): set `document.title` from `t('app.title')` at boot, or otherwise derive the tab title from the dictionary,
and cover it with a check. The task that owns it is T-011 (dictionary) or T-032 (app shell). After that, re-run the Verifier with the Claude in Chrome
extension connected so that the live walk in plan.md "Browser verification" can turn the UNVERIFIED ACs into PASS. The automated
evidence is strong: Judge PASS, 871 e2e and 283 unit tests green, and 9 independent negative cases green.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "57e3e953a47346703e48d00261cc94f766158c31",
  "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15",
  "criteria": {
    "AC-1": "FAIL",
    "AC-2": "UNVERIFIED",
    "AC-3": "UNVERIFIED",
    "AC-4": "UNVERIFIED",
    "AC-5": "UNVERIFIED",
    "AC-6": "UNVERIFIED",
    "AC-7": "UNVERIFIED",
    "AC-8": "UNVERIFIED",
    "AC-9": "UNVERIFIED",
    "AC-10": "UNVERIFIED",
    "AC-11": "UNVERIFIED",
    "AC-12": "UNVERIFIED",
    "AC-13": "UNVERIFIED",
    "AC-14": "UNVERIFIED",
    "AC-15": "PASS",
    "AC-16": "UNVERIFIED",
    "AC-17": "UNVERIFIED"
  },
  "fingerprint": "AC-1 document title hard-coded in index.html, not from the shared dictionary",
  "summary": "1/17 PASS (AC-15); AC-1 FAIL (index.html title literal outside the dictionary); 15 UNVERIFIED: Claude in Chrome unavailable, automated suites all green"
}
```
