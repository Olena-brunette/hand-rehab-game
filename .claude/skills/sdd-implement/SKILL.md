---
name: sdd-implement
description: Builder stage of a factory run - implement the open tasks of the active feature's tasks.md one at a time on feat/<id> (test-engineer red test → implementer green + commit), then submit the candidate SHA. Used by /factory-run in run state in_progress.
argument-hint: "[T-NNN — defaults to the next open task]"
---

# /sdd-implement (Builder stage)

Feature: `specs/.active`. Precondition: `node .claude/factory/run.mjs status` shows `in_progress` and no required helper round.
The code gate allows code edits only in this state and only on `feat/<id>`.

## Task loop (strictly in tasks.md order, one writer at a time)
`[P]` marks are informational: tasks run sequentially, the branch has a single writer (04-roles-and-workflows.md).
For the next open task `T-NNN`:
1. **Test task** → brief `test-engineer`. Accept only if its output shows the test failing for the right reason.
2. **Implementation task** → brief `implementer` (one task per instance). It makes the tests green, runs the quick check
   (`verify.command` / "Project commands" in `CLAUDE.md`), ticks the task and **commits** it on `feat/<id>`:
   `feat(<id>): T-NNN <summary>`. Accept only with the check output and the commit SHA in its reply (`git log -1` to confirm).
3. Fix tasks after rework (`T-9xx`) go through the same two steps.
4. Before waiting for a background agent: `node .claude/factory/run.mjs wait <id> --for "<agent> T-NNN"`.

## Stops (no questions to the owner: block)
- An agent failed the same task twice → `run.mjs block <id> --reason "T-NNN: <what failed twice, evidence>"`.
- A task needs a spec or plan change, a new dependency outside the plan or a clinical decision → `run.mjs block` with the reason.
- Context nearly full → finish the current task, write a detailed `specs/progress.md` entry, and continue after compaction:
  the session-start hook restores the run state.

## When no task is open
`node .claude/factory/run.mjs candidate <id>` — records HEAD as the candidate SHA (refused if code is uncommitted or tasks are open).
Then the Judge: `node .claude/factory/run.mjs judge <id>`.
