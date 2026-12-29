---
feature: 000-project-setup
verified_at: 2026-12-29 21:45
candidate_sha: a59fa62e56639192697dc7e80f33a8f98ca3b857
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: REJECT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context. HEAD is the candidate; the only uncommitted tracked change is `specs/features.json`. `sha256sum spec.md`
matches the brief. Every task in tasks.md is ticked. All earlier verdicts were treated as void.

**Result: 15 PASS, AC-13 FAIL, AC-12 MANUAL.** T-909, T-910 and T-911 do what they set out to do, and I found no regression. AC-13 fails on
**D-4**: at 200% text, on the screen area that iPhone Safari leaves when its toolbars show, frame controls and the pain/fatigue reminder
become unusable.

Browser: Claude in Chrome, available. Own tab, nothing downloaded, no GIF. Steps L1–L19: `evidence/qa/live-chrome-a6.md`.

## Checks
Run in a new, empty `git archive a59fa62` export with `npm ci`. Logs: `evidence/qa/a6-*.log`.

| Command | Result |
|---|---|
| `npm ci` | ✅ exit 0 (no log kept) |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 |
| `npm run test` | ✅ 20 files, 332 passed |
| `npm run build` | ✅ exit 0 |
| `npx playwright test` | ✅ exit 0: 946 passed, 23 skipped, 0 failed (13.0 min, no retries) |
| Judge `evidence/judge-a59fa62-a3.json` | ✅ PASS, clean checkout at the candidate; e2e also 946 passed, 23 skipped |
| New negatives a6 (F1–F4, layout matrix G) | ✅ 92 passed: all sizes named in AC-12, with 0, 1 and 3 notices. Problems at other sizes are printed as `OBS` lines, see D-4 |
| Safari-size probe (`safari-sizes-a6.spec.ts`) | 48 runs complete; it only reports, its results are under D-4 |
| Control: part of matrix G on 0f7cfdb | ❌ 8 failed, 8 passed, as intended: the matrix detects the defect T-911 fixed |
| Earlier negatives a1, a2, d2 | ✅ 9, 10 and 1 passed (first start failed: the configs pointed at another working folder) |
| Earlier negatives a4 | 31 passed, 1 failed: J15 webkit-touch. Read too early by my script; both browsers pass with a 0.4 s wait. O-8 is fixed |
| Earlier negatives a5 | 13 passed, 1 failed: K3 webkit-touch, the known O-10 |
| Earlier negatives a3 | 14 passed, 8 failed. R3 passes with the current wording; R4c, R4d, R7 (both browsers) are the script faults already recorded for 0f7cfdb |

My first a6 runs also failed, because of my script: it read notices about 50 ms too early, wrote no corrupt record, and in WebKit a
height-only first resize left the page at 664 px. That last fault is how D-4 was found. All three are corrected in the saved script.

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts`, `uk.test.ts`; T1, T2 | L1 |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts`; N1 | L1, L2, L10, L11 |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts` | L2 (last room by e2e: tool output cut off) |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts` | L4, L5, L9, L19. Repeat confirm by e2e |
| AC-5 | PASS | `reminder.spec.ts`, `frame.spec.ts`; K5 | L4, L6, L8, L15. Its loss at 200% text is counted under AC-13 (D-4) |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`; K1, K3b, N6 | L9 |
| AC-7 | PASS (device part MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts`; N4, N9 | L8 (hidden is emulated), L10 |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`; N5, K6 | L7, L11 |
| AC-9 | PASS (phone part MANUAL) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts`; K2, F1 | L10, L14 |
| AC-10 | PASS | `storage-failure.spec.ts`, `boot-session.test.ts`, `journal.test.ts`, `repository.test.ts`; F1–F3, J1–J15 | L12, L13, L14, L16 |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` | L3 |
| AC-12 | MANUAL | `layout.spec.ts` ✅; matrix G ✅ at the five sizes, 100% and 200%, up to three notices | L15, L19. Safe areas and real rotation need a device |
| AC-13 | **FAIL** | `a11y.spec.ts`, `layout.spec.ts` ✅ at the five sizes; matrix G and the Safari-size probe show D-4 | L15, L18: good at 390x844 and 844x390. D-4 was found in Playwright, not live |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts`, `mode.test.ts`; N7, J9 | L1, L17 |
| AC-15 | PASS | Judge (clean checkout) and my clean export; commands documented in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts`; N3, R4b, K5 | L6 |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts`; F4 | L2–L7 |

