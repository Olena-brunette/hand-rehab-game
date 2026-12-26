---
name: sdd-verify
description: Verifier and Reviewer stages of a factory run on the exact candidate SHA - qa-evaluator writes verification.md with a machine-readable verdict per AC, then code, clinical-safety and UX reviewers; each verdict is recorded with run.mjs verdict, which moves the run to reviewing, ready_for_owner or rework. Used by /factory-run in states verifying and reviewing.
argument-hint: "[NNN-slug]"
---

# /sdd-verify (Verifier → Reviewers)

Feature: $ARGUMENTS, otherwise `specs/.active`. Get the candidate SHA and `specSha256` from `node .claude/factory/run.mjs status <id> --json`.
The working tree must be at the candidate (you are on `feat/<id>`, no code changes after it; run.mjs refuses stale verdicts).

## Part 1 — Verifier (state `verifying`)
1. **Browser.** If the feature has UI: start the dev server in the background (`devServer.command`), wait for `devServer.url`.
   Check that Claude in Chrome tools exist (`mcp__claude-in-chrome__*` or `enable__mcp__claude-in-chrome`). If not, the Verifier will mark
   user-facing ACs `UNVERIFIED` and the run blocks — that's correct; don't fake it.
2. Brief `qa-evaluator` with a **fresh context**: candidate SHA, `spec_sha256`, spec, plan ("Browser verification"), tasks, project commands,
   dev server URL with `devServer.testQuery`, browser availability, the Judge evidence path. Not the Builder's conversation or reports.
3. It writes `specs/<id>/verification.md` with a ```` ```json factory-verdict ```` block. Record it:
   `node .claude/factory/run.mjs verdict <id> verifier --file specs/<id>/verification.md`.
   FAIL → rework (back to Builder) · BLOCKED/UNVERIFIED/missing AC → blocked · all PASS/MANUAL → `reviewing`.

## Part 2 — Reviewers (state `reviewing`), all on the same candidate SHA
1. In parallel (one message): `code-reviewer` (diff `baseSha..candidate`) and `clinical-safety-reviewer` (code and behavior).
   After them, alone: `ux-accessibility-reviewer` live in Chrome (browser agents never run concurrently).
2. Each reply ends with a `factory-verdict` block. Save each reply **verbatim** to `specs/<id>/reviews/final-<name>.md`
   and record: `node .claude/factory/run.mjs verdict <id> reviewer:<name> --file specs/<id>/reviews/final-<name>.md`.
3. Re-run at least one key check yourself (trust, but verify). If it contradicts a PASS, `run.mjs block` with the evidence.
4. Stop the dev server you started (by its background task id).
5. Commit the evidence (`docs(<id>): verification and reviews`): only specs/ files, so the candidate stays valid.

When the last reviewer PASS lands, the run is `ready_for_owner`: go to the final report in `factory-run` (section E).
