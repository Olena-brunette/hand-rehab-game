---
name: sdd-approve
description: The owner gate. /sdd-approve <id> design approves spec and plan together and starts the autonomous run; /sdd-approve <id> result accepts the exact candidate SHA and merges feat/<id> into main locally. The approval itself is written by the UserPromptSubmit hook; this skill only confirms it and continues.
argument-hint: "<NNN-slug> <design|spec|plan|result> [--revoke]"
disable-model-invocation: true
---

# /sdd-approve $ARGUMENTS

The `approve.mjs` hook has already recorded (or rejected) the approval: its `[approve-hook] …` message is in this turn's context.
You **do not** write `.approvals.json` and do not run `approve.mjs` yourself: settings forbid it.

1. Find the `[approve-hook]` message.
   - "Approval NOT recorded: …" → explain the reason to the owner in Ukrainian and what to do. Stop.
   - No message → the hook didn't fire. Ask the owner to run `! node .claude/hooks/approve.mjs <id> <stage>`. Stop.
2. Append an entry to `specs/progress.md`.
3. Continue by stage:
   - **design** (or both `spec` and `plan` now approved) → tell the owner in one line that she can leave, then continue with
     `.claude/skills/factory-run/SKILL.md` from section C (start the run) and keep going to READY_FOR_OWNER or BLOCKED.
   - **spec** or **plan** alone → say which half is still missing (`/sdd-approve <id> design` approves both).
   - **result** → the run is `done`. On `feat/<id>`: `git add specs/<id> specs/features.json && git commit -m "chore(<id>): run record"`,
     then `git switch main && git merge --no-ff feat/<id> -m "merge(<id>): <title>"` (the git guard allows only the approved SHA).
     Show the owner: what the game can do now, how to try it, the manual checklist items she confirmed by accepting. Never push.
   - **--revoke** → explain what is blocked now.
