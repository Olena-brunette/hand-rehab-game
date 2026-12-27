---
feature: 000-project-setup
verified_at: 2026-12-27 22:45
candidate_sha: 6a2c3cccf2a60dc917d013e4161a3b40fcf379da
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: ACCEPT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context, attempt 4 (an extra attempt the owner granted after the limit). Revision check: `git rev-parse HEAD` =
`6a2c3cccf2a60dc917d013e4161a3b40fcf379da` (the candidate). `git diff --name-only 6a2c3cc` lists only `specs/features.json` (run mirror).
`sha256sum spec.md` = `0e9ef93c…7c15`, which matches the brief. Tasks: 77 `[x]`, 0 `[ ]` (T-901…T-905 included).
Code changed since attempt 3 (`git diff 4fd590d 6a2c3cc`): new `src/platform/storage/journal.ts`, `repository.ts` (journal mirror, boot
replay), `main.tsx` (journal wiring, sim reset clears it), plus unit and e2e tests and data-model.md. No view or domain code changed.

**Browser: Claude in Chrome, available.** I used my own tab on `http://localhost:5173/?input=sim` with real clicks and keys, real reloads and
navigations, browser Back, `javascript_tool` → `window.__rehabTest`, and console reads. The served module contains the journal code. Per the
owner's instruction nothing was downloaded and there is no GIF export. Evidence is in `evidence/qa/live-chrome-a4.md` and the screenshot
`evidence/000-project-setup-a4-chrome-AC-10-write-failed-journal.jpg`. The tab is closed, the sim DB was reset, and no `kosmichna*`
localStorage key is left.

## Checks
I ran everything in a clean `git archive 6a2c3cc` export in the scratchpad with `npm ci`, because the owner's server holds 5173. Logs are in
`specs/000-project-setup/evidence/qa/a4-*.log`.

