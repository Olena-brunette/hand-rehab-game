---
status: draft-template
version: 0.0.0
ratified: null
last_amended: null
---

# Hand Rehab Game Constitution

> Immutable principles. A plan or code that violates them is not accepted without an entry in "Complexity Tracking" and the user's consent.
> Each principle: statement (MUST/SHOULD), rationale and source `(src: …)`.

## I. Patient safety over game mechanics
<!-- calibration, limits, breaks, stop signal, no pushing through pain; numbers from docs/knowledge/clinical-constraints.md -->

## II. Clinical grounding
<!-- every exercise and its parameters have a source in .source-docs/; no source → a question, not an implementation -->

## III. Medical data privacy
<!-- where data is stored, what may be sent, camera consent -->

## IV. Accessibility
<!-- WCAG level, minimum target size, alternative input -->

## V. Test-first and verifiability
<!-- AC → test before implementation; e2e in a browser for passes:true; substitutable input -->

## VI. Simplicity
<!-- minimal dependencies, no features outside the spec -->

## VII. Performance and platforms
<!-- target browsers and devices, FPS, input latency — from technical-requirements -->

## Constraints and stack
<!-- filled in after the ADRs of feature 000-project-setup -->

## Amendment procedure
Changes go through /sdd-constitution: semver version (MAJOR — a principle removed or redefined,
MINOR — added, PATCH — clarification), a Changelog entry, an impact check on existing specs and plans.

## Changelog
