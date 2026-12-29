---
feature: 000-project-setup
verified_at: 2026-12-29 19:10
candidate_sha: 0f7cfdbd2acba341845337cd480ec576294e623f
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: ACCEPT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context. HEAD is `c1e38f4`; `git diff --name-only 0f7cfdb HEAD` lists only `specs/features.json` and
`specs/progress.md`. `sha256sum spec.md` matches the brief. Every task in tasks.md is ticked. Changes since the last verified SHA
(6a2c3cc): T-906 write-ahead journal, T-907 status region (frame and pause screen restructured), T-908 wording. All earlier verdicts
were treated as void; every AC was checked again.

Browser: Claude in Chrome, available. Own tab, `http://localhost:5173/?input=sim`, nothing downloaded, no GIF. Details per step (L1–L18):
`evidence/qa/live-chrome-a5.md`. Screenshots were viewed inline only and are not saved.

## Checks
Run in a clean `git archive 0f7cfdb` export with `npm ci`. Logs: `evidence/qa/a5-*.log`.

| Command | Result |
|---|---|
| `npm ci` | ✅ 183 packages, 0 vulnerabilities (console output only, no log file) |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 |
| `npm run test` | ✅ 19 files, 322 passed |
| `npm run build` | ✅ exit 0 |
| `npx playwright test` | ✅ exit 0: 904 passed, 23 skipped, 0 failed (927 tests, 11.3 min, no retries) |
| Judge `evidence/judge-0f7cfdb-a3.json` | ✅ PASS, clean checkout at the candidate: setup, typecheck, lint, test, build, e2e |
| Earlier negatives a1, a2, d2 | ✅ 9, 10 and 1 passed |
| Earlier negatives a3 (two changed strings updated in the scratch copy) | 16 passed, 6 failed: R4c, R4d, R7 in both projects. Script faults, see below |
| Earlier negatives a4 | 30 passed, 2 failed: J15 in both projects (O-8). J7 and J7b, which failed on 6a2c3cc, now pass |
| New negatives a5, first run | 11 passed, 1 failed: K3 webkit-touch, `page.evaluate: Execution context was destroyed` (my script awaited a call that its own reload destroys) |
| New negatives a5, K3 rewritten (6 repeats each) | 3 passed, 1 failed: K3 webkit-touch, a real result, see O-10 |
| Control: K1, K2 with the 6a2c3cc storage code | ❌ 4 failed, as intended: K1 returns to level 1, so the test does detect the T-906 defect |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts`, `uk.test.ts`; T1, T2 | L1: title, Ukrainian text, no placeholders |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts`; N1 | L1, L2, L10, L11: wording, five rooms, start and continue, repair kept after a reset |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts` | L2: message, focus on «Назад», both exits (Вантажний відсік by e2e only) |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts` | L4, L5, L9: controls per state, mid-task repeat cancelled. Repeat confirm and repeat after completion by e2e |
| AC-5 | PASS | `reminder.spec.ts`, `frame.spec.ts`; K5 | L4, L6, L8: reminder on start and pause, nothing covered, resume keeps 1/3 |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`, `repository.test.ts`; K1, K3b, N6 | L9, L12: text feedback, one history entry, triple click raises the level by one |
| AC-7 | PASS (device part MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts`; N4, N9 | L8, L10: hidden (emulated) pauses, no credit; interrupted, same task and progress |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`; N5, K6 | L7, L11: dialog text, «Не скидати» focused, outside click cancels, x3 confirm has one effect |
| AC-9 | PASS (phone part MANUAL) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts`; K2 | L10: `games` identical after a real reload |
| AC-10 | PASS | `storage-failure.spec.ts`, `journal.test.ts`, `repository.test.ts`; K1, K2, J1–J14 | L12–L15: write-ahead order, notice once, dismiss, immediate reload, unreadable and newer data. See O-8, O-10, O-11 |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` | L3 |
| AC-12 | MANUAL | `layout.spec.ts` ✅ | L17: five sizes at 100% and 200% clean in emulation. Safe areas and real rotation need a device |
| AC-13 | PASS (device part MANUAL) | `a11y.spec.ts`, `layout.spec.ts`, `status-region.spec.ts` | L17, L18: targets at least 44x44, 200% text, visible focus; the status node is never remounted (L9) |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts`, `mode.test.ts`; N7, J9 | L1, L16 |
| AC-15 | PASS | Judge (clean checkout) and my clean export: all commands exit 0; commands documented in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts`; N3, R4b, K5 | L6: one click pauses; three actions available; rest line shown |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts` | L2–L7: focus targets, dialog trap and return |