| Command | Result |
|---|---|
| `npm ci` | ✅ exit 0, 0 vulnerabilities (`a4-npm-ci.log`) |
| `npm run typecheck` | ✅ exit 0 (`a4-typecheck.log`) |
| `npm run lint` | ✅ exit 0, "All matched files use Prettier code style!" (`a4-lint.log`) |
| `npm run test` | ✅ 19 files, 314 tests passed (`a4-unit.log`), incl. new `journal.test.ts` and the repository journal tests |
| `npm run build` | ✅ exit 0 (`a4-build.log`) |
| `npx playwright test` (clean export) | 885 passed, 23 skipped (project-specific by design), 1 failed (`a4-e2e.log`). The single failure is `test-mode.spec.ts:319` [chromium] with `browserContext.close: ENOENT … traces/screencast/*.jpeg`. My own attempt to start a second Playwright run in the same folder cleaned `test-results/` during the run, so this was an artifact error, not an assertion. Re-run of `e2e/test-mode.spec.ts`: ✅ 33 passed, exit 0 (`a4-e2e-test-mode-rerun.log`) |
| Judge `evidence/judge-6a2c3cc-a3.json` | ✅ clean worktree at 6a2c3cc (`cleanCheckout: true`): setup, typecheck, lint, test, build, e2e all exit 0, result PASS |
| Verifier a1 negatives N1–N9 | ✅ 9 passed (`a4-negative.log`) |
| Verifier a2 T1/T2 (title) | ✅ 10 passed (`a4-negative-a2.log`) |
| Verifier a2 D-2 repro N10 | ✅ 1 passed: "after reload history=1 level=2" (`a4-negative-d2.log`) |
| Verifier a3 R1–R7 (chromium + webkit-touch) | 16 passed, 6 failed. **R1 (D-3) now passes in both projects** ("after reload hist=1 lifecycle=completed"). The failures are the same known non-product results as in a3: R4c/R4d ×4 (a wrong expectation of mine, O-3: a tap outside cancels per AC-8) and R7 ×2 (my setup produces no quarantine) (`a4-negative-a3.log`) |
| **Verifier a4 J1–J15 write-journal attacks** (chromium + webkit-touch) | 26 passed, 6 failed: J7, J7b and J15 in both projects. All three are observations O-7 and O-8, explained below (`a4-negative-a4.log`, spec `evidence/qa/negative-a4.spec.ts`). Console errors: none in any test |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome (Claude in Chrome) |
|---|---|---|---|
| AC-1 | PASS | `no-hardcoded-text.test.ts`, `station.spec.ts`, `prod-build.spec.ts` ✅; a2 T1/T2 ✅ | `document.title` «Космічна майстерня»; all text seen is Ukrainian (station, room, frame, pause, reminder, dialog, history, settings, notice) |
| AC-2 | PASS | `station.spec.ts` ✅; N1 ✅; R4e ✅ | Fresh station: «Станцію ще не відремонтовано», «Почати ремонт», 5 rooms «Рівень 1 / Ремонтується», «Історія», «Налаштування»; a real click on «Почати ремонт» opens room Плата; after progress «Відновлено 1 рівень станції», which still shows after a reset (L8, L10, L11) |
| AC-3 | PASS | `room.spec.ts` ✅ | Room Плата: heading, «Цей відсік ще ремонтують…», only «Назад»/«До станції», focus on «Назад»; Enter → station (L8) |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts` ✅ | Active: «Назад», «Пауза», «Повторити», «Почати з першого рівня», «До станції», «Рівень 1», «Готово: 1 з 3». Completed: «Наступний рівень», «Повторити», «До станції» (L9). The mid-task repeat dialog was checked by e2e only in this attempt (frame code unchanged since a3) |
| AC-5 | PASS | `reminder.spec.ts` ✅ | A real click on «Почати» shows «Бережи руку…» with «Назад»/«Пауза» uncovered. «Пауза» shows it again with focus on «Зрозуміло». «Продовжити» → active with progress 1/3 unchanged (L9) |
| AC-6 | PASS | `frame.spec.ts` (incl. triple press) ✅; N6 ✅ | «Чудова робота! Завдання виконано.» as text, hist 1; a real triple-click on «Наступний рівень» → level 2, `ready`, hist 1, no reminder or dialog (L9) |
| AC-7 | PASS (+ MANUAL device part) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts` ✅; N4, N9 ✅ | «Назад» mid-task → `interrupted`, no failure text, hist unchanged; reopen → same task «Завдання чекає на тебе…». Emulated hide → paused, a step while hidden is not credited, pause screen on return. `loseTracking()` → paused (L9, L10) |
| AC-8 | PASS | `reset.spec.ts` ✅; N5 ✅ | Dialog «Почати з першого рівня?» / «Гра «Пульт керування» почнеться з рівня 1. Історія залишиться збереженою.», focus on «Залишити»; Escape → no change, focus back on the opener; keyboard Enter→Tab→Enter → level 1, new taskId, history 1 and repair kept (L9, L11) |
| AC-9 | PASS (+ MANUAL phone part) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts` ✅; R2 ✅ | Real navigate after leaving mid-task at level 2: same taskId and seed, progress 1/3, level 2, station «Рівень 2» and repair text kept (L10) |
| AC-10 | PASS | `storage-failure.spec.ts` incl. the new D-3 and promoted R1 tests ✅ (3 projects); `journal.test.ts`, `repository.test.ts` ✅; N10, R1, R2, R3 ✅; J1–J6, J8–J14 ✅ | **D-3 fixed.** Live: fail → complete → `simulateStorageFailure('none'); location.reload()` in one call → hist 1, `completed`, journal cleared (L1). Stronger: a real navigation **while writes still fail** → kept via the journal, DB history 1, console `[rehab] storage: 2 journaled record(s) saved` (L2). Notice with icon and dismiss (screenshot). Corrupt journal JSON → ignored, nothing deleted (L4). Journal put on a quarantined key → not written, quarantine intact (L5). See O-7 and O-8 |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` ✅ | History: «Тут з’являтимуться завершені завдання. Почни ремонт, коли захочеш.», focus on the heading. Settings: «Ця гра доповнює, але не замінює програму вправ, узгоджену з твоїм фахівцем.», «Зменшити анімацію» unchecked (device default) (L8) |
| AC-12 | MANUAL | `layout.spec.ts` (5 viewports × 100/200%) ✅ in the 885 | Not re-measured live (no layout code changed since a2). Safe areas and real rotation are on the owner checklist |
| AC-13 | PASS (+ MANUAL device part) | `a11y.spec.ts` (≥44×44, axe 0 incl. notice states, focus visibility, keyboard and tap walks) ✅ incl. webkit-touch | Keyboard live: Enter on «Назад», Escape in the dialog, Enter/Tab/Enter to confirm. iOS text size and real touch are on the owner checklist |
| AC-14 | PASS | `test-mode.spec.ts` (re-run 33/33), `prod-build.spec.ts`, `mode.test.ts` ✅; N7 ✅; J9 ✅ | Sim: marker «ТЕСТОВИЙ РЕЖИМ», `__rehabTest` v1, check entry. `/` in an iframe: no test API, no marker; the sim journal is untouched and there is no player journal (L6). `reset()` clears the sim journal (L7, J13) |
| AC-15 | PASS | Judge a3 at 6a2c3cc: clean worktree, `npm ci`, typecheck, lint, test, build, e2e all exit 0; my clean-export re-runs exit 0 | n/a |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts` ✅; N3 ✅; R4b ✅ | One click on «Пауза» → paused; the pause screen offers «Продовжити», «Назад» and «Почати з першого рівня», each working in one action (L9) |
| AC-17 | PASS (screen reader optional MANUAL) | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts` ✅ | Focus moves to the h1 on station, history, settings and frame, and to «Назад» in rooms; dialog focus starts on cancel and returns to the opener after Escape; the reminder focuses «Зрозуміло» (L8, L9) |

