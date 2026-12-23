---
name: sdd-status
description: Show the project's SDD state - documents, constitution, features and their statuses, approvals, task and AC progress, blockers, the recommended next step. Run when it's unclear what to do next or the user asks about progress.
allowed-tools: Read, Glob, Grep, Bash(git status *), Bash(git log *), Bash(find *), Bash(ls *)
---

# /sdd-status

Change nothing. Collect and show compactly:

1. `.source-docs/`: number of documents; whether `docs/knowledge/index.md` exists and covers all of them.
2. Constitution: status, version, date.
3. Feature table from `specs/features.json`: `id | status | spec ✔/— | plan ✔/— | tasks x/y | AC passes x/y`.
   Approvals from `specs/<id>/.approvals.json`, tasks by counting `- [x]` and `- [ ]` in tasks.md.
4. The active feature and its next 3 open tasks.
5. Blockers: open `[NEEDS CLARIFICATION]`, questions in `docs/knowledge/open-questions.md`, FAILs in the latest reviews,
   uncommitted changes.
6. **Next step**: one concrete command (`/sdd-…`) and why.
