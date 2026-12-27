# Plan review — clinical-safety-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES. Blockers: none.
- N1 contracts/game-module.md: state "disabled movements are never generated" in generate/validate; shared generator contract test also runs with settings that disable movements.
- N2 ease.apply: enforce and test that eased settings are never harder than before (not only level <= current).
- N3 reminder focus trap: «Назад» must stay one action away for keyboard users (AC-5, AC-16) — UX to confirm.
- N4 data-model.md: the original bad record stays, or is replaced only after the quarantine copy is saved and the notice shown (AC-10).
- N5 lifecycle LEAVE: define leaving an unstarted ready task and a completed one.
- Q1 pain/fatigue stop criteria: already decided by the owner — D-06 calm number-free reminder (Lead note).