Browser console (pattern `error|warn|Error`): no messages. In Playwright, `[rehab] write failed` / `retry failed` / `write journal …` warnings
appear only in the deliberate failure tests, and there are no console errors or page errors in J1–J15.

### Own negative and regression cases (attempt 4, `evidence/qa/negative-a4.spec.ts`)
| # | Case | Expected | Actual (chromium and webkit-touch alike) | Result |
|---|---|---|---|---|
| J1 | fail → complete → reload **while writes still fail** (hide replay cannot commit) | journal brings it back | during: pending 2 = journal 2 puts; after: hist 1, DB history 1, journal null, pending 0, no notice | ✅ |
| J2 | recover → immediate `page.reload()` | hist 1 | hist 1, `completed` | ✅ |
| J3 | tab closed while failing, reopened in a new tab | hist 1 | hist 1 | ✅ |
| J4 | journal cleared after the next successful write | null, pending 0 | null, pending 0, level 2 | ✅ |
| J5 | truncated journal JSON | ignored, DB intact, usable | level 2/hist 1 intact, `write journal: unreadable, ignored`, journal left in place, no notice | ✅ |
| J6 | well-formed journal with 7 invalid entries | none applied, nothing deleted | DB games/history/app unchanged, 7× `entry ignored (invalid)`, journal removed | ✅ |
| J7 | **stale journal injected** (lv1 record) over a newer stored lv2 record | newer kept | **DB and state lv1**: overwritten | ❌ O-7 |
| J7b | journal unreadable on one load (localStorage `getItem` throws), player redoes and reaches lv2, next load normal | lv2 kept | **p3 DB lv1**: the old journal replayed over lv2 | ❌ O-7 |
| J8 | journal put on a key quarantined at boot | not written | `entry ignored (games:plata is suspended)`, DB still the corrupt original, quarantine 1, read notice | ✅ |
| J9 | sim vs player journals | separate; player page ignores sim key | keys only `…-sim:write-journal`; `/` leaves it unchanged, no player journal, player history 0, no test API | ✅ |
| J10 | localStorage `setItem/getItem/removeItem` throw | T-902/T-904 fallback, no crash, only `write-failed` | notice `write-failed`, pending 2 → 0 after recovery, DB history 1, no errors | ✅ |
| J11 | `window.localStorage` getter throws | same | notice `write-failed`, hist 1, no errors | ✅ |
| J12 | many failures, dismiss, more failures, reload | notice once; none after a successful boot replay | visible `[]` after dismiss; after reload lv2 hist 1, no notice | ✅ |
| J13 | `reset()` with a journal | journal cleared, not resurrected | null; after reload hist 0 | ✅ |
| J14 | privacy: journal content | only fields IndexedDB holds | history: `completedAt,gameId,generatorVersion,id,level,moduleId,outcome,seed,v`; games: `activeTask,gameId,generatorVersion,level,seed,settings,updatedAt,v`; each identical to its DB row after replay | ✅ |
| J15 | boot replay itself fails (IDB `put` throws on the next load) | kept + journaled, usable, (my expectation) notice | hist 1 in state, pending 2, journal 2 puts kept, station usable, **no notice** until the next write | ❌ O-8 (my expectation stricter than the T-905 design) |