Browser console: no errors; warnings only about the storage faults I injected.

## Defect D-4 (AC-13): controls and content lost at 200% text on the visible area of iPhone Safari
AC-13 requires "all text and controls still readable and usable without loss of content when text is enlarged to 200% by browser zoom or the
device text-size setting" and names no screen sizes. The spec calls iOS Safari on a phone the main entry point. With toolbars showing,
Playwright's iPhone 13 profiles leave 390x664 (portrait) and 750x342 (landscape) of the 390x844 screen. T-911 and the tests use the full screen.

Same result in Chromium and WebKit, with the root font at 200% and with real zoom geometry (half the CSS viewport):

| Size, 200% | Notice | What happens |
|---|---|---|
| 390x664 | yes | «До станції» is completely off the right edge; «Повторити» shows 36 of 88 px and «Почати з першого рівня» 36 of 187 px. The shell is `overflow: hidden`, so the player cannot scroll to them. On the pause screen «До станції» is gone and «Почати з першого рівня» is cut; when completed, «Повторити» is gone. The same without the test-mode marker |
| 750x342 | no | the middle is 6 px high: the task text, the pain/fatigue reminder, «Зрозуміло» and «Зробити крок» cannot be read or pressed. Without the test-mode marker row the middle is 54 px and they work |
| 360x640, 320x568 | yes | as 390x664, worse |
| 667x375 | yes / no | with a notice «До станції» is below the edge on the paused, completed and interrupted screens; without one the middle is almost gone, as at 750x342 |

**Reproduce:** `?input=sim`, 390x664, root font 200% (or a 195x332 viewport); make the boot read fail (`getAll` throws) or a save fail; open the
check task, «Почати», «Зрозуміло». For the second row: 750x342, no notice, same steps. Set the size before loading, or change the width too:
WebKit keeps the old height after a height-only first resize.
**Evidence:** `a6-D4-390x664-notice-200.png` (no marker), `a6-D4-390x664-notice-200-webkit.png`, `a6-D4-750x342-no-notice-200.png`, `a6-safari-sizes.log`, `OBS` lines in `a6-negative-a6.log`.
**Likely cause (row 1):** the rule `@container frame (height < 15rem) and (width < 38.75rem)` in `GameFrame.module.css` has no minimum width. The
notice takes enough height to trigger it, and the two-column landscape layout is applied to a 342 px wide frame.
**Not a regression:** 0f7cfdb gives the same lost controls at 390x664 and the same 6 px at 750x342.
**What limits it:** «Назад» and «Пауза» stay reachable; dismissing the notice restores the portrait layout; nothing is lost at 100% or, among
the frame controls, at 150%. No real game exists yet, so today only test mode shows this frame; every later room will inherit it.
**Judgement call:** US5 says to walk the screens "at each viewport … and with text enlarged". Read as a limit on AC-13, only the five listed
sizes count, and AC-13 would be PASS. I did not read it so, because the criterion itself has no such limit. The owner can decide otherwise.

