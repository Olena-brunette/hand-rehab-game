# Hand Rehab Game

A browser game for hand and finger rehabilitation. Built in Claude Code as an agent factory: a Lead (the main session),
specialized subagents (Builder, Verifier, Reviewers, Helpers) and a deterministic Judge, driven by a run state machine.

## Quick start
1. Put the customer documentation into `.source-docs/` (the folder is hidden: in Explorer, enable "Hidden items").
2. Open Claude Code in this folder: `cd D:\pet\hand-rehab-game` → `claude` (auto mode recommended for unattended runs).
3. Once:
   ```
   /sdd-ingest                         digest the documents → docs/knowledge/
   /sdd-constitution                   project principles → specs/constitution.md
   ```
4. For every feature (the first one is the project skeleton, `000-project-setup`):
   ```
   /factory-run project skeleton       Lead drafts spec, plan, tasks (asks clarifying questions right away)
   /sdd-approve 000-project-setup design   ← you approve spec + plan, then you can leave
                                       … Builder → Judge → Verifier → Reviewers run on their own …
   /sdd-approve 000-project-setup result   ← you accept the exact result; it is merged into main locally
   ```
5. At any time: `/sdd-status`. Blocked run: fix the cause, then `! node .claude/factory/run.mjs resume <id>`.

How the harness works: [docs/harness.md](docs/harness.md).
