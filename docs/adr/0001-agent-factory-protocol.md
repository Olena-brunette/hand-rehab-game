# 0001 — Run development as an agent factory inside Claude Code

- Status: accepted (owner, 2026-12-26)
- Sources: `.source-docs/agent-factory-spec/` (README, BOOTSTRAP, 01–07, mandates/, factory.example.yaml)

## Context
The owner wants to hand a feature to one agent and walk away. The previous harness stopped at every phase (spec approval, plan approval,
commit permission per phase) and had no machine-checked state: progress was inferred from chat and markdown.
`agent-factory-spec` describes a self-hosted factory (control plane, PostgreSQL, sandbox, own model gateway, no Claude runtime).
Its BOOTSTRAP allows driving the coding harness's built-in agents by the same protocol until that factory exists.

## Decision
Apply the protocol of the spec to this repository's Claude Code harness, not build the standalone product:
1. **Roles** (spec 04, mandates): Lead = main session; Builder = test-engineer + implementer; Judge = deterministic `run.mjs judge`;
   Verifier = qa-evaluator in a fresh context; Reviewers = code, clinical-safety, UX; Helpers after repeated failure.
2. **State machine** (spec 03) in `specs/<id>/run.json`, moved only by `.claude/factory/run.mjs`, with validated transitions and an
   append-only event list. Verdicts are machine-readable blocks bound to the candidate SHA and the approved spec hash.
3. **Owner gates** (spec 04 WF-DEV step 1 and 7): one design gate (spec + plan together, `/sdd-approve <id> design`) before
   decomposition, and one result gate (`/sdd-approve <id> result`) on the exact SHA, which authorizes the local merge.
4. **Bounded rework** (spec 03 error policy): any FAIL voids all verdicts; the same fingerprint twice → helper round (≤3);
   more than 3 attempts → BLOCKED. A stop guard prevents the Lead from stopping mid-run; it is itself bounded (forced continuations, wall clock).
5. **Git** (spec 02, 05): commits on `feat/<id>` per task; no history rewrites; `main` changes only through a merged PR.
   Amended 2026-12-26 by the owner: agents may push non-main branches; after `/sdd-approve <id> result` the Lead opens a PR from
   `feat/<id>` and merges it (only the approved SHA plus docs); nothing is committed or pushed to `main` directly.

## Consequences
- Two owner touchpoints per feature instead of four or more; clarifying questions are asked at the start in one batch.
- Process rules are enforced by hooks and tested without an LLM (`node --test .claude/factory/test/run.test.mjs`).
- Not provided (see `docs/harness.md` → Limitations): OS sandbox, hidden QA suite, server-side independence proof, token/cost accounting,
  durable outbox/leases (single local process). These remain requirements of the separate self-hosted factory project.
