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
    .approvals.json        owner approvals: spec, plan (design gate), result (written only by approve.mjs)
    run.json               live run state (control plane only: run.mjs; gitignored)
    run-record.json        final run record, written when the owner accepts the result (tracked)
docs/adr/NNNN-slug.md      architecture decisions ← templates/adr.md
```

## Feature statuses (features.json → status)
Before a run (set by the Lead; `approved` only by the approve hook): `draft` → `clarified` → `designed` (spec, plan, tasks ready
for the owner) → `approved` (owner: `/sdd-approve <id> design`).
During a run the status mirrors `run.json` and is set **only** by `.claude/factory/run.mjs`:
`in_progress` (Builder) → `evidence_ready` (candidate SHA) → `verifying` (Judge PASS) → `reviewing` (Verifier PASS) →
`ready_for_owner` (all Reviewers PASS) → `done` (owner: `/sdd-approve <id> result`). Any FAIL → back to `in_progress` (attempt +1).
Off-path: `blocked`, `paused`, `cancelled`. `passes: true` is set by run.mjs from the Verifier's recorded verdict.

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
while a run exists, `status` and `passes` match the run (hand edits are rejected).

## Machine-readable verdicts
The Verifier's `verification.md` and every final review end with a fenced block that run.mjs parses:
````
```json factory-verdict
{ "role": "verifier", "candidate_sha": "<full SHA>", "spec_sha256": "<from run status>",
  "criteria": { "AC-1": "PASS", "AC-2": "MANUAL" }, "fingerprint": "<short normalized cause if FAIL>", "summary": "…" }
```
````
Verifier criterion values: `PASS`, `FAIL`, `BLOCKED`, `UNVERIFIED`, `MANUAL` (needs the owner with a real camera), `NOT_APPLICABLE`
(only if the spec allows). Reviewers: `{ "role": "reviewer:<agent-name>", "candidate_sha": "…", "verdict": "PASS|PASS_WITH_NOTES|FAIL|BLOCKED",
"fingerprint": "…", "summary": "…" }`. A verdict on another SHA is refused.

## Templates
- [templates/constitution.md](templates/constitution.md)
- [templates/spec.md](templates/spec.md)
- [templates/plan.md](templates/plan.md)
- [templates/tasks.md](templates/tasks.md)
- [templates/verification.md](templates/verification.md)
- [templates/adr.md](templates/adr.md)
