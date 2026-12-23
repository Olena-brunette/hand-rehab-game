---
name: sdd-constitution
description: Create or amend specs/constitution.md - the immutable project principles (patient safety, clinical grounding, privacy, accessibility, test-first, simplicity, performance) based on docs/knowledge/ and the user's decisions. Run after /sdd-ingest or when a principle needs to change.
argument-hint: "[what to change — empty for initial creation]"
disable-model-invocation: true
---

# /sdd-constitution

1. Read `docs/knowledge/*` (especially `clinical-constraints.md`, `technical-requirements.md`, `decisions.md`)
   and the current `specs/constitution.md`.
2. **Initial creation** (the file has `status: draft-template`): take the template `.claude/skills/sdd-artifacts/templates/constitution.md`
   and fill each section with concrete, checkable rules (MUST/SHOULD) with sources `(src: …)`.
   Numbers (session limits, target sizes, FPS) come only from sources or from the user.
   If a section can't be filled, ask the user via `AskUserQuestion` rather than inventing.
3. **Amendment** ($ARGUMENTS): make the change, bump the version per semver, add a Changelog entry and check the impact:
   which `specs/*/spec.md` and `plan.md` now contradict the constitution. List them.
4. Set `status: ratified`, and `ratified` or `last_amended` to today's date.
5. Send the draft to `clinical-safety-reviewer`. Fix blockers; pass questions on to the user.
6. Show the user the result (one line per principle) and ask for confirmation. The constitution takes effect once confirmed.
7. Append an entry to `specs/progress.md`. Next step: `/sdd-specify 000-project-setup` (project skeleton) or the first feature.
