---
feature: 000-project-setup
verified_at: 2026-12-31 17:45
candidate_sha: 4e26cd8dd7abe895206c0f98e6e5adaf945da4dc
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: ACCEPT
---

# Verification: Project skeleton (new run, attempt 3, after T-922)

HEAD is the candidate; the only change in the tree is `specs/features.json`. All 94 tasks in `tasks.md` are ticked.
The product change since be96c74 is T-922: the repeats of a held Enter are cancelled on every button.
Evidence is in `evidence/qa/` (not in git): logs `a10-*.log`, new scripts `hold-all-a10.cjs` and `keys-a10.cjs`, live walk `live-chrome-a10.md`.

## Checks
| Command | Result |
|---|---|
| Judge, clean checkout (`judge-4e26cd8-a3.json`) | ✅ setup, typecheck, lint, 397 unit, build, e2e 1259 passed, 124 skipped |
| My clean export of the SHA: `npm ci`, typecheck, test, build | ✅ all exit 0, 397 unit passed; its `src` equals the one served on 5173 |
| Lint, `npm run e2e` | not rerun by me; Judge result used (dev server was up) |
| The UX reviewer's scripts for the blocking defect (`hold`, `hold2`, `flash`) | ✅ no longer reproduce, see below |
| Earlier negatives | a2, a6, a7, a8b, a8e pass in full (5, 92, 126, 9, 8); a8 without N5-N7 and N13: 56 passed; a9: P1 (2 of 4 seeds), P2 (3 of 6 sizes), P4-P8 pass, P3 is red for touch only through O-21 |
| Device journeys, 0.5 s between taps, 100% and 200% text | iPhone 12 of 12, Android 5 of 6 (640x280 at 200% is D4), desktop 8 of 8 (mouse and keys) |

## Held Enter (the defect this candidate had to fix): fixed in Chromium and WebKit
| Check | Result |
|---|---|
| Dialog flashing, 2.5 s hold, 18 cases per engine | 1 change (it opens once), **0 flashes**; it was 11-13 a second |
| Enter, NumpadEnter and Space held on every button of 15 states, compared with one short press | 189 holds per engine, **0 differences**. Control with the fix disabled: 68 differences, so the check sees the defect |
| Hold of 0.3, 0.52, 0.56, 0.6, 0.65, 0.8, 1, 1.5 s on pause, start, reset, next | one activation each; pause stays paused with the reminder open |
| Normal mode, Enter and NumpadEnter held on all 8 station buttons and on «Назад» | opens once, returns once |
| Key combinations (C1-C16): second press right after release, Space or NumpadEnter during a hold, Tab or a focus change during a hold, hold begun outside a button, Escape, Tab and Shift+Enter held, settings switch, reload or mouse click during a hold | ✅ all as expected in both engines: new presses act at once, repeats never do |

The repeats are trusted browser events sent by the tool. A physically held key was not tested.

