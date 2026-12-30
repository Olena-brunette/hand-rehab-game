---
feature: 000-project-setup
verified_at: 2026-12-31 00:15
candidate_sha: be96c74a094c40e46c797eb9883652959a3a2918
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: ACCEPT
---

# Verification: Project skeleton (new run, attempt 3)

HEAD is the candidate; the only change in the tree is `specs/features.json`. All tasks in `tasks.md` are ticked.
Evidence is in `evidence/qa/` (not in git): logs `a9-*.log`, scripts `negative-a9*.spec.ts`, live walk `live-chrome-a9.md`.

## Checks
| Command | Result |
|---|---|
| Judge, clean checkout (`judge-be96c74-a3.json`) | ✅ setup, typecheck, lint, 396 unit, build, e2e 1209 passed, 99 skipped |
| My clean export of the SHA: `npm ci`, typecheck, lint, test, build | ✅ all exit 0, 396 unit passed |
| `npm run e2e` | not rerun (dev server up); Judge result used |
| Reproductions of V-1 (`a8e`) and V-2 (`a8b`) | ✅ 8 and 9 passed; both failed on 96e9454 |
| Earlier negatives (a1 and a5 with a 0.7 s pause before a confirm, as T-918 requires) | a1, a2, a6, a7, d2 pass in full (9, 5, 92, 126, 1). a3 14 of 22, a4 31 of 32, a5 13 of 14, a8 72 of 79, a8c 41 of 52, a8d 23 of 24; every failure is explained below |
| New negatives `a9`, `a9b` | ✅ after three corrections of my script, see "Own negative cases" |
| Device journeys, 0.5 s between taps (desktop, emulated Android and iPhone, 100% and 200% text) | 25 of 26 runs pass; 640x280 at 200% fails on D4 |

Why the other earlier cases fail: a3 looks for the old notice wording (R3), damages a record that does not exist (R7), or its second click lands outside
the dialog and cancels it, losing nothing (R4c, R4d). a4 J15 reads the state before the failed boot save is reported: with a 0.6 s wait 30 of 30 pass.
a5 K3, a8 N5, a8c Q3 and a8d Q4 are O-17; a8 N13 (6) is O-18; a8c F (10) is a mouse double click whose second press hits empty space, so the browser clears the focus.

**WebKit stalls in the Builder's and Judge's runs: I don't think they hide a product defect.** In my WebKit runs nothing stalled. A page heartbeat (72 WebKit
rounds of the screens of the stalled test, saving switched to fail) never stopped for more than 0.11 s, frames for 0.2 s. The cause in the test tool stays unproven.

