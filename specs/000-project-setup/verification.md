---
feature: 000-project-setup
verified_at: 2026-12-30 22:35
candidate_sha: 96e9454a73593b5385f3540494551c23828a91a3
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: REJECT
---

# Verification: Project skeleton (new run, attempt 2)

HEAD is the candidate; the only change in the tree is `specs/features.json`. All tasks in `tasks.md` are ticked.
Evidence is in `evidence/qa/` (not in git): logs `a8-*.log`, scripts `negative-a8*.spec.ts`, live walk `live-chrome-a8.md`.

## Checks
| Command | Result |
|---|---|
| Judge, clean checkout (`judge-96e9454-a2.json`) | ✅ setup, typecheck, lint, 382 unit, build, e2e 1189 passed, 59 skipped |
| My clean export of the SHA: `npm ci`, typecheck, lint, test, build | ✅ all exit 0, 382 unit passed |
| `npm run e2e` | not rerun (dev server up); Judge result used |
| Earlier negatives a2, a4, a6, a7, d2 | ✅ 5, 32, 92, 126, 1 passed |
| Earlier negatives a1, a3, a5 | 8 of 9, 14 of 22, 11 of 14. N1 and K6 confirm a reset right after opening the dialog, which T-918 now ignores; both pass with a 0.7 s pause. R3, R4c, R4d, R7 and K3 (webkit) failed before for the reasons recorded then: old wording, a missing record, a double click that lands outside the dialog, O-10 |
| Device journeys (desktop, emulated Android and iPhone, 100% and 200% text, 0.5 s between taps) | 25 of 26 runs pass; 640x280 at 200% fails on D4 |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts` | L1 |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts`; N1 with a pause | L1, L9, L10, L12 |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts`; journeys, five rooms | L2 (Плата) |
| AC-4 | **FAIL** | `frame.spec.ts`, `start-hint.spec.ts` pass; mine E1, N1, Q1, N4 fail: **V-1, V-2** | L3-L10 pass with a mouse |
| AC-5 | PASS | `reminder.spec.ts`, `large-text-arrival.spec.ts`; N6, N13 | L4, L6, L8 |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`, `quick-taps.spec.ts`; N9, N13 | L10 |
| AC-7 | PASS (real phone MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts` | L8, L9; hiding the tab not done live |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`; K6 with a pause, N9, N12. The lost confirm taps (V-2) are counted under AC-4 and AC-13 | L7, L12 |
| AC-9 | PASS (real phone MANUAL) | `persistence.spec.ts`, `repository.test.ts`; N5, N11, Q4 | L11 |
| AC-10 | PASS | `storage-failure.spec.ts`; a4, a6, a7 | L13, L15 |
| AC-11 | PASS | `history-settings.spec.ts`; N11 (order kept through reloads) | L14 |
| AC-12 | MANUAL | `layout.spec.ts` passes; a7 G at the five sizes, 100/150/200% text, 0-2 notices; N6, N13 | safe areas and real rotation need a device |
| AC-13 | **FAIL** | `a11y.spec.ts`, `layout.spec.ts`, `quick-taps.spec.ts` pass; mine E1, N1, Q1, N4 fail: **V-1, V-2** | L4, L15 pass with mouse and keyboard |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts` | L1, L16 |
| AC-15 | PASS | Judge and my clean export; commands in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts` | L6, L8 |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`; N8, F (focus after a confirmed reset or repeat) | L2-L9 |

Browser console: no errors in the page loads I read (first and last); the loads in between were not read in full. The a7 and journey scripts check it.

## Defects
**V-1, high for the iPhone, AC-4 and AC-13: taps just beside «Почати» are lost, and repeating them never helps.**
Steps (`negative-a8e`, touch WebKit, 390x664, 100% text): check task, «Почати», «Зрозуміло», three steps, tap «Наступний рівень», wait 3 s, tap 2,
4, 8 or 11 px right of «Почати». The browser gives each tap to «Почати» as a click. Expected: the task starts. Actual: 6 clicks of 6 ignored, still `ready`.
Control: after «Наступний рівень» from the keyboard, the same tap starts the task the first time.
- N1 found it in WebKit in 13 of 14 phone size and text combinations (not at 667x331, 200%), and also at «Історія» after «До станції» at 200%.
- Cause: `presses.ts` rejects a near miss inside the box of the last activated button once that button has gone. The box
  never expires. «Наступний рівень» is 168 px wide, «Почати» 83 px. `contracts/game-module.md` states the exception; the public test does not reach it.
- Chromium lost none. That a real iPhone puts the press beside the button is still an assumption (retest-devices.md), so this is
  proven in emulation only. It is the remaining part of D3.

**V-2, medium, AC-4 and AC-13: «Скинути рівень» and «Почати знову» ignore calm taps after a touch with two contacts.**
Steps (`negative-a8b`, Chromium touch, Pixel 7 profile): one step, tap «Почати з першого рівня», wait 2 s; rest a palm on the dialog text and tap
«Скинути рівень» with a finger; lift both; from then on tap «Скинути рівень» once every 2 s. Expected: the first calm tap works.
Actual: after 1, 2, 3 such touches it takes 2, 3, 4 calm taps; «Почати знову» behaves the same. In WebKit, with dispatched presses, 2 taps.
- N4: two fingers on the button right after the dialog opens also cost taps (two in a row were lost).
- Cause: a press that got no click stays in the list, and the next click on that button takes it, with its old "fast series" mark.
- Nothing is lost and «Не скидати» works, but the contract says "After a pause the whole button works", and resting a palm is likely for these players.

Observations, none fails an AC in my judgement:
- **O-17:** in WebKit, a reload within about 20 ms after the last tap can lose one or two steps or the completion; none lost from 50 ms (Q4). Widens O-10: real taps show it too.
- **O-18:** at 200% text on 375x553 and 360x640 the reminder opens with its title and «Зрозуміло» visible but no whole line of text. Not an AC-12 size.
- **O-19:** a deliberate confirm less than 0.5 s after opening the dialog is ignored without feedback (by design, T-918).
- **O-20:** the frame around «Почати з першого рівня» has the colour of the focus ring (1 px against 3 px), so it can look focused.
- O-11 to O-13, O-15, O-16 (known, minor): not re-measured.

| Earlier defect | Status |
|---|---|
| D1 quick taps lost | Fixed in emulation: `quick-taps.spec.ts` (100-500 ms); journeys at about 0.2 s stop only at the reset confirm (O-19) |
| D2 disabled step button | Fixed: L3, L9, N14; no disabled control in any state |
| D3 near misses lost | **Partly fixed**: V-1 remains |
| D4 640x280 at 200% text | Open, as deferred; not an AC-12 size |

## Own negative cases
| Case | Result |
|---|---|
| N2 long press, then tap; N3 palm and two fingers, then tap on «Зробити крок»; N7 mouse and touch mixed; N8 keyboard right after a tap | ✅ |
| N5 fast taps across a reload | ✅ Chromium; WebKit O-17 |
| N6 rotation (resize) during the reminder and the reset dialog, tap at once | ✅ state, focus and button kept |
| N9 seven fast taps at 21 spots x 3 states x 6 layouts, both touch engines | ✅ no level, history or progress lost |
| N10 taps 1 px inside each edge of 7 buttons | ✅ |
| N11 history order on screen, 8 completions in 3 games, 3 reloads | ✅ |
| N12 input behind both dialogs; tracking lost behind them | ✅ nothing credited, task paused, dialog not stuck |
| N13 arrival: reminder, praise, next level, repeat, dismissed notice; 10 sizes, 100/150/200%, 0-1 notice | ✅ except O-18 |
| N1, E1 near misses; N4, Q1, Q2 two contacts on a confirm button | ❌ V-1, V-2 |

## Requires manual human verification
Postpone until V-1 and V-2 are fixed. Phone on the same Wi-Fi, `npm run dev -- --host`, `http://<computer address>:5173/?input=sim`, «Перевірочне завдання (тестовий режим)».
First, what was reported on the iPhone:
- [ ] Open the task: no «Зробити крок» yet, a line says to press «Почати».
- [ ] «Почати», «Зрозуміло», then «Зробити крок» three times at your normal speed: every tap counts (AC-4, AC-13).
- [ ] «Наступний рівень», then tap just right of «Почати»: it either starts or a second, exact tap starts it (V-1).
- [ ] Open «Почати з першого рівня», touch «Скинути рівень» with the palm also on the screen, lift, wait 2 s, tap once: it resets (V-2).
Then:
- [ ] Portrait and landscape: no sideways scroll, nothing under the notch, corners or home indicator (AC-12).
- [ ] Rotate with the reminder open, then with the reset dialog open: it stays, all buttons reachable (AC-12).
- [ ] Safari zoom 200% and large iOS text: whole reminder, praise and every button reachable (AC-13).
- [ ] One step, minimise, return: pause, 1 of 3 (AC-7). Edge swipe or system Back works like «Назад» (AC-7).
- [ ] Close and reopen the tab: level, task and history kept (AC-9).
- [ ] Optional, VoiceOver: activate «Скинути рівень»; hear progress and completion (AC-13, AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L6, L8, L9; N8, N9 |
| Input loss | PASS | L8, N12: paused, no credit, no resume by itself |
| Session limit | n/a | no session timer in this feature |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
Pending for this SHA.

## Unfinished tasks and issues
Not checked: a real phone, real Safari toolbars, iOS Text Size, a screen reader; hiding the tab live; real multi-touch in WebKit (its tool has a plain tap only).

## Recommendation
**Send back**: reopen T-918 for V-1 and V-2. T-917, T-919 and T-920 hold.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "96e9454a73593b5385f3540494551c23828a91a3",
  "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15",
  "criteria": {
    "AC-1": "PASS",
    "AC-2": "PASS",
    "AC-3": "PASS",
    "AC-4": "FAIL",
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
  "fingerprint": "AC-4 AC-13 press matching drops real taps: near miss inside the gone button's box, stale unclicked press on discard confirm",
  "summary": "14 PASS, AC-12 MANUAL, AC-4 and AC-13 FAIL: taps beside «Почати» after «Наступний рівень» are never accepted in touch WebKit; confirm buttons ignore calm taps after a palm or two-finger touch"
}
```
