---
paths:
  - "specs/**"
  - "src/**"
  - "app/**"
  - "packages/**"
---

# Rehabilitation safety (applies to any stack)

The game is used by people with injuries and motor impairments. Game mechanics must not cause harm.
Specific numbers come from `specs/constitution.md` and `docs/knowledge/`, not from memory.

- **Individual calibration.** Target amplitudes and efforts are derived from the patient's measured range,
  not from a "norm". Calibration (or loading a saved one) is mandatory before play.
- **No pushing through pain.** Mechanics never reward going beyond the calibrated limit. No penalties or losing
  for a missed movement, no rushing timers, unless the method explicitly requires it.
- **Fatigue.** Session length limits and mandatory breaks are configurable. Pause is always available with a single action.
- **Stop signal.** Every screen has a visible way to stop the exercise. Stopping is not counted as a failure.
- **Gradual progression.** Difficulty changes smoothly, by the rules in the spec, without sudden jumps.
- **Compensatory movements.** If tracking can detect them, the game does not reward them.
- **Patient data** is personal medical data: local-only by default, never sent out,
  no third-party analytics. The camera is enabled only with explicit consent; video is never stored.
- **Input failure.** On loss of tracking or sensor the game pauses. Movements are never credited "by guess".
- Any deviation from these rules only through a user decision recorded in a spec, ADR or the constitution.
  Current project deviations (touch games without calibration, no session timers, compensatory movements not detected in v1)
  are listed in `specs/constitution.md` → "Deviations from .claude/rules/rehab-safety.md"; the constitution wins.