## Acceptance criteria
| AC | Verdict | Automated test (Judge, this SHA) and own checks | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts` | L1 |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts` | L1, L8, L10, L13 |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts`, `held-key.spec.ts`; normal mode holds, five rooms | L2, L17 (Плата) |
| AC-4 | PASS | `frame.spec.ts`, `start-hint.spec.ts`, `quick-taps.spec.ts`; hold-all, P1, P2, E1, Q1 | L3-L11, L15 |
| AC-5 | PASS | `reminder.spec.ts`, `held-key.spec.ts`, `large-text-arrival.spec.ts`; holds on start and pause | L4, L5, L7 |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`, `quick-taps.spec.ts`; P3: level up by one, one history entry | L10, L11 |
| AC-7 | PASS (real phone MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts`; journeys (hiding as an event) | L7, L8; hiding the tab not possible live |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`, `quick-taps.spec.ts`; P2, C9-C12 | L6, L13 |
| AC-9 | PASS (real phone MANUAL) | `persistence.spec.ts`, `repository.test.ts`; C15 | L12 |
| AC-10 | PASS | `storage-failure.spec.ts`; a6, a7, P7 | L14, L16 |
| AC-11 | PASS | `history-settings.spec.ts` (with the empty state); C13 | L15 |
| AC-12 | MANUAL | `layout.spec.ts` passes; a7, journeys | safe areas and real rotation need a device |
| AC-13 | PASS (real phone MANUAL) | `a11y.spec.ts`, `layout.spec.ts`, `quick-taps.spec.ts`, `held-key.spec.ts`; hold-all, keys C and N, P1, E1, Q1 | mouse and keyboard in L2-L15 |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts` | L1, L17 |
| AC-15 | PASS | Judge and my clean export; commands in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts`, `held-key.spec.ts` | L5 |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`, `held-key.spec.ts`; C12 | L2-L9 |

Browser console: no errors or warnings in the live walk, none in the 378 held-key cases.

## Touch and mouse: no regression of T-917 to T-921
- P1: 288 calm taps after a random mess (palm, long press, scroll, taps outside), 100% and 200% text, touch in both engines: 0 lost.
- P2: random fast series on repeat and reset: no level, history or progress lost.
- E1, Q1, N1, N10: taps at button edges and near misses, one calm tap after palm touches: all act.

## Defects
None fails an AC. Open, as before:
- **D4:** 640x280 at 200% text, footer buttons partly covered. Not an AC-12 size.
- **O-17 (not re-tested):** a reload within a few ms after the last tap can lose a step.
- **O-18 (not re-tested):** at 200% text on 375x553 and 360x640 the reminder opens with no whole line of its text.
- **O-19:** a confirm less than 0.5 s after the previous tap is ignored without feedback (by design).
- **O-20:** the frame around «Почати з першого рівня» has the colour of the focus ring.
- **O-21, wider than reported before:** a fast triple touch on «Наступний рівень» can start the next level and open the «Повторити» question, also at 390x664.
  The level rises by one and nothing is lost.
- **O-22 (not re-tested in detail), O-23:** a click without its own press can be ignored once; text stays selected after a mouse double click.

## Requires manual human verification
Phone on the same Wi-Fi, `npm run dev -- --host`, open `http://<computer address>:5173/?input=sim`, press «Перевірочне завдання (тестовий режим)».
- [ ] «Почати», «Зрозуміло», then «Зробити крок» three times at your normal speed: 1, 2, 3 of 3 (AC-4, AC-13).
- [ ] «Наступний рівень», wait a second, tap the right edge of «Почати»: the task starts at the first tap.
- [ ] «Почати з першого рівня». Rest your palm on the screen and touch «Скинути рівень», lift, wait 1 s, tap it once: level 1 (AC-8).
- [ ] Turn the phone to landscape and back, also with the reminder and with the reset question open: no sideways scroll, nothing under the notch, corners
  or home bar, all buttons reachable (AC-12).
- [ ] Set Safari text to 200%: the whole reminder, the praise and every button can be reached (AC-13).
- [ ] Make one step, minimise Safari, return: pause, 1 of 3. Swipe back from the edge: works like «Назад» (AC-7).
- [ ] Close the tab, open the address again: level, task and history are kept (AC-9).
- [ ] On the computer: Tab to «Пауза», hold Enter for two seconds: pause and reminder stay. The same on «Почати з першого рівня»: the question opens once.
- [ ] Optional, VoiceOver: activate «Почати» and «Скинути рівень» once each: they work the first time.

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L5, L7, L8; every hold on pause, «Назад» and «До станції» |
| Input loss | PASS | L7: paused, no credit, no resume by itself |
| Session limit | n/a | no session timer in this feature |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
Pending for this SHA.

## Unfinished tasks and issues
Not checked: a real phone, real Safari toolbars, iOS Text Size, a screen reader, a physically held key; hiding the tab live; real multi-touch in WebKit
(its tool has a plain tap only). Not rerun on this SHA: earlier negatives a1, a3, a4, a5, a8c, a8d, d2.

## Recommendation
**Accept.** T-922 fixes the blocking defect and breaks nothing I could find. The owner's phone checklist is still needed.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "4e26cd8dd7abe895206c0f98e6e5adaf945da4dc",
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
  "summary": "16 PASS, AC-12 MANUAL (real phone); a held Enter activates one control once in both engines, no dialog flashing, no touch or mouse regression found"
}
```
