---
name: sdd-plan
description: Get a technical plan for a clarified spec (no NEEDS CLARIFICATION markers) - the architect agent writes plan.md, research.md, data-model.md, contracts/ and ADRs, followed by safety and UX reviews. Spec and plan are then approved together at the design gate. Used by /factory-run.
argument-hint: "[NNN-slug]"
---

# /sdd-plan

Feature: $ARGUMENTS, otherwise `specs/.active`.

1. **Precondition.** `specs/<id>/spec.md` has no `[NEEDS CLARIFICATION]` markers and the feature is `clarified`.
   The spec is not approved yet: the owner approves spec and plan together (`/sdd-approve <id> design`).
2. Brief `architect` for the plan. Inputs: spec, constitution, `docs/knowledge/technical-requirements.md`, `docs/adr/`, the code layout.
   For `000-project-setup` the architect also chooses the stack and prepares the project commands (see its instructions).
3. If the architect returned equally good options (stack, input method, storage), put the choice to the owner via `AskUserQuestion`
   now (before the design gate) and pass the decision back to the architect for the ADR.
4. In parallel — reviews by `clinical-safety-reviewer`, `ux-accessibility-reviewer` and (for non-trivial architectures)
   a second opinion on risks from the `Plan` agent. Save reports to `specs/<id>/reviews/plan-*.md`. Blockers go back to the architect (up to 2 iterations).
5. Check yourself: every AC is in the traceability table, the Constitution Check is filled in, Complexity Tracking has no unjustified items.
6. Continue with `/sdd-tasks` (the owner sees spec, plan and tasks together at the design gate).
7. Append an entry to `specs/progress.md`.