## Acceptance criteria
| AC | Verdict | Automated test (Judge, this SHA) and own checks | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts` | L1 |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts` | L1, L8, L10, L13 |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts`; journeys, five rooms | L2 (Плата) |
| AC-4 | PASS | `frame.spec.ts`, `start-hint.spec.ts`, `quick-taps.spec.ts`; E1, Q1, N1, N4, P1, P2, P9 | L3-L11, L15 |
| AC-5 | PASS | `reminder.spec.ts`, `large-text-arrival.spec.ts`; N6, N13 | L4, L5, L7 |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`, `quick-taps.spec.ts`; P3 | L10, L11 |
| AC-7 | PASS (real phone MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts`; journeys (hiding as an event) | L7, L8; hiding the tab not possible live |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`, `quick-taps.spec.ts`; P2, P4, P5, N9, N12 | L6, L13 |
| AC-9 | PASS (real phone MANUAL) | `persistence.spec.ts`, `repository.test.ts`; N11, Q4 (O-17) | L12 |
| AC-10 | PASS | `storage-failure.spec.ts`; a4, a6, a7, P7 | L14, L16 |
| AC-11 | PASS | `history-settings.spec.ts` (with the empty state), journeys | L15 |
| AC-12 | MANUAL | `layout.spec.ts` passes; a7 at the five sizes, 100/150/200% text; N6, N13 | safe areas and real rotation need a device |
| AC-13 | PASS (real phone MANUAL) | `a11y.spec.ts`, `layout.spec.ts`, `quick-taps.spec.ts`; E1, Q1, N1, N4, N10, P1, P4-P7, P9 | L4, L9, L11, L14 with mouse and keyboard |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts` | L1, L17 |
| AC-15 | PASS | Judge and my clean export; commands in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts` | L5 |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`; N8 | L2-L9 |

Browser console: no errors or warnings in the messages returned for the five page loads.

## Defects
No defect fails an AC.

| Earlier defect | Status on this candidate |
|---|---|
| V-1 taps beside «Почати» lost | **Fixed in emulation**: 8 of 8; N1 lost none in 14 phone size and text combinations in WebKit (13 of 14 failed before) |
| V-2 confirm ignores calm taps after two contacts | **Fixed in emulation**: 1 calm tap is enough after 0-3 palm touches |
| D1 quick taps lost | Fixed in emulation; journeys at about 0.2 s between taps stop only at the reset confirm (O-19) |
| D2 disabled step button | Fixed: L3, L8, N14 |
| D3 near misses lost on the iPhone | Fixed in emulation; whether a real iPhone behaves so is for the owner's check |
| D4 640x280 at 200% text, footer buttons partly covered | Open, as deferred; not an AC-12 size |

Observations, none fails an AC in my judgement:
- **O-17:** a reload within a few ms after the last tap can lose a step or the completion. WebKit: seen again (N5, Q3, K3), although Q4 lost none this time.
  Chromium: 1 of 96 reloads, at 0 ms. No loss from 20 ms on. A person can't reload that fast.
- **O-18:** at 200% text on 375x553 and 360x640 the reminder opens with title and «Зрозуміло» but no whole line of text; with a notice at 375x553 part
  of the next task's title is hidden. Same cases as before, not AC-12 sizes.
- **O-19:** a confirm less than 0.5 s after the previous tap is ignored without feedback (by design).
- **O-20:** the frame around «Почати з першого рівня» has the colour of the focus ring.
- **O-21:** a fast triple touch on «Наступний рівень» can start the next level and open the «Повторити» question (844x390), because each tap hits the
  button now under the finger. The level rises by one and nothing is lost; the reminder still opens.
- **O-22:** a click with no press of its own is ignored once if an earlier press on another button never got its click (P8, dispatched events only). The second works.
  Could matter for assistive technology if it sends such clicks; the VoiceOver step below would show it.
- **O-23:** `contracts/game-module.md` says the frame logs `[rehab] lifecycle …`; the code logs no transitions. After a mouse double click the page text can stay selected.

## Own negative cases (real touch in Chromium, plain tap in WebKit, mouse, keyboard)
| Case | Result |
|---|---|
| P1 one calm tap after a random mess: taps outside, long press, palm and finger, two or three fingers, scroll, cancelled touch, drag off, right click, rotation, Tab; 9 buttons, 100% and 200% | ✅ about 860 calm taps in three input profiles, 0 lost |
| P9 the same after a pinch that zoomed the page | ✅ 18 of 18 |
| P2 random fast series on «Повторити», reset and confirm buttons, 6 sizes | ✅ 6480 taps, 893 dialogs opened, no level, history or progress lost; a control shows that the check sees a loss |
| P3 triple tap and mouse triple click on «Наступний рівень», 15 spots, 4 sizes | ✅ always level 2 and one history entry (O-21) |
| P4 Enter, Space and `click()` on both confirm buttons at once after a tap | ✅ |
| P5 double clicks on 6 buttons; a click 0.52 s later that the system still counts as a double | ✅ |
| P6 pen; P7 a notice appears between two taps, its button and the step button | ✅ |
| N1-N12, N14 of a8 (N9: seven taps at 21 spots, N10: button edges, N12: input behind a dialog) | ✅ except N5 in WebKit (O-17) |

Corrections of my own script: P2 first counted leaving the task as a loss; P3 counts an opened dialog as a failure, so its log is red for touch (O-21); in P1 a
pinch zoomed the page and the tool pressed beside the button (7 cases in the first log, no press on the button), so the pinch moved to P9.

## Requires manual human verification
Phone on the same Wi-Fi, `npm run dev -- --host`, open `http://<computer address>:5173/?input=sim`, press «Перевірочне завдання (тестовий режим)».
First, what you reported on the iPhone:
- [ ] The task opens without «Зробити крок»; a line says to press «Почати».
- [ ] Press «Почати», «Зрозуміло», then «Зробити крок» three times at your normal speed: 1, 2, 3 of 3 (AC-4, AC-13).
- [ ] Press «Наступний рівень», wait a second, tap the right edge of «Почати», slightly outside: if the button reacts, the task starts at the first tap.
- [ ] Press «Почати з першого рівня». Rest your palm on the screen and touch «Скинути рівень», lift, wait 1 s, tap it once: level 1 (AC-8).
- [ ] Tap «Наступний рівень» three times fast after a completed task: the level grows by one (AC-6).
Then:
- [ ] Turn the phone to landscape and back: no sideways scroll, nothing under the notch, corners or home bar (AC-12).
- [ ] Turn it with the reminder open, then with the reset question open: it stays, all buttons reachable (AC-12).
- [ ] Set Safari text to 200%: the whole reminder, the praise and every button can be reached (AC-13).
- [ ] Make one step, minimise Safari, return: pause, 1 of 3 (AC-7). Swipe back from the edge: works like «Назад» (AC-7).
- [ ] Close the tab, open the address again: level, task and history are kept (AC-9).
- [ ] Optional, VoiceOver: activate «Почати» and «Скинути рівень» once each: they work the first time (AC-13, AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L5, L7, L8; N8, N9, P1 |
| Input loss | PASS | L7, N12: paused, no credit, no resume by itself |
| Session limit | n/a | no session timer in this feature |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
Pending for this SHA.

## Unfinished tasks and issues
Not checked: a real phone, real Safari toolbars, iOS Text Size, a screen reader; hiding the tab live; real multi-touch in WebKit (its tool has a plain tap only).

## Recommendation
**Accept.** T-921 does what it promises. Carry O-17 to O-23 and D4 forward; the owner's phone checklist is still needed.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "be96c74a094c40e46c797eb9883652959a3a2918",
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
  "summary": "16 PASS, AC-12 MANUAL (real phone); V-1 and V-2 fixed in emulation, no lost calm tap and no reset by a fast series in own random tests"
}
```
