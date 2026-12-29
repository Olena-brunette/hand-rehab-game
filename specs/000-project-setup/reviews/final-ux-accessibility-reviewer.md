Verdict: **FAIL**

There is one blocking defect. When a storage notice is showing at 200% text on a phone, the game frame loses its content, including the pain/fatigue reminder and the focused button (AC-13, AC-12; WCAG 2.2 AA 1.4.4 and 2.4.7). The earlier blocking 4.1.3 finding **is fixed**. Everything else below is a note.

The defect is not one of the owner's deferred notes. The previous UX review did not test this combination, and neither do the e2e tests. T-908 only shortened the notice text and T-907 did not touch the shell or notice CSS, so it is probably older than this rework. I did not run the old SHA to confirm that.

**Candidate check:** HEAD is c1e38f4. `git diff --name-only 0f7cfdb` lists only `specs/` files, so the running code is the candidate. `spec_sha256` matches.

**Browser:** Claude in Chrome, my own tab, `http://localhost:5173/?input=sim`. I used real clicks and keys on the desktop layout. Phone sizes were a same-origin iframe with the root font size changed (32 px = 200%, the same method as the project's e2e), and there I drove the controls by script. Nothing was downloaded and the owner's window was not resized. Normal mode was not opened. Sim data was reset, the storage failure was set back to `none`, and my tabs were closed. Console (`error|warn`): clean.

## Issues

### [high, BLOCKING] Storage notice + 200% text on a phone: the frame's content and the safety reminder disappear
**Criteria**
- AC-13: "all text and controls still readable and usable without loss of content when text is enlarged to 200%".
- AC-12: controls fully visible and reachable; the reminder must fit or scroll so its button stays reachable.
- WCAG 1.4.4 Resize Text, and 2.4.7 Focus Visible.

**Steps:** `openCheckTask('plata')` → «Почати» → «Зрозуміло» → `simulateStorageFailure('write')` → «Зробити крок» → «Пауза».

**Observed, with the notice still showing**

| Size, text | State | Scrolling middle | What the patient gets |
|---|---|---|---|
| 390×844, 200% | paused + reminder | **0 px** of 894 | No title, no «Пауза», no «Відпочинь скільки потрібно.», no pain/fatigue text. Focus is on «Зрозуміло» with **0 px visible** |
| 390×844, 200% | active | **0 px** | The task and «Зробити крок» are not visible |
| 390×844, 200% | completed | **0 px** of 448 | «Чудова робота!…» is not visible; focus is on an invisible heading |
| 844×390, 200% | active | 10 px | «До станції» is at x 884–972 in an 844 px viewport, so it is **completely off-screen** and the shell does not scroll. «Почати з першого рівня» (682–868) is cut off, and the «Повторити» label spills out of its button |
| 844×390, 200% | paused + reminder | 10 px | «До станції» is at x 838–926, almost wholly off-screen. 10 px of «Зрозуміло» is visible |

**The test-mode marker is not the cause.** With it hidden, the middle is 29 px at 390×844, and at 844×390 «До станції» is still off-screen.

**Where it is fine**
- 100% text at 390×844 and 844×390: every control is in view.
- 125% (844×390) and 150% (both phone sizes): cramped but usable.
- 768×1024 and 1024×768 at 200%: the focused «Зрозуміло» is fully visible.

**Way out:** dismissing the notice restores the layout (middle 235 px and 98 px). But at 200% «Закрити повідомлення» is itself scrolled out of view inside the notice. A tired, low-vision player sees a warning, some buttons and no game. The reminder required by AC-5 and constitution I is hidden at the moment they pause.

**Reach today:** the frame opens only through the test-mode check task, because no room has a game yet. Every later game inherits it.

**Cause**
- `src/view/components/NoticeBanner.module.css`, `.banner { max-height: 30% }`: in portrait the notice, header and footer use the full height, and the middle row `minmax(0, 1fr)` shrinks to 0.
- `src/view/styles/global.css:134-155`: in short viewports the notice takes 2/5 of the width, and the frame's non-wrapping footer row (`GameFrame.module.css`, `@container (height < 15rem)`) no longer fits.

**Why tests missed it:** the four `notice:*` states are measured on the **station** only (`e2e/fixtures.ts`, `walkNotice`; `STATE_SET` at line 261).

**Suggested fix (small)**
- At large text, show a compact notice in the frame (icon, one short line and a visible dismiss button), or let it scroll with the middle instead of taking fixed space.
- Give the middle a minimum height of about one control plus a line.
- Let the footer wrap when the frame shares its width with the notice.
- Add e2e states for notice × active, pause + reminder and completed, at both phone sizes and 200%. Assert that the focused control is visible.

### [medium] Hiding the page while a dialog is open: the reminder is skipped by focus
See question 3 below. `src/view/frame/GameFrame.tsx:99-111`.

### [medium, for feature 001] The sticky message can fully hide a focused field control
See question 2 below. `GameFrame.module.css`, `.titleRow` and `.middle`.

### [medium, deferred by the owner, still present]
- At 200% on phones, even without a notice, focus on «Зрозуміло» scrolls the start of the reminder out of view. It can be scrolled back.
- The permanent yellow outline around «Почати з першого рівня» still looks like a focus ring. After a mouse click it is the only "ring" on the screen.

### [low]
- The focus outline is clipped on the heading and on the left of «Зробити крок» (question 4).
- Also deferred: the disabled «Зробити крок» in ready, completed and interrupted states, and controls that swap under the pointer.

## The five questions

**1. Status region: 4.1.3 is met; the earlier finding is fixed.**
- I watched one DOM node with a MutationObserver through the whole run. It stayed connected and kept `role="status"` through pause and resume.
- Its changes were «Готово: 1 з 3» → (pause and resume, no change) → «Готово: 2 з 3» → «Готово: 3 з 3» + «Чудова робота! Завдання виконано.». After «Наступний рівень» it read «Готово: 0 з 3».
- **Interrupted text: not a breach.** 4.1.3 covers messages that appear *without* a change of context. This text belongs to a newly opened screen: focus moves to the h1, and the level, progress and «Завдання чекає на тебе…» follow it directly in reading order. A screen reader may not speak it automatically, but the player reaches it by reading on. Linking it to the h1 with `aria-describedby` would be a cheap improvement.

**2. Wide layout, scrolled: it covers content, but there is no violation in this build.**
- At 844×390 / 100% the message stays pinned under the title (y 40–62). The covered strip grows from 28 px to 50 px. The background is opaque and the text stays readable.
- The real check task does not scroll there, so I added 30 probe buttons, 44 px high, to test it. Moving focus upwards, 5 of the 30 were completely hidden under the strip when focused.
- Today the field control is disabled in completed and interrupted states, so nothing focusable can be hidden. A game with focusable field content in those states would fail 2.4.11.
- Fix: add `scroll-padding-top` to `.middle` equal to the strip height, or make only the title row sticky.

**3. Page hidden while a dialog is open: focus goes to «Продовжити». Not blocking.**
- Tested with both dialogs, using an emulated `visibilitychange`. The task pauses, the dialog stays open with focus inside, and the reminder opens behind it.
- On closing (Escape for reset, the cancel button for repeat), focus lands on «Продовжити» with a visible ring, while the reminder is open and unfocused.
- AC-17 does not settle this case. Focus must stay in the dialog until it closes, and the control that opened it has been removed or replaced. The approved contract names «Продовжити» as the fallback (`contracts/game-module.md`, "Focus restore"), and the code follows it.
- It is still unkind: a screen-reader user is not told about the reminder, and Enter resumes straight past it.
- Fix: if the reminder is open when a dialog closes and the opener is gone, focus «Зрозуміло».

**4. Clipped heading outline: passes 2.4.7 and 2.4.11.**
- The right and bottom edges are clearly visible, at 100% and 200%. This happens in the wide layout too, not only the stacked one.
- The heading is not a control, and it is not covered by other content.
- Fix: a small inner padding on `.middle`, or a negative `outline-offset` for the title.

**5. New wording and pause line: good, except in the blocking case.**
- «Не скидати» is clear, and it is the focused, primary-styled choice. At 390×844 / 200% it wraps onto two lines and «Скинути рівень» needs scrolling inside the dialog. At 844×390 / 200% both buttons are visible.
- «Не вдалося зберегти останні зміни. Гра триває, збереження буде повторено.» is plain and calm. It fits at 100%.
- «Відпочинь скільки потрібно.» is fully visible at 100% on both phone sizes. At 200% it is scrolled away while the reminder is focused, and visible after «Зрозуміло». With a notice showing at 200% it is not visible while the reminder is open.

## Strengths
- Completion is warm, given as text, and now announced in a stable live region.
- Pause takes one action, progress is kept, and leaving carries no penalty or blaming words.
- A real triple click on «Наступний рівень» raised the level by exactly one, with one history entry.
- Without a notice, the frame at both phone sizes (100% and 200%) had no button under 44×44, no horizontal scroll, and no overlap between visible controls. Station, history, settings and room were also clean at 390×844 / 100%.
- Reduced motion switches transitions off.

## What I walked
| Scenario | Result |
|---|---|
| Station, keyboard focus | PASS |
| Start → reminder → step → pause → resume → complete → next level | PASS |
| Leave mid-task → station → return (interrupted) | PASS |
| Reset and repeat dialogs, page hidden while open | PASS with note |
| Frame at 390×844 and 844×390, 100% and 200%, no notice | PASS with notes |
| Frame + notice, 100% text | PASS |
| Frame + notice, 200% text on phones | **FAIL** |
| Station, history, settings, room at 390×844 / 100% | PASS |
| Reduced motion toggle | PASS |

## Not checked
- Normal mode, browser Back and reload in this session (the Verifier covers them).
- Station, history, settings and room at 844×390 and at 200%: the script ran, but its output was cut off, so I claim no result.
- The other three notice kinds inside the frame. They use the same banner, and «Не вдається зберігати поступ…» is longer.
- 1440×900. Contrast was not re-measured, and the colour tokens did not change.
- A real page hide; it was emulated.

## Needs a human
- VoiceOver or TalkBack: are completion and progress spoken, and what is heard on returning to an interrupted task?
- A real phone with large system text: the blocking case after the fix, and touch.
- Rotation with a dialog open, and safe areas (AC-12 MANUAL).

```json factory-verdict
{ "role": "reviewer:ux-accessibility-reviewer", "candidate_sha": "0f7cfdbd2acba341845337cd480ec576294e623f", "verdict": "FAIL",
  "fingerprint": "ac-13-wcag-1.4.4-frame-content-lost-with-storage-notice-at-200-percent-text-on-phone", "summary": "With a storage notice showing at 200% text, the game frame loses its content on phones: at 390x844 the middle is 0 px, so the pain/fatigue reminder, task, completion text and focused button are invisible; at 844x390 «До станції» is off-screen (AC-13, AC-12, WCAG 1.4.4, 2.4.7). The earlier 4.1.3 finding is fixed; other findings are non-blocking notes" }
```
