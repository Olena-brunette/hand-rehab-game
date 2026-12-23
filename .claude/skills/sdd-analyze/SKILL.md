---
name: sdd-analyze
description: Read-only. Consistency check of a feature's artifacts - spec, plan, tasks, constitution and features.json - AC coverage by tests and tasks, contradictions, duplication, constitution violations, vague wording. Run before /sdd-implement or when you suspect drift.
argument-hint: "[NNN-slug]"
allowed-tools: Read, Glob, Grep
---

# /sdd-analyze

Feature: $ARGUMENTS, otherwise `specs/.active`. Change nothing; report only.

Check and output a findings table `ID | Category | Where | Severity (CRITICAL/HIGH/MEDIUM/LOW) | What | Recommendation`:

1. **Coverage:** every AC in the spec → is in the plan's traceability table → has a test task and an implementation task in tasks.
   Every task references at least one AC or is Setup/Foundational/Polish.
2. **Sync:** the ACs in `specs/features.json` match the ACs in the spec (id and text).
3. **Constitution:** the plan doesn't violate principles. A violation without Complexity Tracking is CRITICAL.
4. **Safety:** edge cases (pause, stop, input loss, session limit) are in the spec, the plan and the tasks.
5. **Ambiguity:** vague words without metrics ("fast", "convenient", "smooth"), leftover `[NEEDS CLARIFICATION]`, TODOs.
6. **Contradictions and duplicates** across artifacts and with other features.
7. **Task order:** tests before implementation, `[P]` tasks don't touch the same files.

At the end: the number of CRITICAL and HIGH findings and a verdict: "ready to implement" or "needs fixing: …".
