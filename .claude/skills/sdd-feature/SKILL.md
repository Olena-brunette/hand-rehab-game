---
name: sdd-feature
description: Take a feature through the whole SDD cycle (specify → clarify → plan → tasks → implement → verify), stopping at human decisions. Run when the user wants to "build a feature end to end".
argument-hint: "<feature description or NNN-slug to continue>"
disable-model-invocation: true
---

# /sdd-feature $ARGUMENTS

You take the feature from idea to acceptance. At each stage run the matching skill: read its `SKILL.md` in
`.claude/skills/<name>/` and follow it.

1. Determine where the feature stands (`specs/features.json`, `.approvals.json`). If it's new, start at step 2; otherwise continue from the right step.
2. `sdd-specify` → `sdd-clarify` until no markers remain.
3. **STOP — human decision.** Ask the user to read the spec and run `/sdd-approve <id> spec`. Don't go further.
   You continue when the user comes back with the approval and calls `/sdd-feature <id>` again.
4. `sdd-plan`.
5. **STOP — human decision:** `/sdd-approve <id> plan`.
6. `sdd-tasks` (includes `sdd-analyze`).
7. `sdd-implement`, phase by phase. After each phase — a short report to the user and a commit offer.
8. `sdd-verify`. If the verdict is REJECT, go back to step 7 with fix tasks (at most 2 rounds, then to the user).
9. Summary for the user: what was done, how to try it, what's left in the backlog.

Never bypass the gates: hooks block code without approvals, and only a human can grant an approval.