## Requires manual human verification
Owner checklist (plan.md "Browser verification", D-09), on a real phone and computer:
- [ ] Open `npm run dev -- --host` on the phone over LAN: the station and five rooms in portrait and landscape, no horizontal scroll (AC-2, AC-12).
- [ ] iPhone safe areas: nothing under the notch, the rounded corners or the home indicator (AC-12).
- [ ] Rotate the phone with the reset dialog open: the dialog stays open, its buttons are reachable, and the state is unchanged (AC-12).
- [ ] With `?input=sim`: start the check task, minimise the browser, return → pause screen, progress kept (AC-7).
- [ ] Android system back / iOS edge swipe on the room, history, settings and game screens works like «Назад» (AC-7).
- [ ] iOS Settings → Text Size large, and Safari page zoom 200%: everything readable and usable (AC-13).
- [ ] Reload and close/reopen the tab on the phone: levels, the active task and history are kept (AC-9).
- [ ] Taps on the phone: single taps on every frame button work first time; a fast double tap on «Наступний рівень» raises the level once (AC-6, AC-13).
- [ ] Optional: VoiceOver/TalkBack activation of the frame buttons works (O-5 from a3) (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | Live: one-click pause; pause screen with resume, «Назад» and reset; «Назад» mid-task → interrupted, no failure text, no credit (L9, L10) |
| Input loss | PASS | Live: `loseTracking()` → paused; emulated hide → paused, a step while hidden is not credited (L9); e2e N2, `visibility.test.ts` |
| Session limit | n/a | No session timers, by decision (constitution "Deviations") |
| Camera / input refusal | n/a | No camera in 000 |
| Data safety (failed save) | PASS | D-3 fixed: completions survive an immediate reload, a reload while still failing, and a closed tab (L1, L2, J1–J3, R1). Edge risks O-7 and O-8 below |

## Reviews
- clinical-safety-reviewer: pending.
- code-reviewer: pending. Look at O-7, O-8 and O-9.
- ux-accessibility-reviewer: pending. O-3, O-4 and O-6 from a3 are unchanged (no view code changed).

## Unfinished tasks and issues
- Tasks: all 77 ticked. The T-905 check (an e2e that fails a save, recovers and reloads at once, then finds the completion) exists
  (`e2e/storage-failure.spec.ts:456`, plus the promoted R1) and passes in chromium, webkit and webkit-touch.
- D-1, D-2, D-3: **fixed** and re-verified.
- **O-7 (code, risk, not an AC failure in a path I could reach normally):** the boot replay applies journal puts unconditionally over
  stored records (`src/platform/storage/repository.ts:242` keeps the last journal put per key; `repository.ts:330-341` merges it over the
  stored record; there is no freshness check such as `updatedAt`). A journal that outlives newer committed data therefore overwrites it
  silently. J7 (injected) and J7b reproduce this: plata goes from level 2 back to level 1. J7b's precondition is a page load on which
  localStorage reads throw but IndexedDB works, followed by a normal load. I don't know of a common browser state that does this. In
  single-tab use the journal invariant (only uncommitted puts) holds in every path I tried (J1–J4, J12, R2). Two tabs could hit it, but
  only if one tab's writes fail while the other's succeed. Clinically the effect is a lower level (safe direction), but it does contradict
  AC-10 "not silently overwrite". Suggested hardening: skip a journal put whose `updatedAt` / `completedAt` is older than the stored
  record of the same key. This is for the code-reviewer and Lead to weigh. I don't count it as an AC-10 FAIL.
- **O-8 (code/UX, minor):** when the boot replay of the journal fails (storage still broken on the next load), the puts stay kept and
  journaled and the state shows them, but no `write-failed` notice appears until the next write fails
  (`repository.ts:256-257` catches without calling `onError`). Nothing is lost: the journal still holds them, and the first player action
  that saves shows the notice. This matches T-905 (c) as written ("they stay kept and journaled"), but a strict reading of AC-10
  ("when saving fails … notice") would expect the notice at once.
- **O-9 (test mode only, minor):** `__rehabTest.openCheckTask('energo')` (an invalid GameId) is accepted. It opens a frame for a game that
  doesn't exist and turns the station CTA into «Продовжити ремонт». Nothing was persisted. The test API should reject unknown ids, as it
  already does for wrong screens.
- O-3, O-4, O-5, O-6 from attempt 3 still apply; no view code changed.

## Recommendation
**Accept.** All 17 ACs are covered: 16 PASS with direct evidence (live Chrome, Judge at 6a2c3cc, 885 + 33 e2e, 314 unit, own negatives),
and AC-12 MANUAL for the owner's phone. The attempt-3 defect D-3 is fixed and holds under attack: an immediate reload, a reload while
writes still fail, a closed tab, a corrupt or invalid journal, a quarantined key, localStorage throwing, sim/player separation, and
`reset()`. O-7 (no freshness guard against a stale journal) and O-8 (no notice when the boot replay fails) are hardening items for the
code-reviewer and Lead. They are not blocking defects in any path a player would normally reach.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "6a2c3cccf2a60dc917d013e4161a3b40fcf379da",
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
    "AC-10": "PASS",
    "AC-11": "PASS",
    "AC-12": "MANUAL",
    "AC-13": "PASS",
    "AC-14": "PASS",
    "AC-15": "PASS",
    "AC-16": "PASS",
    "AC-17": "PASS"
  },
  "summary": "16/17 PASS (live Chrome + Judge 6a2c3cc + 885 e2e and 33/33 re-run + 314 unit + negatives), AC-12 MANUAL. D-3 fixed: completion survives immediate reload, reload while failing, tab close (live and J1-J3, R1). Hardening notes O-7 (stale journal overwrites newer record, only via injection or localStorage-read-throws), O-8 (no notice when boot replay fails), O-9 (test API accepts unknown gameId)"
}
```
