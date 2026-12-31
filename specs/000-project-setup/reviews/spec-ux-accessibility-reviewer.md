# Spec review — ux-accessibility-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES (spec only, no build).
- [medium] AC-2: add a start/continue button on the station («Почати ремонт» per Appendix A): resume last active task or open the first room.
- [medium] AC-2/AC-3: room cards show a text label «Ремонтується» (not colour); AC-3 wording encouraging, focus on «Назад»; zero progress in words, not "0%".
- [medium] AC-4: define «Повторити» mid-task (confirm before discarding progress, or hide mid-task).
- [medium] AC-8: reset confirmation names the game and says "рівень стане 1, історію збережено"; verb labels, initial focus on Cancel, Escape/outside tap cancels; reset control visually apart from pause.
- [medium] AC-13: spacing between targets, WCAG 2.2 AA contrast, minimum text size, text zoom/iOS text size; focus into/out of dialogs, focus to heading on screen change, text names for icon controls; no drag/long-press/double-tap/hold required.
- [medium] AC-12: safe-area insets (844×390); reminder and dialogs fit or scroll at 390 px height.
- [medium] one-handed phone: bottom exit «До станції» in addition to top «Назад».
- [medium] AC-7: hiding the app pauses and keeps in-task progress (resolve ambiguity).
- [low] AC-10: plain-language, dismissible, non-repeating notice with icon + text.
- [low] AC-5: reminder closes with one large button, never stacks over pause controls.
- [low] AC-6: warm completion feedback, also as text under reduced motion.
Strengths: no timers/streaks/failure states; reset keeps history; double-tap protection; honest in-development rooms; five viewports explicit.
