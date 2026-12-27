# Spec review — clinical-safety-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES. Blockers: none.
- N1 minimise → paused (not interrupted); unify Edge cases and AC-7 (SW#2, constitution I).
- N2 reload restores the active task WITH its in-task progress (SW#4, SW#7 item 5).
- N3 the game contract (FR-11) must let each game offer skip and easing (constitution I).
- N4 pause screen: resume, «Назад», «Почати з першого рівня», each one action away.
- N5 repair progress never decreases on reset/easing; state it in AC-2/AC-8.
- N6 test-mode completions never enter history or repair progress; the test-mode switch is never persisted.
- N7 the pain/fatigue reminder never covers or disables «Назад».
- N8 no invented numbers; storage non-destructive; privacy fine; A-1, A-4, A-5 acceptable.
- Q1 repair progress: count tasks (volume) or levels/rooms reached? Q2 reminder: acknowledge each start or only visible?
