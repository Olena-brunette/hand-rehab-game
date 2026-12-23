# Hand Rehab Game

A browser game for hand and finger rehabilitation. Built in Claude Code using Spec-Driven Development:
an orchestrator (the main session) plus specialized subagents.

## Quick start
1. Put the documentation into `.source-docs/` (the folder is hidden: in Explorer, enable "Hidden items").
2. Open Claude Code in this folder: `cd D:\hand-rehab-game` → `claude`.
3. Run, in order:
   ```
   /sdd-ingest                         digest the documents → docs/knowledge/
   /sdd-constitution                   project principles → specs/constitution.md
   /sdd-feature project skeleton       000-project-setup: stack choice, commands, tests
   /sdd-approve 000-project-setup spec ← you read the spec and approve it
   /sdd-feature 000-project-setup      continue: plan
   /sdd-approve 000-project-setup plan ← you approve the plan
   /sdd-feature 000-project-setup      tasks → implementation → acceptance
   ```
4. At any time: `/sdd-status`.

How the harness works: [docs/harness.md](docs/harness.md).
