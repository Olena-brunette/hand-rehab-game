---
feature: NNN-slug
plan_version: 1
---

# Tasks: <title>

Format: `- [ ] T-NNN [P?] [USn?] <action> — files: … — AC: … — check: …`
`[P]` — can run in parallel (different files, no dependency on unfinished tasks).

## Phase 1: Setup
- [ ] T-001 …

## Phase 2: Foundational (blocks all scenarios)
- [ ] T-010 …

## Phase 3: US1 — <title> (P1) — MVP
Slice check: <how to show that US1 works on its own>
- [ ] T-020 [P] [US1] Test: … — files: … — AC: AC-1 — check: <command> (expected FAIL)
- [ ] T-021 [US1] Implementation: … — files: … — AC: AC-1 — check: <command> (expected PASS)
- [ ] T-022 [US1] e2e: … — AC: AC-1, AC-2 — check: …

## Phase 4: US2 — <title> (P2)
- [ ] …

## Phase N: Polish
- [ ] …

## AC coverage
| AC | Tasks |
|---|---|
| AC-1 | T-020, T-021, T-022 |

## Dependencies
<Which phases and tasks block which.>