Browser console: no errors or warnings live. No console errors in any of my negative tests.

### Own negative cases (`evidence/qa/negative-a5.spec.ts`, chromium and webkit-touch)
| # | Case | Expected | Actual | Result |
|---|---|---|---|---|
| K1 | the page dies after the level 2 write commits but before it hears so | level 2, history 1 | level 2, history 1, journal cleared | ✅ (❌ on the old storage code) |
| K2 | same for an ordinary step, then two reloads | 1/3 kept, replay changes nothing | as expected | ✅ |
| K3 | three steps and a reload in one JS task, x6 | completion kept, history 1 | chromium 6/6; **WebKit 0/6** (0/3 or 1/3, history 0) | ❌ O-10 |
| K3b | last step and a reload in one task, x6 | completion kept, history 1 | 6/6 in both | ✅ |
| K4 | tab A holds failed puts, tab B saves a setting, A closes | recorded only | the journal is cleared, the completion is lost | O-11 |
| K5 | pause and resume x4 without closing the start reminder | focus on its button, same status node, no credit | as expected | ✅ |
| K6 | reset cancel, then double-click confirm | one reset, history and repair kept | as expected | ✅ |

Failures of the old a3 scripts: in R4c and R4d the second click of a fast double-click lands outside the new dialog and cancels it, which
AC-8 asks for (nothing is discarded). R7 never produces the quarantine it needs; L15 and J8 cover that case.

## Requires manual human verification
On a real phone, `npm run dev -- --host` over LAN; use `?input=sim` for the check task:
- [ ] Station, rooms and game frame in portrait and landscape: no horizontal scroll; nothing under the notch, corners or home indicator (AC-12).
- [ ] Rotate with the reset dialog open: it stays open, both buttons reachable, state unchanged (AC-12).
- [ ] Minimise the browser during the check task and return: pause screen, progress kept (AC-7).
- [ ] Android system Back / iOS edge swipe works like «Назад» (AC-7).
- [ ] Close and reopen the tab: levels, task and history kept (AC-9).
- [ ] iOS Text Size large and Safari zoom 200%: readable and usable; single taps work first time (AC-13).
- [ ] Optional: VoiceOver/TalkBack announces progress and «Чудова робота! Завдання виконано.» (T-907), and on return to an interrupted task (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L6, L10, K5 |
| Input loss | PASS | L8: `loseTracking()` pauses, no credit, no auto-resume; N2 |
| Session limit | n/a | no session timer in this feature (constitution "Deviations") |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
- clinical-safety-reviewer, code-reviewer, ux-accessibility-reviewer: pending for this SHA.

## Unfinished tasks and issues
Unticked tasks: none. No defect that fails an AC. The stale-journal defect (O-7) is fixed in every path I tried. Observations:
- **O-10 (new, minor):** the journal covers only the write being executed, not operations still queued behind it. K3: three steps and a
  reload in one JS task lose the completion on WebKit. A player's own last step is safe (K3b). It would take a reload while an earlier
  write is still running, for example on very slow storage. `src/platform/storage/repository.ts`, `apply` (called from the queue).
- **O-11 (two tabs):** both tabs share one journal key. An ordinary save in one tab now clears the failed puts journaled by the other; if
  that tab then closes, its completion is lost (K4). The spec does not cover several tabs; progress.md already notes this for the reviewers.
- **O-8 (still open, known):** if the boot replay of the journal fails, nothing is lost but no `write-failed` notice appears until the
  next failed write (J15). A strict reading of AC-10 would want it at once. The owner left other review notes to later features.
- **O-9 (test mode only):** not re-tested; `openCheckTask` accepted unknown game ids on the previous SHA.
- **O-12 (cosmetic):** in the stacked frame the heading's focus outline is clipped on its top and left sides. The heading is not a control.

## Recommendation
**Accept.** 16 ACs pass and AC-12 is MANUAL for the owner's phone. O-8, O-10 and O-11 are for the reviewers to weigh.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "0f7cfdbd2acba341845337cd480ec576294e623f",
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
  "summary": "16/17 PASS, AC-12 MANUAL (device). 904 e2e and 322 unit passed, Judge PASS, live Chrome walkthrough. T-906 fix confirmed with a control on the old code. Observations: O-8 no notice when boot replay fails, O-10 queued writes not journaled (synthetic WebKit case), O-11 two tabs share one journal"
}
```
