# Plan review — ux-accessibility-reviewer — 2026-12-26
Verdict: FAIL (field-budget derivation; fixable before the gate)
- [high] research.md field budgets ignore the 000 fixed footer and safe areas: portrait middle ≈ 640 px vs needed 750 → scrolling between part pick and ↺/↻ with touch-action:none over the field. Landscape control column (never scrolls) cannot hold all controls + legend + picture in ≈ 350 px. Derive budgets from the real 000 chrome + insets; move picture and key legend out of the panel (reminder or collapsible block); e2e asserts field and rotate buttons visible together without scrolling.
- [high] layout rule: 000 goes side by side at container ≥ 620 px, 001 uses viewport orientation — disagree at 768×1024. Frame chrome and game must follow one rule.
- [medium] fit-reduce at default 48 already triggers at levels 5 and 10; run paramsFor at the default and print the real table.
- [medium] drops in the 8 px gap → snap to the nearest target within half the gap, not back to the tray.
- [medium] crossing wires: offset lanes per wire, bridge hop at crossings, stroke ≥ 3 px, matching letter «А»/«Б» on contact and socket.
- [medium] focus after near-slot move (follow the part), after a wire connects, when the next step is a wire/ordered step; focus({preventScroll}) and move focus only after keyboard input.
- [low] live region: announce lock success («Встановлено, 2 з 5»); clear-then-set for repeated notes; «Поверни деталь» names the buttons; Q/E also Й/У.
Strengths: no long-press/double-tap; tap/drag/keyboard → same actions; button rotation, gesture opt-in; hit area ≥ tolerance with 8 px gap; level-1 ≥ 72 px; neutral notes; reduced motion instant; no conflict with 000 Back, reminder, focus fallback.

# Re-review (plan v2) — ux-accessibility-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES. All earlier FAIL items resolved.
- [medium] progress sits below the field slot (game-module-ext.md Frame layout; 000 contract) but the budgets leave 5 px → «2 з 5» below the fold. Put it on the title or strip row, or budget a 22 px row; include progress in the e2e visibility check.
- [medium] portrait strip row: note shares 52 px with ↺ ↻ ↶ (~190 px, ~2 lines); longest notes need 3. Give the note its own line or e2e-check the longest note fits.
- [medium] 000 does not pin control column width (240 px), footer (3 rows / 164 px) or header (60 px); with 5–6 px spare, pin these in the 000 frame contract.
- [low] at 200% text the field scrolls; state that the strip stays next to the tray.
