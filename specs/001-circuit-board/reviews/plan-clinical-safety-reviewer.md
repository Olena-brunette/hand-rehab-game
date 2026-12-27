# Plan review — clinical-safety-reviewer — 2026-12-26
Verdict: FAIL (fingerprint: easeBoard-bypasses-000-ease-acceptance-rule)
- B1 contracts/game-module-ext.md easeBoard / EASE: frame-side check of every easeBoard result (same level, total ≤, visualPx ≥ and ≥ bound, tolPx ≥, mechanics ⊆, validateBoard OK); on failure fall back to the floor board (not a no-op, AC-15); add assertEaseBoardContract test.
- N1 "≤ 4 presses" vs tolerance 6→16: define the step list or relax the claim; fix the unit test.
- N2 easing must keep data-model bounds (rotating ≤ parts) and fit the field budget: clamp, run fit-reduce on eased params, include in the exhaustive test.
- N3 32–72 px bound, default 48: no safety concern; bounds 32/36 have no effect (smallest level size 40); tray hit area is visualPx only.
- N4 crossing wires: no physical risk, clarity is a UX question.
- N5 confirmed: caps, one new mechanic per step, exactly-once history, test-mode isolation, numbers labelled game parameters, button rotation.
- N6 state Плата's movementsOf (e.g. []) explicitly.
- Q1 after easing, the next level jumps back (e.g. 4 mechanics, 6 parts, 48 px at once) — conflicts with "no sudden jumps"; recommend stepping back up one easing depth per completed board. Lead: adopted as default, owner confirms at the gate.

# Re-review (plan v2) — clinical-safety-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES. B1, N1–N6 resolved; new decisions (bound 40…56, default 48, level 1/floor 72; obstacle cap 1; one harder step per level; skip/replace keep depth, reset clears) consistent, no new safety concern.
- N7 one step-up undoes a full press (may restore several parameters on one board); bounded, never harder than normal; optional: at most one mechanic back per board.
- N8 if the floor board itself fails validation the press is a logged no-op; ruled out by the exhaustive test.
- Q2 is 56 px enough as the highest lower-bound setting? Q3 multi-parameter step-up acceptable? (owner, at the gate)
