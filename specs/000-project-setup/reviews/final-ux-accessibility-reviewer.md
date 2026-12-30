Verdict: **FAIL**, for one cause: a held Enter key. The changes made since cb6c2b0 all work.

HEAD and `spec_sha256` match the brief. Only `specs/` files are modified.

## Blocking

**[high] Holding Enter runs through several controls and can make the screen flash**

`Button.tsx` accepts every keyboard click and nothing checks for key repeat. Focus moves to the next control, so one held press keeps acting. This confirms clinical note N8 and shows it is wider than N8 assumed. I reproduced it with Playwright in Chromium and WebKit, using trusted auto-repeat (first repeat about 0.5 s, then about 33 ms apart).

| Hold Enter on | Result |
|---|---|
| «Почати з першого рівня» or «Повторити» | The dialog opens and closes 22–27 times a second, about 11–13 flashes a second. Reduced motion does not stop it |
| «Пауза» | About 0.52 s: reminder gone. 0.56 s: resumed. By 0.65 s: 2 steps credited. About 0.6–0.65 s in a longer hold: task completed, history entry written |
| «Почати» | The reminder closes unread and the task completes in about 0.6 s |
| A room, or «Почати ремонт» (**normal mode**, 0.9 s) | The room opens, then «Назад» fires, and the player is back on the station |

- **WCAG 2.2 SC 2.3.1 (Level A):** the largest flashing area in a 341×256 window is 27,555–44,307 px² at 200% text. The limit is 21,824. It is exceeded in every 200% case I ran: 390×844, 768×1024, 1024×768 and 1440×900. At 100% text it stays under (11,266–16,130).
- **Project rule:** `accessibility.md` allows no more than 3 flashes a second. This is broken at any text size.
- **AC-5, AC-16:** both work with a normal press. A slow release undoes the pause and hides the reminder, which is likely for a player with a weak or stiff hand.
- **Not affected:** Space, touch and mouse. «Наступний рівень» raises the level once. Reset is never confirmed.
- **Fix:** in `Button`, cancel `keydown` when `event.repeat` is true and the key is Enter. A page-level prototype gave 1 dialog change in a 1.5 s hold, and pause held for 1 s stayed paused with the reminder open, in both engines. Add tests for pause, reset and a room.

**This is a judgement call.** AC-13 names only WCAG contrast, and the frame is reachable only in test mode for now. The clinical reviewer rated N8 as non-blocking from code, without the flashing or the room case. I block because it is a measured Level A failure with a small fix. The owner may still choose to defer it.

## Not blocking

- **[medium, partly recorded in progress.md] Text below the fold at large sizes.**
  - The «Щоб почати…» line is 0% visible at 200% text on every phone size, and at 150% on 390×844 and 390×664 with a notice.
  - The next step is still clear, because «Почати» or «Продовжити» is always in view and is the only green button.
  - The interrupted message is also mostly hidden there.
  - Fix in 001: put the hint before the task text at large sizes.
- **[low, wider than O-18] Little reminder text on opening.** With a notice, 390×664 at 150% shows 0–1 whole lines. 390×844 at 150% and 200% shows 1. All of it can be scrolled clear of «Зрозуміло». Putting "stop and rest" first would help.
- **[low, O-19] Confirm ignores very quick taps.** It was ignored at 0.25 s after opening the dialog, acted at 0.6 s, and a second tap always worked. It should not feel broken in normal use.
- **[low, new] Task text off-screen after dismissing a notice** at 844×390, 200%. «Зробити крок» stays in view. In Chromium focus goes to the heading, which is scrolled out of sight.
- **[low, recorded]**
  - 4 px between «Зробити крок» and «Повторити» at 390×664, 200%.
  - The yellow frame around reset looks like a focus ring (O-20).
  - «Продовжити завдання» overflows by 6 px at 360×640, 200% (O-16).
  - «Скинути рівень» is partly below the dialog fold at 390×844, 200%. It scrolls, and the safe choice is in view.
  - axe reports `scrollable-region-focusable` 14 times. Check with a keyboard in real Safari.

## What works now
- **Start:** no dead step button. After «Зрозуміло», «Зробити крок» is fully in view and focused in all 108 runs (9 sizes, 3 text sizes, 0 or 1 notice, both engines).
- **Reminder:** it opens at its title, with «Зрозуміло» fully visible and at least 44 px high. The clipped focus ring is still clear.
- **Praise:** whole in all 63 completed states.
- **Scroll:** pause, resume, repeat and next level land in sensible places by touch. «Відпочинь скільки потрібно.» is visible once the reminder closes.
- **Quick taps:** steps count at 150 and 300 ms.
- **Wording:** calm and without blame.

## Checked
- **Chromium matrix:** 756 combinations (12 states, 0/1/2 notices, 8 sizes from 360×640 to 1440×900, up to 3 text sizes).
  - No button under 44×44, no horizontal scroll, no page errors.
  - Forward Tab: no focused control covered.
  - axe (390, 750 and 1440 px widths, 100/200% text): no contrast violation.
- **Chrome, own tab:** the task at 390×664, 200% text, in an iframe. Four separate Enter presses from «Пауза» also ran through to completion, which shows the same focus chain. I could not hold a key there. Console clean.
- Sim data reset, both my tabs closed, nothing downloaded, server still running.

## Not checked
- A physically held key, a real phone, iOS Text Size, VoiceOver/TalkBack.
- Backward Tab (last checked on cb6c2b0), the full matrix in WebKit, browser page zoom, live rotation.

Scripts and screenshots: `C:\Users\olena\AppData\Local\Temp\claude\s\609551724275\scratchpad\ux-final-be96` (`hold.cjs`, `hold2.cjs` and `flash.cjs` reproduce the blocker).

```json factory-verdict
{ "role": "reviewer:ux-accessibility-reviewer", "candidate_sha": "be96c74a094c40e46c797eb9883652959a3a2918", "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15", "verdict": "FAIL", "fingerprint": "held-enter-key-repeat-activates-successive-buttons", "summary": "Held Enter repeats button clicks: reset/repeat dialog flashes about 11-13 times a second (WCAG 2.3.1 area limit exceeded at 200% text), pause and reminder are undone within 0.6 s, a room bounces back to the station in normal mode. Fix: ignore repeated Enter keydown in Button. The T-917 to T-921 changes work." }
```