## Own negative cases (`evidence/qa/negative-a6.spec.ts`, chromium and webkit-touch)
| # | Case | Actual | Result |
|---|---|---|---|
| F1 | boot read fails (each store in turn, and an aborted transaction); play, next level, reset, hide the page; two bad boots in a row | database and journal byte-identical; one `storage-unavailable` notice per session; the next healthy boot restores all, including the journaled completion | ✅ |
| F2 | boot replay fails; dismiss; more failed saves; bad boot again; storage heals | notice once per session; then saved, history exactly 1, journal cleared | ✅ |
| F3 | unreadable record, failed replay and failed quarantine together | `read-failed` and `write-failed`, original kept, neither shown again after dismissing | ✅ |
| F4 | focus when a notice appears and is dismissed | arrival never moves focus; keyboard dismiss goes to the heading | ✅, see O-13 |
| G | 13 screen states x 0, 1, 3 notices x 11 sizes x 100/150/200% | clean at the five AC-12 sizes; D-4 elsewhere at 200% | ✅ / D-4 |

## Requires manual human verification
On a real phone, `npm run dev -- --host` over LAN; use `?input=sim` for the check task:
- [ ] Station, rooms and game frame in portrait and landscape: no horizontal scroll; nothing under the notch, corners or home indicator (AC-12).
- [ ] Rotate with the reset dialog open: it stays open, both buttons reachable, state unchanged (AC-12).
- [ ] Minimise the browser during the check task and return: pause screen, progress kept (AC-7).
- [ ] Android system Back / iOS edge swipe works like «Назад» (AC-7).
- [ ] Close and reopen the tab: levels, task and history kept (AC-9).
- [ ] Safari zoom 200% and iOS Text Size large, portrait and landscape, toolbars showing: every frame button and the reminder reachable (AC-13, D-4).
- [ ] Optional: VoiceOver/TalkBack announces progress, completion and the interrupted text (AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L6, L10, K5. At 750x342 and 200% text the reminder is unreadable (D-4) |
| Input loss | PASS | L8: `loseTracking()` pauses, no credit, no auto-resume; N2 |
| Session limit | n/a | no session timer in this feature (constitution "Deviations") |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
- clinical-safety-reviewer, code-reviewer, ux-accessibility-reviewer: pending for this SHA.

## Unfinished tasks and issues
Unticked tasks: none. Fixed since 0f7cfdb: O-8 (T-910). Observations, none fails an AC:
- **O-13 (new, minor):** on touch WebKit, dismissing a notice by tap while a control has focus leaves focus on no element (F4). Chromium goes
  to the heading. Not checked on the old SHA.
- **O-14 (new, minor):** at 844x390 and 150% text with a notice, in Chromium only, a few text lines on the station and in a room never fit fully
  into the scrolling area (matrix G).
- **O-10 (known, minor):** the journal covers only the write in progress: three steps and a reload in one JS task lose the completion on WebKit (K3).
- **O-11 (known):** two tabs share one journal; a save in one clears the failed puts of the other (K4).
- **O-12 (known, cosmetic):** the focus outline is clipped at the edges of the scrolling middle.

Not checked: a real device, real Safari toolbars or iOS Text Size; the earlier O-9 (`openCheckTask` with unknown ids).

## Recommendation
**Send back** with one fix task for D-4: keep every frame control on screen, and room for one control plus a line of text, at 200% text on 390x664
and 750x342, with and without a notice; add both sizes to the e2e layout matrix. T-909, T-910 and T-911 need no rework.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "a59fa62e56639192697dc7e80f33a8f98ca3b857",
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
    "AC-13": "FAIL",
    "AC-14": "PASS",
    "AC-15": "PASS",
    "AC-16": "PASS",
    "AC-17": "PASS"
  },
  "fingerprint": "AC-13 frame controls and content lost at 200% text on iPhone Safari visible area (390x664, 750x342)",
  "summary": "15 PASS, AC-13 FAIL, AC-12 MANUAL (device). 946 e2e and 332 unit passed, Judge PASS, T-909/T-910/T-911 confirmed, no regression. D-4 (pre-existing): at 200% text with Safari toolbars showing, frame controls go off-screen with a notice (390x664) and the middle shrinks to 6 px in test mode without one (750x342)"
}
```
