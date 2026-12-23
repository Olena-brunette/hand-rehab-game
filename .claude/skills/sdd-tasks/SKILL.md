---
name: sdd-tasks
description: Break a feature's approved plan.md into tasks.md (task-planner agent) and check spec/plan/tasks consistency via /sdd-analyze. Run after /sdd-approve <id> plan.
argument-hint: "[NNN-slug]"
---

# /sdd-tasks

Feature: $ARGUMENTS, otherwise `specs/.active`.

1. **Gate:** `node .claude/hooks/check-approval.mjs <id> spec` and `… <id> plan` both print `OK`.
2. Brief `task-planner` to create `specs/<id>/tasks.md`.
3. Run the checks from the `sdd-analyze` skill (read `.claude/skills/sdd-analyze/SKILL.md` and follow its steps).
   Critical inconsistencies → back to `task-planner` or `architect`.
4. Set `status: tasks_ready` in `specs/features.json` and write the feature id to `specs/.active`.
5. Show the user a summary: phases, number of tasks, the MVP slice (US1). Next step: `/sdd-implement`.
6. Append an entry to `specs/progress.md`.
