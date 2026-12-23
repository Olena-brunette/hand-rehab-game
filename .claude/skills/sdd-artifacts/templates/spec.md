---
feature: NNN-slug
title: <title>
version: 1
created: YYYY-MM-DD
---

# Spec: <title>

> WHAT and WHY. No technologies, libraries, files, APIs.

## Context and goal
<Which rehabilitation problem the feature solves, for whom, how the benefit is measured. (src: …)>

## Users
<Roles from docs/knowledge/users.md affected by the feature.>

## User scenarios

### US1 — <title> (P1)
<Scenario in plain language.>
**Why P1:** …
**How to verify independently:** …

**Acceptance criteria:**
- **AC-1:** When <event>[, if <condition>], the system shall <observable result>. (src: …)
- **AC-2:** …

### US2 — <title> (P2)
…

## Edge cases
- What happens on loss of tracking or input?
- When the calibrated range is exceeded?
- When the user interrupts the exercise?

## Patient safety
<Limits, breaks, stop signal, response to signs of fatigue or pain — with source references.>

## Functional requirements
- **FR-1:** The system shall … (→ AC-1)

## Data and privacy
<What patient data appears and where it must stay — at the requirements level.>

## Success criteria (measurable, technology-free)
- **SC-1:** …

## Out of scope
- …

## Open questions
- [NEEDS CLARIFICATION: …]

## Acceptance for features.json
```json
[
  { "id": "AC-1", "text": "…", "passes": false }
]
```

## Changelog
