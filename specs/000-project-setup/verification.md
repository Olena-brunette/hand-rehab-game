---
feature: 000-project-setup
verified_at: 2026-12-27 21:45
candidate_sha: 4fd590daccd9340b223d982faa0828e07e1b1303
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: REJECT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context, rework attempt 3. Revision check: `git rev-parse HEAD` = `4fd590daccd9340b223d982faa0828e07e1b1303`
(the candidate). The only working-tree change is `specs/features.json` (run mirror). `sha256sum specs/000-project-setup/spec.md` =
`0e9ef93c…7c15`, which matches the brief. Tasks: 76 `[x]`, 0 `[ ]` (T-901…T-904 included).
Code changed since attempt 2 (`git diff cbe72cb 4fd590d -- src`): `repository.ts` (T-902 retry, T-904 `replayKept`), `AppProvider.tsx`
(replay on hide), `Button.tsx` (T-903 stale-press filter), plus new tests.

**Browser: Claude in Chrome, available.** I used my own tabs on `http://localhost:5173/?input=sim` with real clicks and keys, browser Back,
`javascript_tool` → `window.__rehabTest`, and `find`/console reads. The served modules contain the attempt-3 code. Per the owner's
instruction nothing was downloaded: there is no GIF export. Evidence consists of state readouts (`evidence/qa/live-chrome-a3.md`) and two in-tool
screenshots copied into `evidence/`. Both tabs are closed and the sim DB was reset.

## Checks
Logs: `specs/000-project-setup/evidence/qa/`. Because of the owner's running 5173 server, I ran everything in a clean `git archive 4fd590d`
export with `npm ci` in the scratchpad. The tree is the same and nothing else was changed.

