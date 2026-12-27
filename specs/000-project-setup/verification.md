---
feature: 000-project-setup
verified_at: 2026-12-27 20:20
candidate_sha: cbe72cb3fe51dd56b4490c48bb63abf9caa7edbf
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: REJECT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context, rework attempt 2. Revision check: `git rev-parse HEAD` = `cbe72cb3fe51dd56b4490c48bb63abf9caa7edbf`
(the candidate), and `git diff --name-only cbe72cb HEAD` is empty. The only working-tree change is `specs/features.json` (run mirror).
`sha256sum specs/000-project-setup/spec.md` = `0e9ef93c…7c15`, which matches the brief. Tasks: 73 `[x]`, 0 `[ ]` (T-901 included).

**Browser: Claude in Chrome, available.** I worked in my own tab on `http://localhost:5173/?input=sim`, using real clicks and keys
(`computer`), the browser's Back, `javascript_tool` → `window.__rehabTest`, `read_page`/`find`, and console reads. I confirmed that the
page Chrome loaded is the candidate: the SHA-256 of eight modules served to the tab (`main.tsx`, `uk.ts`, `GameFrame.tsx`, `FrameControls.tsx`,
`rehab-test-api.ts`, `app-state.ts`, `ConfirmDialog.tsx`, `index.html`) matches the same modules fetched from this machine's dev server.
The tab is closed and the sim DB was reset at the end.
Limits of the live walk: (1) Chrome refused `resize_window` (the window stays 1552×832, viewport 2048×926 CSS px), so I measured the
five AC-12 viewports inside same-origin iframes of exactly those sizes in the same Chrome. (2) The two GIFs I exported
(`000-project-setup-AC-4-5-6-16-frame-pause-repeat-next.gif`, `000-project-setup-AC-7-8-hide-pause-reset.gif`) went to Chrome's download
folder, which I could not find on disk, so they are not in `evidence/`. Screenshots saved from Chrome are in `evidence/` (listed below), and
the `javascript_tool` state readouts quoted in this file are the primary live evidence.

## Checks
Logs: `specs/000-project-setup/evidence/qa/`. Vite refuses to start a second dev server for the project while the owner's 5173 server
is running (`vite:command-lock`, first attempt in the repo checkout: exit 1 before any test ran). So I ran e2e and the negative suites in a
clean `git archive cbe72cb` export with `npm ci` in the scratchpad. Same tree, no other changes.

