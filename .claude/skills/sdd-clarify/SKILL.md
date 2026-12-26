---
name: sdd-clarify
description: Resolve ambiguities in spec.md - collect [NEEDS CLARIFICATION] markers and gaps, ask the user up to 5 prioritized multiple-choice questions and fold the answers into the spec. Run after /sdd-specify or when the spec has open questions.
argument-hint: "[NNN-slug — defaults to the active or latest feature]"
---

# /sdd-clarify

Feature: $ARGUMENTS, otherwise `specs/.active`, otherwise the latest feature in `draft` status.

1. Read `specs/<id>/spec.md`. Collect every `[NEEDS CLARIFICATION: …]`, plus gaps from this checklist:
   who the user is; which movement and with what parameters; what counts as a successful repetition; what happens on error,
   pause and input loss; where the data lives; whether there are measurable success criteria.
2. Prioritize by impact on safety and architecture. Keep at most 5 questions.
3. Ask them via `AskUserQuestion` (up to 4 at a time). Each question has 2–4 concrete options, with the recommended one
   first, marked "(Recommended)", and a rationale from `docs/knowledge/`.
4. Brief `spec-writer` to fold in the answers: replace markers with specifics, extend the ACs and add a
   "Clarifications / YYYY-MM-DD" section with the questions and answers. Answer source: `(src: user, YYYY-MM-DD)`.
5. Update `acceptance` in `specs/features.json` if the ACs changed (allowed before spec approval).
6. No markers left → `status: clarified`, continue with `/sdd-plan` (approval of spec and plan happens together at the design gate).
   The owner writes in Ukrainian: ask in Ukrainian, record the answers in English.
   Markers remain → repeat (at most 2 times, then discuss with the user whether to split the feature).