| Command | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 (`qa/typecheck.log`) |
| `npm run lint` | ✅ exit 0, "All matched files use Prettier code style!" (`qa/lint.log`). The first run failed only on my own negative specs copied into the export root; they were moved out and lint re-run |
| `npm run test` | ✅ 18 files, 298 tests passed (`qa/unit.log`), incl. 12 new repository retry tests |
| `npm run build` | ✅ exit 0 (`qa/build.log`) |
| `npx playwright test` (clean export) | ✅ 880 passed, 23 skipped (project-specific by design), 0 failed, 11.1 min, exit 0 (`qa/e2e.log`) |
| Judge `evidence/judge-4fd590d-a3.json` | ✅ clean worktree at 4fd590d: setup, typecheck, lint, test, build, e2e all exit 0, result PASS |
| Verifier a1 negatives N1–N9 (`negative.config.ts`) | ✅ 9 passed, console clean (`qa/negative.log`) |
| Verifier a2 negatives T1/T2 title (`negative-a2.config.ts`) | ✅ 10 passed (`qa/negative-a2.log`) |
| Verifier a2 repro N10 / D-2 (`negative-d2.config.ts`) | ✅ **now passes**: "after reload history=1 level=2" (`qa/negative-d2.log`) |
| Verifier a3 negatives R1–R7 (`negative-a3.config.ts`, chromium + webkit-touch) | ❌ 14 passed, 8 failed: R1 ×2 is the real defect; R4c/R4d ×4 are a wrong expectation of mine (see O-3); R7 ×2 is my setup error, not a product result (`qa/negative-a3.log`) |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome (Claude in Chrome) |
|---|---|---|---|
| AC-1 | PASS | `no-hardcoded-text.test.ts`, `station.spec.ts`, `prod-build.spec.ts` `toHaveTitle` ✅; a2 T1/T2 re-run ✅ | `document.title` «Космічна майстерня», one `<title>`; normal-mode iframe same title; all text seen is Ukrainian |
| AC-2 | PASS | `station.spec.ts` ✅; N1 ✅; R4e (triple-click «Почати ремонт» → room plata) ✅ | Fresh station: «Станцію ще не відремонтовано», «Почати ремонт», 5 rooms «Рівень 1 / Ремонтується», «Історія», «Налаштування»; real click → room Плата; after leaving mid-task the CTA reads «Продовжити ремонт» and resumes the task |
| AC-3 | PASS | `room.spec.ts` ✅ | Room: heading «Плата», «Цей відсік ще ремонтують…», only «Назад»/«До станції», focus «Назад»; «До станції» → station |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts` ✅ | Active frame shows «Назад», «Пауза», «Повторити», «Почати з першого рівня», «До станції», level and «Готово: x з 3»; completed shows «Наступний рівень», «Повторити». Repeat dialog flows are e2e only this attempt |
| AC-5 | PASS | `reminder.spec.ts` ✅ | A real click on «Почати» shows the reminder with focus on «Зрозуміло», and Enter closes it. «Пауза» shows the reminder inside the pause screen (screenshot `evidence/000-project-setup-a3-chrome-AC-16-double-click-pause.jpg`, controls uncovered). «Продовжити» → active with the same progress |
| AC-6 | PASS | `frame.spec.ts` incl. new T-903 triple-press test ✅; N6 ✅ | «Чудова робота! Завдання виконано.» as text; real triple-click on «Наступний рівень» → level 1→2, lc `ready`, no reminder, no dialog, hist 1 (attempt-2 O-2 fixed) |
| AC-7 | PASS (+ MANUAL device part) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts` ✅; N4, N9 ✅ | Real click on «Зробити крок», then «До станції» → `interrupted`, hist 0; reopen gives the same taskId/seed, progress 1/3, «Завдання чекає на тебе…». Browser Back from History → station, `?input=sim` kept |
| AC-8 | PASS | `reset.spec.ts` ✅; N5 ✅ | Dialog «Почати з першого рівня?» / «Гра «Плата» почнеться з рівня 1. Історія залишиться збереженою.», focus «Залишити»; Escape → no change, focus back on the opener; keyboard Enter→Tab→Enter → level 1, history 1 kept, repair kept. A double-click on the opener opens the dialog and the 2nd press on the backdrop cancels it (spec-conform, O-3) |
| AC-9 | PASS (+ MANUAL phone part) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts` ✅; R2 ✅ | Reload after leaving mid-task restores the same taskId, seed and progress 1/3, station CTA and level. The failed-save path is under AC-10 |
| AC-10 | **FAIL** | `storage-failure.spec.ts` incl. 2 new tests ✅; `repository.test.ts` 12 new ✅; N10 ✅; R2 (no stale overwrite, history exactly 1) ✅; R3 (notice once, not again after dismiss) ✅; **R1 ❌ chromium + webkit** | Notice live: «Не вдалося зберегти останній поступ. Гра триває, збереження буде повторено.» with icon and «Закрити повідомлення» (screenshot `evidence/000-project-setup-a3-chrome-AC-10-write-failed-notice.jpg`). The next-write retry now works (D-2 main path fixed). **Defect D-3:** fail → complete → storage recovers → real reload (no later write) → **history 0**, task back to `paused` at level 1. Reproduced 2× live (`navigate` and `location.reload()`) and in R1. Control: emulated hide + waiting for `whenIdle` before reload → kept. See "Issues" |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` ✅ | History: focus on heading, «Тут з’являтимуться завершені завдання. Почни ремонт, коли захочеш.»; Settings: «Ця гра доповнює, але не замінює програму вправ…», checkbox unchecked = device default (override null); click → `data-reduced-motion="true"`; Space → off; «Назад» → station |
| AC-12 | MANUAL | `layout.spec.ts` (5 viewports × 100/200%) ✅ | Not re-measured live this attempt (no layout code changed since a2); normal-mode iframe 390×844 has no horizontal scroll. Safe areas and real rotation: owner checklist |
| AC-13 | PASS (+ MANUAL device part) | `a11y.spec.ts` (≥44×44, axe 0, focus visibility, keyboard and tap walks) ✅ incl. webkit-touch | Keyboard live: Enter on «Зрозуміло», Escape/Enter/Tab in the reset dialog, Space on the checkbox, Enter on «Пауза» (R5) all work after T-903. iOS text size / Safari zoom: owner checklist |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts`, `mode.test.ts` ✅; N7 ✅ | Sim: marker, check entry, `__rehabTest` v1; `/` in an iframe: `__rehabTest` undefined, no marker |
| AC-15 | PASS | Judge a3: clean worktree, `npm ci`, typecheck, lint, test, build, e2e all exit 0; my re-runs exit 0 | n/a |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts` ✅; N3 ✅; R4b ✅ | One click on «Пауза» → paused; a real double-click → paused, not resumed; one click on «Продовжити» with the reminder open → active; «Почати з першого рівня» from pause → dialog in one click |
| AC-17 | PASS (screen reader optional MANUAL) | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts` ✅ | Heading focus on station/history/settings/frame, «Назад» in rooms; dialog focus on cancel, Escape → back to the opener; confirm from active → back to the opener; confirm from the pause screen → heading (the opener is unmounted, contract fallback, O-4); reminder → «Зрозуміло» |

Browser console (both tabs, pattern `error|warn`): no errors and no warnings, only `[rehab]` info lines. In e2e, `[rehab] write failed` and
`[rehab] retry failed` warnings appear only in the deliberate storage-failure tests.

### Own negative and regression cases
| # | Case | Expected | Actual | Result |
|---|---|---|---|---|
| N1–N9, T1/T2 | a1/a2 suites re-run | as before | 19 passed | ✅ |
| N10 | a2 D-2 repro: fail → complete → recover → later write → reload | history 1, level 2 | history 1, level 2 | ✅ (D-2 next-write path fixed) |
| R1 / L4 | fail → complete → recover → **real reload at once** | history 1 (T-904 intent) | **history 0**, lifecycle paused (chromium, webkit-touch, live Chrome ×2) | ❌ D-3 |
| R2 | two failed writes of plata (completion, then next level), recover, start + step | ≤2 kept, DB = newest plata record (lv2, done 1), history 1; reload keeps it | kept 2 → 0, DB lv2 done 1, history 1; reload lv2, hist 1, progress 1 | ✅ |
| R3 | many failed writes, dismiss, more failures | notice once, not re-shown | visible once, then `[]`, dismissed `["write-failed"]` | ✅ |
| R4a | triple-click «Почати» | starts once, reminder stays | active, reminder open, no dialog | ✅ |
| R4b | double-click «Пауза» | paused, not resumed | paused | ✅ |
| R4c/R4d | double-click «Повторити» / «Почати з першого рівня» | (my assumption) dialog stays open | dialog opens and the 2nd press on the backdrop cancels it; no reset, no progress lost | ✅ for the spec (AC-8 tap-outside cancels); my expectation was wrong. O-3 |
| R4e | triple-click «Почати ремонт» | room plata, not left | room plata | ✅ |
| R5 | single clicks, Space, Enter, small drag within a button | all activate | all activate | ✅ |
| R6 | deliberate click on «Почати» 800 ms after «Наступний рівень» | starts | active, level 2 | ✅ |
| R7 | replay with a quarantined key | quarantine intact | inconclusive: my setup produced no quarantine (`quarantined:0`, no read notice). Covered instead by unit "a replay never touches a suspended key" and e2e invalid-record tests ✅ | n/a |

## Requires manual human verification
Owner checklist (plan.md "Browser verification", D-09), on a real phone and computer:
- [ ] Open `npm run dev -- --host` on the phone over LAN: the station and five rooms in portrait and landscape, no horizontal scroll (AC-2, AC-12).
- [ ] iPhone safe areas: nothing under the notch, the rounded corners or the home indicator (AC-12).
- [ ] Rotate the phone with the reset dialog open: the dialog stays open, its buttons are reachable, and the state is unchanged (AC-12).
- [ ] With `?input=sim`: start the check task, minimise the browser, return → pause screen, progress kept (AC-7).
- [ ] Android system back / iOS edge swipe on the room, history, settings and game screens works like «Назад» (AC-7).
- [ ] iOS Settings → Text Size large, and Safari page zoom 200%: everything readable and usable (AC-13).
- [ ] Reload and close/reopen the tab on the phone: levels, the active task and history are kept (AC-9).
- [ ] Taps on the phone after T-903: single taps on every frame button work first time; a fast double tap on «Наступний рівень» raises the level once (AC-6, AC-13).
- [ ] Optional: VoiceOver/TalkBack activation of the frame buttons still works after T-903 (assistive-tech clicks were not testable here) (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | Live: one-click pause; a double-click pauses and does not resume; «До станції» mid-task → interrupted, no failure text, no credit; e2e N3/N9 |
| Input loss | PASS | e2e N2 and `visibility.test.ts`; `loseTracking()` → paused, nothing credited (a1/a2 live, code unchanged in a3) |
| Session limit | n/a | No session timers, by decision (constitution "Deviations") |
| Camera / input refusal | n/a | No camera in 000 |
| Data safety (failed save) | **FAIL** | D-3: a completion kept for retry is lost on a real reload or close when no later write came, although the notice promises a retry. The next-write path (D-2) is fixed |

## Reviews
- clinical-safety-reviewer: pending.
- code-reviewer: pending. Look at D-3 and O-5.
- ux-accessibility-reviewer: pending. Look at O-3 and O-4.

## Unfinished tasks and issues
- Tasks: all ticked (76 `[x]`). However, the intent of T-904 is not met in practice. Its check passes only because the e2e test waits for `whenIdle` after an
  emulated hide before reloading (`e2e/storage-failure.spec.ts:405`, test "saved when the page is hidden after storage recovers"), which a
  real reload does not do.
- D-1 (a1, AC-1) and D-2 next-write path (a2, AC-10): **fixed** and re-verified.
- **Defect D-3 (AC-10, blocking):** `src/app/AppProvider.tsx:175-178` calls `repository.replayKept()` in the hide `flush`, and
  `src/platform/storage/repository.ts:290-291` only chains `replay` onto the async write queue (`tail = tail.then(replay)`). The IndexedDB
  transaction therefore starts after the `pagehide`/`visibilitychange` handler has returned. On a real reload or tab close the document is
  torn down before it commits. Measured: `pendingWrites` is still 2 right after the hide event and 0 only after `whenIdle`; a reload in
  between loses the completion (history 1 → 0, the record falls back to the earlier `paused` task). Reproduction:
  `specs/000-project-setup/evidence/qa/negative-a3.spec.ts` R1 (chromium and webkit-touch) and live steps in `evidence/qa/live-chrome-a3.md`.
  The notice `src/i18n/uk.ts:86` («…збереження буде повторено») and data-model.md "write-failed" still promise a retry. Options: start
  the replay transaction synchronously inside the hide handler (no awaits before `db.transaction(...)`), and/or replay kept puts at boot
  (they would need to be persisted somewhere that survives). Or the owner decides that this narrow case (storage recovers on its own and the
  page is reloaded before any other save) is acceptable and the notice wording changes. That is a spec/owner decision.
- O-3 (UX, not an AC defect): a fast double tap on «Повторити» or «Почати з першого рівня» opens the confirm dialog and the 2nd tap lands on
  the backdrop, which cancels it, so the dialog flashes and closes. This is safe (nothing is reset) and it follows AC-8 ("a tap outside
  cancels"), but a player with tremor may not manage to open it. T-903 covers `Button` only, not the backdrop.
- O-4 (UX, not an AC defect): after a reset confirmed from the **pause screen**, focus goes to the frame heading, not to «Почати з першого рівня».
  The pause-screen opener is unmounted, so this is the contract fallback (opener → field control → heading). From an active task, focus does
  return to the opener.
- O-5 (code/a11y, unverified risk): `Button.tsx` drops any click with `detail > 0` that has no preceding `pointerdown` on that button. Clicks
  synthesised by assistive technology (TalkBack/VoiceOver) or by browsers that report `detail ≥ 1` without pointer events would be ignored.
  I could not test this here, so it is on the owner checklist.
- O-6: after a double-click on «Пауза», the 2nd press hits empty space and focus leaves «Зрозуміло» (browser default blur). Minor.

## Recommendation
**Send back** for D-3 (AC-10), tasks T-904 (and T-902 for the shared queue). The replay of kept puts must commit on a real page hide or
unload, not only when the page stays alive. Add an e2e test that reloads **without** waiting for `whenIdle` after storage recovers. If a real
fix is impossible, it is an owner decision to change the notice text or accept the gap. This was the last allowed attempt (3), so per the
bounded-rework rule the run should go to the owner as BLOCKED with this reason. Everything else is verified on 4fd590d: 15 ACs PASS,
AC-12 MANUAL, and the T-903 fix works live (O-2 gone) without breaking taps, keyboard activation or the confirm dialogs.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "4fd590daccd9340b223d982faa0828e07e1b1303",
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
  "fingerprint": "AC-10 kept failed write replayed on hide is async and does not commit before a real reload; completion lost",
  "summary": "15/17 PASS (live Chrome + Judge a3 + 880 e2e + 298 unit), AC-12 MANUAL, AC-10 FAIL: D-2 next-write retry fixed, but replay on hide (T-904) is lost on a real reload (D-3, repro R1 chromium+webkit and live x2)"
}
```