| Command | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 (`qa/typecheck.log`) |
| `npm run lint` | ✅ exit 0, ESLint `--max-warnings=0`, "All matched files use Prettier code style!" (`qa/lint.log`) |
| `npm run test` | ✅ 18 files, 286 tests passed (`qa/unit.log`); includes the new `src/i18n/no-hardcoded-text.test.ts` |
| `npm run build` | ✅ exit 0; `dist/index.html` `<title></title>`, the bundle sets it from `app.title` (`qa/build.log`, `qa/build-copy.log`) |
| `npm run e2e` (clean export) | ✅ 871 passed, 23 skipped (desktop-only/touch-only by design), 0 failed, 11.4 min, exit 0 (`qa/e2e.log`) |
| Judge `evidence/judge-cbe72cb-a2.json` | ✅ clean worktree, `npm ci`, typecheck, lint, test (286), build, e2e (871 passed): all exit 0, PASS |
| Verifier negatives a1 `negative.config.ts` (N1–N9) | ✅ 9 passed, `CONSOLE ERRORS: []` (`qa/negative.log`) |
| Verifier negatives a2 `negative-a2.config.ts` (title T1×4, T2) | ✅ 10 passed in chromium and webkit (`qa/negative-a2.log`) |
| Verifier negative `negative-d2.config.ts` (N10, defect D-2) | ❌ **1 failed**: expected the history entry to survive, received 0 (`qa/negative-d2.log`) |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome (Claude in Chrome) |
|---|---|---|---|
| AC-1 | PASS | `no-hardcoded-text.test.ts` (index.html `<title>` empty, no Cyrillic; `document.title = t('app.title')`; no Cyrillic literal/template/JSX in src) ✅; `station.spec.ts` AC-1 + `toHaveTitle` ✅; `prod-build.spec.ts` `toHaveTitle` ✅. Own T1: raw HTML title `""` in dev and prod, and `document.title` is already «Космічна майстерня» at DOMContentLoaded and first render; T2: title unchanged on 14 screens/states | `document.title` = «Космічна майстерня», one `<title>`; station, rooms, history, settings, frame, reminder, dialogs, notices: all text Ukrainian, no placeholders (innerText quoted in the walk). The D-1 fix holds |
| AC-2 | PASS | `station.spec.ts` (8 AC-2 tests) ✅; N1 ✅ | Fresh: «Станцію ще не відремонтовано», «Почати ремонт», 5 rooms with name, an `aria-hidden` SVG icon of its own (distinct markup), «Рівень 1», «Ремонтується», «Історія», «Налаштування». A real click on «Почати ремонт» → room Плата. After completions: «Відновлено 1/2/3 рівні станції», CTA «Продовжити ремонт» resumes the interrupted task; repair stayed 3 after a reset |
| AC-3 | PASS | `room.spec.ts` ×5 rooms ✅ | All 5 rooms: heading = room name, message «Цей відсік ще ремонтують…», buttons only «Назад»/«До станції», focus on «Назад»; alternating «Назад»/«До станції» → station each time |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts`, `generator-contract.test.ts` ✅ | Active: «Назад», «Пауза», «Повторити», «Почати з першого рівня» (separate row), «До станції», mode name, «Рівень N», task text, «Готово: x з 3». Real click on «Повторити» mid-task → modal «Почати завдання знову?», Escape → unchanged (progress 1, active, focus back on «Повторити»); Enter → Tab → «Почати знову» → progress 0, same level. Completed: «Наступний рівень», «Повторити», exits; «Повторити» → `ready`, same level 2, no extra history |
| AC-5 | PASS | `reminder.spec.ts` ✅ | Real click on «Почати» → region «Бережи руку» (role=region, not a dialog, 0 open dialogs), text has no digits, one button «Зрозуміло» with focus on it; rect x 264–2036 vs control column x 12–252, so no cover. Shift+Tab walks to «Назад» and Enter leaves (interrupted, no penalty). Real click on «Пауза» → reminder again inside the pause screen, controls uncovered; «Продовжити» → active, progress 1 unchanged. Screenshot `evidence/000-project-setup-a2-chrome-AC-5-16-pause-reminder.jpg` |
| AC-6 | PASS | `frame.spec.ts` (feedback + reduced motion + one entry; 5 rapid «Наступний рівень» → +1) ✅; N6 ✅ | `completeTask()` → «Чудова робота! Завдання виконано.» as text, historyCount 0→1. Five synchronous `.click()` → level 1→2 exactly; a real triple-click → level 2→3 exactly. Observation O-2 below |
| AC-7 | PASS (+ MANUAL device part) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts` ✅; N4, N9 ✅ | «Назад» (keyboard) and «До станції» mid-task → `interrupted`, «Завдання чекає на тебе…», reopen → same taskId/seed, progress 1 kept, history 0. Tab hidden while active (another tab activated) → events `hidden:paused`, `visible:paused`; pause screen + reminder on return, progress 1 kept. `history.back()` mid-task → station, `interrupted`, URL keeps `?input=sim`. The extension's own Back action reloaded the document (the page lost its JS state), so it behaves like AC-9 reload (→ `paused`); not a product defect |
| AC-8 | PASS | `reset.spec.ts` ✅; N5 ✅ | Plata lv3 / Пульт lv2 setup. Real click → dialog «Почати з першого рівня?» / «Гра «Плата» почнеться з рівня 1. Історія залишиться збереженою.», «Залишити»/«Скинути рівень», focus «Залишити». Escape, browser Back, backdrop click → each `dialog:null`, task unchanged. Real double-click on «Скинути рівень» → Плата 1, seed changed, history 3 kept, repair 3 kept, Пульт 2. Screenshot `evidence/000-project-setup-a2-chrome-AC-8-reset-dialog.jpg` |
| AC-9 | PASS (+ MANUAL phone part) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts` ✅ | Snapshot → reload: all 5 games' level/historyCount equal, repair text equal, the same taskId/seed, progress 1/3 kept (active → `paused` on reload, the safe choice). See D-2 for the failed-save path |
| AC-10 | **FAIL** | `storage-failure.spec.ts` ✅ (it checks the notice and that play continues, but not what happens after recovery); **own N10 ❌** | Notices live: write failure → «Не вдалося зберегти останній поступ. Гра триває, збереження буде повторено.» with an icon, dismissible, not re-shown; invalid record → read notice, `quarantined:1`; future DB version → version notice, `backend:memory`, app navigable. **Defect D-2:** a completion made while saving failed is never retried. After `simulateStorageFailure('none')` and a later successful write («Наступний рівень» → level 2 saved), a reload shows history 3 instead of 4 (N10: 0 instead of 1). The notice promises «збереження буде повторено», and data-model.md:137 says "next write retried", but the entry is silently lost |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` ✅ | History: «Тут з’являтимуться завершені завдання…» (no digits), focus on heading. Settings: «Ця гра доповнює, але не замінює програму вправ…», checkbox «Зменшити анімацію» unchecked = device `prefers-reduced-motion: no-preference`, «Типово відповідає налаштуванням пристрою.»; «Назад» → station on both. The "reduce" branch is verified only by e2e (I could not change the OS preference in the live Chrome) |
| AC-12 | MANUAL | `layout.spec.ts` ✅ | Same-origin iframes in Chrome at 390×844, 844×390, 768×1024, 1024×768, 1440×900, each at 100% and 200% root text: station, room, history, settings, frame ready, reminder, pause+reminder, reset dialog. No horizontal scroll, no control outside the viewport. Pause controls in view without scrolling at every size. At 390×844@200% the reset dialog scrolls (`overflow:auto`, 914/778 px) and «Скинути рівень» is reachable. My geometric "overlaps" were all clipped field content or the inert background under the modal (checked with `elementFromPoint`). Safe-area clearance (notch, home indicator) and real rotation cannot be shown in desktop Chrome (`env()` = 0): owner checklist |
| AC-13 | PASS (+ MANUAL device part) | `a11y.spec.ts` (targets ≥ 44×44 in S × 5 viewports × 200%, axe 0, focus ≥ 2 px and ≥ 3:1, keyboard walk, tap walk, reduced motion) ✅ | Live: the whole frame driven by keyboard (Tab/Shift+Tab/Enter/Escape); focus outline 2.13 px solid rgb(255,210,121) on rgb(10,16,27) = 13.37:1; no target < 44 px in any iframe size; reduced motion on → `data-reduced-motion="true"`, 0 running animations, feedback still as text. iOS text size and Safari zoom: owner checklist |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts`, `mode.test.ts` ✅; N7 ✅ | Sim: marker «ТЕСТОВИЙ РЕЖИМ», check entry, `__rehabTest` v1, DB `kosmichna-maisternia-sim`. After several sim completions, `/` in a second tab: `__rehabTest` undefined, no marker or check entry, «Станцію ще не відремонтовано». `/?input=SIM`, `?input=sim2`, `?input=`, `/#input=sim` → normal; `?foo=1&input=sim` → sim (correct). No app keys in localStorage/sessionStorage (two foreign keys from other localhost projects) |
| AC-15 | PASS | Judge a2: clean worktree, `npm ci` from the lockfile, typecheck, lint, test, build exit 0; my re-runs exit 0; commands in `CLAUDE.md` "Project commands" | n/a |
| AC-16 | PASS | `frame.spec.ts` pause screen, `layout.spec.ts` ✅; N3 ✅ | One real click on «Пауза» → `paused` + pause screen; with the reminder open, one real click on «Продовжити» → `active`; «Назад» and «Почати з першого рівня» each act in one activation from the pause screen |
| AC-17 | PASS (screen reader optional MANUAL) | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts`, `focus-target.test.ts` ✅ | Focus on the heading for station, history, settings and the frame, and on «Назад» in rooms. Dialog: focus on cancel; 3×Tab stays inside (`inDialog:true`); Escape → focus back on the opener («Повторити» / «Почати з першого рівня»); keyboard confirm of reset → focus back on «Почати з першого рівня». Reminder: focus on «Зрозуміло», Shift+Tab leaves it (no trap). After the reminder closes, focus moves to «Зробити крок» (the first field control). All buttons have visible text names |

Browser console (live tab, pattern `error|warn|failed|skipped|no active`): no errors and no warnings since the last load; only `[rehab] boot/test`
info lines. `[rehab] write failed …` warnings appear only during the deliberate storage-failure steps (also in the e2e log). Playwright
negatives: `CONSOLE ERRORS: []` in every test.

### Own negative and regression cases
| # | Case | Expected | Actual | Result |
|---|---|---|---|---|
| N1–N9 | a1 suite, re-run on cbe72cb | as in a1 | 9 passed (`qa/negative.log`) | ✅ |
| T1 ×4 | dev/prod × normal/sim: raw HTML title, title at first render | `""` raw; dictionary value before first paint | `raw <title>=""`, `titleAtDCL` and `titleAtFirstRender` = «Космічна майстерня», one `<title>` (chromium + webkit) | ✅ |
| T2 | title across 14 screens/dialogs/reload/Back/storage failure | unchanged | unchanged everywhere | ✅ |
| N10 | write failure → complete → recover → a later successful write → reload | completion kept (history 1), level 2 | level 2, **history 0** (`qa/negative-d2.log`); the same live: 4 in memory, 3 after reload | ❌ D-2 |
| L1 | loseTracking mid-task, then `input(step)` + `completeTask()`, then restoreTracking (live) | paused, nothing credited, no auto-resume | paused, progress 1, history 0, still paused after restore | ✅ |
| L2 | real triple-click on «Наступний рівень» (live) | level +1 | level +1; the later clicks of the burst land on the controls that take its place (see O-2) | ✅ (observation) |
| L3 | malformed switch values (live, iframes) | normal mode | normal mode for 4 variants | ✅ |
| L4 | storage recovery without any later write → reload (live) | completion persisted or retried | lost (history 4 → 3, task back to `paused` at progress 1) | ❌ D-2 |

## Requires manual human verification
Owner checklist (plan.md "Browser verification", D-09), on a real phone and computer. Emulation and iframe results do not count for these.
- [ ] Open `npm run dev -- --host` on the phone over LAN: the station and five rooms in portrait and landscape, no horizontal scroll (AC-2, AC-12).
- [ ] iPhone safe areas: nothing under the notch, the rounded corners or the home indicator (AC-12).
- [ ] Rotate the phone with the reset dialog open: the dialog stays open, its buttons are reachable, and the state is unchanged (AC-12).
- [ ] With `?input=sim`: start the check task, minimise the browser, return → pause screen, progress kept (AC-7).
- [ ] Android system back / iOS edge swipe on the room, history, settings and game screens works like «Назад» (AC-7).
- [ ] iOS Settings → Text Size large, and Safari page zoom 200%: everything readable and usable (AC-13).
- [ ] Reload and close/reopen the tab on the phone: levels, the active task and history are kept (AC-9).
- [ ] Optional: VoiceOver spot check of names and focus moves (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | Live: one-click pause, pause screen with the reminder, resume keeps progress; «Назад»/«До станції»/Back mid-task → interrupted, no failure text, no credit, no history; N3, N9 |
| Input loss | PASS | Live L1 and N2: `loseTracking()` → paused, inputs and `completeTask()` credit nothing, no auto-resume; tab hidden → paused (live) |
| Session limit | n/a | No session timers, by decision (constitution "Deviations"); none introduced |
| Camera / input refusal | n/a | No camera in 000 |
| Data safety (failed save) | **FAIL** | D-2: a completion made during a failed save is lost after recovery, although the notice promises a retry |

## Reviews
- clinical-safety-reviewer: pending (after the Verifier).
- code-reviewer: pending.
- ux-accessibility-reviewer: pending. For UX: O-1 and O-2 below.

## Unfinished tasks and issues
- Tasks: all ticked (73 `[x]`, 0 `[ ]`).
- D-1 (a1, AC-1): **fixed** in cbe72cb and verified (unit guard, e2e `toHaveTitle` in dev and prod, own T1/T2, live).
- **Defect D-2 (AC-10, blocking):** `src/platform/storage/repository.ts:129-137`. `apply()` catches a failed `store.write`, logs
  `write failed`, calls `onError`, and drops the op. Nothing keeps it for a retry. A `completeTask` op carries the history put
  (`putsFor`, lines 107-111). Later writes are `putGame` ops for the game record only, so the history entry of a completion made
  during the failure never reaches storage. This contradicts `data-model.md:137` ("in-memory state kept; next write retried") and the
  notice text `src/i18n/uk.ts:86` («…збереження буде повторено»). After a reload the saved level is 2, but the completion that earned it is
  missing from history. Reproduction: `specs/000-project-setup/evidence/qa/negative-d2.spec.ts`. The e2e
  `storage-failure.spec.ts:330` test never checks what happens after recovery, so the suite stays green.
- O-1 (not an AC defect; for UX): the test-only check field shows a disabled «Зробити крок» in `ready`, `interrupted`, `completed`
  and while the reminder is open (`src/games/check/CheckField.tsx`). It is not a service control and appears only in test mode.
- O-2 (not an AC defect; for UX/clinical): in a fast burst on «Наступний рівень», the later clicks land on whatever takes the button's
  place. In my live triple-click, the 2nd click hit «Почати» (the task started and the reminder showed), and the 3rd hit «Повторити» (the
  repeat dialog opened). The level rose by exactly 1, as AC-6 requires, but a tremor double-tap can start a task unintentionally.

## Recommendation
**Send back** for D-2 (AC-10). Repository writes that fail must be kept, at least the history put of a `completeTask`, and re-applied
on the next successful write or on recovery, as data-model.md:137 says. Otherwise the notice text must not promise a retry, and that
second option is a spec/owner decision. Add a test: fail → complete → recover → write → reload → history kept. Owner tasks: T-021/T-022
(repository/persistence) or a new fix task T-902. Everything else is now verified, including the live Chrome walk: AC-1 (D-1 fix)
and 13 more ACs PASS, and AC-12 needs the owner's phone check (MANUAL).

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "cbe72cb3fe51dd56b4490c48bb63abf9caa7edbf",
  "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15",
  "criteria": {
    "AC-1": "PASS",
    "AC-2": "PASS",
    "AC-3": "PASS",
    "AC-4": "PASS",
    "AC-5": "PASS",
    "AC-6": "PASS",
    "AC-7": "PASS",
    "AC-8": "PASS",
    "AC-9": "PASS",
    "AC-10": "FAIL",
    "AC-11": "PASS",
    "AC-12": "MANUAL",
    "AC-13": "PASS",
    "AC-14": "PASS",
    "AC-15": "PASS",
    "AC-16": "PASS",
    "AC-17": "PASS"
  },
  "fingerprint": "AC-10 completion made during a failed save is never retried; history entry lost after storage recovers",
  "summary": "15/17 PASS (live Chrome + Judge + 871 e2e + 286 unit), AC-12 MANUAL (safe-area/rotation on device), AC-10 FAIL: failed completeTask write dropped in repository.ts apply(), notice promises retry (D-2)"
}
```
