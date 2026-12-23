---
name: sdd-implement
description: Implement the active feature's tasks from tasks.md one at a time (or [P] groups in parallel) - test-engineer writes a red test, implementer makes it green, code-reviewer checks, then tick, progress and commit. Run after /sdd-tasks.
argument-hint: "[T-NNN | phase | all — defaults to the next phase]"
---

# /sdd-implement

Feature: from `specs/.active`. Scope: $ARGUMENTS (default — the next unfinished phase).

## Before starting
1. The feature status is `tasks_ready` or `in_progress` (the code gate checks this too). Set `in_progress`.
2. Make sure the working tree is clean (`git status`). If not, ask the user what to do with the foreign changes.
3. If the project already builds, run the quick check from "Project commands" in `CLAUDE.md`. A broken baseline gets fixed first.

## Task loop (in tasks.md order)
For each next unfinished task `T-NNN` (a group of adjacent `[P]` tasks can be launched in one message):
1. **Test task** → brief `test-engineer`. Accept the result only if the output shows the test failing for the right reason.
2. **Implementation task** → brief `implementer` (one task per instance). Accept only if the output shows the task's tests
   and the quick check green.
3. At the end of a phase (or after a risky task), brief `code-reviewer` on the phase diff.
   `REQUEST_CHANGES` with major issues → fix tasks for `implementer`.
4. **Browser smoke check** (if the phase changes something visible and `devServer.command` is set): start the dev server in the background
   and walk the phase's main scenario in Chrome yourself using the `browser-check` skill (5–10 actions, console free of errors).
   Nothing works → a fix task for `implementer`. Claude in Chrome unavailable → note it in progress and move on:
   the full live check happens in `/sdd-verify`.
5. Make sure the tasks are ticked `[x]` in tasks.md. Append an entry to `specs/progress.md`.
6. Offer a commit for the phase (`feat(<id>): <phase> (T-0xx..T-0yy)`). Commit only once the user agrees.

## Stops
- An agent failed a task twice → stop and describe the problem to the user.
- A task requires changing the spec or plan → stop: the change goes through `/sdd-specify` or `/sdd-plan` with a fresh approval.
- The session context is nearly full → finish the current task, write a detailed progress.md entry (what's next) and suggest `/clear`.
  The session-start hook will restore the state.

## After the last phase
Set `status: verifying` and move on to `/sdd-verify`.
