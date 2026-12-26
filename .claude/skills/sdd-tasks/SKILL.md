---
name: sdd-tasks
description: Break a feature's plan.md into tasks.md (task-planner agent) and check spec/plan/tasks consistency via /sdd-analyze, before the design gate. Used by /factory-run.
argument-hint: "[NNN-slug]"
---

# /sdd-tasks

Feature: $ARGUMENTS, otherwise `specs/.active`.

1. **Precondition:** `spec.md` is clarified and `plan.md` exists with its reviews resolved.
2. Brief `task-planner` to create `specs/<id>/tasks.md`.
3. Run the checks from the `sdd-analyze` skill (read `.claude/skills/sdd-analyze/SKILL.md` and follow its steps).
   Critical inconsistencies → back to `task-planner` or `architect`.
4. Set `status: designed` in `specs/features.json`. Don't write `specs/.active`: `run.mjs start` does that after the design gate.
5. The design is ready for the owner: go to the design gate in `factory-run` (section B).
6. Append an entry to `specs/progress.md`.
