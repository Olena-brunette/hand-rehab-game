# Progress log

Session log. Append-only. Entry format: see `.claude/rules/orchestration.md`.

## 2026-12-23 — harness — init
Done: created the SDD harness (agents, skills, rules, hooks, templates), git init.
Check: hooks exercised manually (see docs/harness.md → "Testing the hooks").
Next: the user puts documentation into .source-docs/ → /sdd-ingest → /sdd-constitution → /sdd-specify 000-project-setup.
Open questions: stack, input method, target patient group — from the documentation.

## 2026-12-26 — harness — rework into an agent factory (agent-factory-spec)
Done: Lead/Builder/Judge/Verifier/Reviewer/Helper roles; run state machine in .claude/factory (run.mjs + state.mjs, run.json);
deterministic Judge on a clean worktree of the candidate SHA; machine verdicts bound to SHA + spec hash; bounded rework, helper rounds;
owner gates /sdd-approve <id> design and result; stop-guard, git-guard; /factory-run replaces /sdd-feature; ADR 0001.
Fixed: relPath treated paths on another drive as inside the project (Windows).
Check: node --test .claude/factory/test/run.test.mjs → 10/10 pass; hook smoke checks (gate exit 2 on code, push blocked).
Next: customer documentation into .source-docs/ → /sdd-ingest → /sdd-constitution → /factory-run project skeleton.
Open questions: none for the harness; the separate self-hosted factory (spec Phase 0) is out of scope here.
