---
name: sdd-approve
description: The SDD human gate - the user approves a feature's spec or plan. The approval itself is written by the UserPromptSubmit hook into specs/<id>/.approvals.json; this skill only confirms it and advances the feature status.
argument-hint: "<NNN-slug> <spec|plan> [--revoke]"
disable-model-invocation: true
---

# /sdd-approve $ARGUMENTS

The `approve.mjs` hook has already recorded (or rejected) the approval: its `[approve-hook] …` message is in this turn's context.
You **do not** write `.approvals.json` and do not run `approve.mjs` yourself: settings forbid it.

1. Find the `[approve-hook]` message.
   - "Approval NOT recorded: …" → explain the reason to the user (for example, `[NEEDS CLARIFICATION]` markers remain) and what to do.
   - No message → the hook didn't fire. Ask the user to run it by hand: `! node .claude/hooks/approve.mjs <id> <spec|plan>`.
2. Read `specs/<id>/.approvals.json` and confirm the entry is there.
3. Update the status in `specs/features.json`:
   - `spec` → `specified`, next step `/sdd-plan <id>`;
   - `plan` → `planned`, next step `/sdd-tasks <id>`;
   - `--revoke` → restore the previous status and explain what is now blocked.
4. Append an entry to `specs/progress.md`.
