---
name: sdd-specify
description: Start a new feature - create specs/NNN-slug/, register it in specs/features.json and get spec.md (WHAT and WHY, acceptance criteria AC-N) from the spec-writer agent with clinical review. Run when the user describes a new game capability.
argument-hint: "<feature description or NNN-slug>"
---

# /sdd-specify

Input: $ARGUMENTS (feature description). If empty, ask the user what they want to build.

1. **Preconditions.** `specs/constitution.md` is ratified (not `draft-template`). The exception is `000-project-setup`,
   but even it needs the knowledge base. If not met, say which step comes first.
2. **ID.** The next free number in `specs/features.json` + a short lowercase slug (`001-calibration`).
   The project skeleton is always `000-project-setup`.
3. **Size.** If the description covers several independent capabilities, suggest splitting it into features. Don't silently start a big feature.
4. Create `specs/<id>/` and an entry in `specs/features.json` (`status: draft`, empty `acceptance`).
5. Brief `spec-writer` to write `specs/<id>/spec.md`. Inputs: the user's description verbatim, the constitution, the relevant
   `docs/knowledge/` files, neighboring specs.
6. In parallel (one message), brief `clinical-safety-reviewer` and `ux-accessibility-reviewer` to review it. Save their reports
   to `specs/<id>/reviews/spec-<reviewer>.md`. Send blockers back to `spec-writer` (at most 2 iterations,
   then to the user).
7. Copy the "Acceptance for features.json" block from the spec into `specs/features.json`.
8. If there are `[NEEDS CLARIFICATION]` markers, go to `/sdd-clarify` right away. If not, set `status: clarified` and continue with `/sdd-plan`
   (the owner approves spec and plan together at the design gate).
9. Append an entry to `specs/progress.md`.

You don't write spec.md yourself — `spec-writer` does. You coordinate and check that the template is followed.
