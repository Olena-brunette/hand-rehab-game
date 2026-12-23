---
name: sdd-artifacts
description: Templates and formats of this project's SDD artifacts - constitution, spec, plan, tasks, verification, ADR, the specs/features.json registry and feature statuses. Use when creating or checking any file in specs/ or docs/adr/.
user-invocable: false
---

# SDD artifacts

## Layout
```
specs/
  constitution.md          project principles (changed only via /sdd-constitution)
  features.json            feature registry, statuses and acceptance criteria (JSON: agents corrupt it less)
  progress.md              session log, append-only
  .active                  id of the current feature (one line)
  NNN-slug/
    spec.md                WHAT and WHY         ← templates/spec.md
    plan.md                HOW                  ← templates/plan.md
    research.md, data-model.md, contracts/
    tasks.md               tasks T-NNN          ← templates/tasks.md
    verification.md        acceptance per AC    ← templates/verification.md
    reviews/               reviewer reports (saved by the orchestrator)
    evidence/              acceptance screenshots, GIFs and logs
    .approvals.json        human approvals (written only by approve.mjs)
docs/adr/NNNN-slug.md      architecture decisions ← templates/adr.md
```

## Feature statuses (features.json → status)
`draft` → `clarified` → `specified` (spec approved) → `planned` (plan approved) → `tasks_ready` → `in_progress` →
`verifying` → `done`. Separately: `blocked` (with the reason in `notes`). Going back is allowed; going forward only in order.

## features.json format
```json
{
  "features": [
    {
      "id": "001-calibration",
      "title": "Range-of-motion calibration",
      "status": "draft",
      "priority": 1,
      "dependsOn": ["000-project-setup"],
      "acceptance": [
        { "id": "AC-1", "text": "When …, the system shall …", "passes": false }
      ],
      "notes": ""
    }
  ]
}
```
Rules (enforced by the features-guard hook): features and ACs are never removed; AC text doesn't change after spec approval;
`passes: true` only when `verification.md` exists.

## Templates
- [templates/constitution.md](templates/constitution.md)
- [templates/spec.md](templates/spec.md)
- [templates/plan.md](templates/plan.md)
- [templates/tasks.md](templates/tasks.md)
- [templates/verification.md](templates/verification.md)
- [templates/adr.md](templates/adr.md)
