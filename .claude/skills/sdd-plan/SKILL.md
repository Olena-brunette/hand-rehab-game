---
name: sdd-plan
description: Get a technical plan for a feature with an approved spec - the architect agent writes plan.md, research.md, data-model.md, contracts/ and ADRs, followed by safety and UX reviews. Run after /sdd-approve <id> spec.
argument-hint: "[NNN-slug]"
---

# /sdd-plan

Feature: $ARGUMENTS, otherwise `specs/.active`.

1. **Gate.** `node .claude/hooks/check-approval.mjs <id> spec` must print `OK`. Otherwise stop and pass the reason to the user:
   the spec isn't approved or was changed after approval.
2. Brief `architect` for the plan. Inputs: spec, constitution, `docs/knowledge/technical-requirements.md`, `docs/adr/`, the code layout.
   For `000-project-setup` the architect also chooses the stack and prepares the project commands (see its instructions).
3. If the architect returned equally good options (stack, input method, storage), put the choice to the user via `AskUserQuestion`
   and pass the decision back to the architect for the ADR.
4. In parallel — reviews by `clinical-safety-reviewer`, `ux-accessibility-reviewer` and (for non-trivial architectures)
   a second opinion on risks from the `Plan` agent. Save reports to `specs/<id>/reviews/plan-*.md`. Blockers go back to the architect (up to 2 iterations).
5. Check yourself: every AC is in the traceability table, the Constitution Check is filled in, Complexity Tracking has no unjustified items.
6. Ask the user to read `plan.md` and run `/sdd-approve <id> plan`.
7. Append an entry to `specs/progress.md`.
