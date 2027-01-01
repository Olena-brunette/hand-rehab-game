# The SDD harness as an agent factory: how it works

## Where the ideas come from
| Idea | Source |
|---|---|
| Lead / Builder / Judge / Verifier / Reviewer roles, owner gates, WF-DEV | `.source-docs/agent-factory-spec/04-roles-and-workflows.md`, `mandates/` |
| Authoritative state machine, bounded rework, failure fingerprints, helper rounds | `agent-factory-spec/03-runtime.md` |
| Verdicts on the exact SHA, clean checkout for checks, no remote writes by agents | `agent-factory-spec/02-architecture.md`, `05-security.md` |
| An orchestrator plus narrowly specialized workers; briefs with goal, inputs, boundaries and output format | Anthropic: Building effective agents; multi-agent research system |
| A separate skeptical evaluator; a "definition of done" agreed before code | Anthropic: Harness design for long-running apps |
| A JSON feature registry, one feature at a time, a progress log, git as memory | Anthropic: Effective harnesses for long-running agents |
| "A rule that can't bend goes into a hook or a deny rule" | Claude Code best practices |

Decision record: `docs/adr/0001-agent-factory-protocol.md`.

## The owner's day
```
/factory-run <idea>           answer the clarification questions (if any) right away
/sdd-approve <id> design      read spec.md, plan.md, tasks.md; approve → leave
   … the Lead runs alone: Builder → Judge → Verifier → Reviewers, rework, helpers …
/sdd-approve <id> result      read the final report and the MANUAL checklist; accept → the Lead pushes feat/<id>, opens a PR, merges it
```
If the run hits something only you can decide, it stops as **BLOCKED** with a reason (and a push notification, if available).
Fix the cause, then `! node .claude/factory/run.mjs resume <id>`. Pause from another terminal: `node .claude/factory/run.mjs pause <id>`.
From a phone, send one of these as the whole chat message (Ukrainian or Russian); it acts on the active feature:

| Message | What it does |
|---|---|
| `затверджую план` / `утверждаю план` | approves spec + plan |
| `приймаю результат` / `принимаю результат` | accepts the result |
| `закрити запуск` / `закрыть запуск` | cancels the run, the code stays |
| `продовжити запуск` / `продолжить запуск` | resumes a blocked or paused run |
| `призупинити запуск` / `приостановить запуск` | pauses the run |

To make walking away real: run the session in auto mode (or allow the tools in `/permissions`), keep Chrome with Claude in Chrome connected.

## Layout
```
CLAUDE.md                  instructions for the Lead (short, always in context)
CLAUDE.local.md            your personal preferences (language), not in git
.claude/
  settings.json            permissions (deny: .source-docs, .approvals.json, run.json, run.mjs resume/cancel, push to main or forced) and hooks
  harness.json             code gate, factory limits, Judge commands, verify command, dev server and browser
  factory/
    state.mjs              control plane: run state machine, Judge, verdict parsing (deterministic, no deps)
    run.mjs                CLI the Lead uses to move a run
    test/run.test.mjs      tests of the control plane and hooks on a throwaway git repo
  agents/                  11 subagents (role table in rules/orchestration.md)
  skills/                  /factory-run, /sdd-* stages, browser-check, sdd-artifacts (templates)
  rules/                   orchestration (always), specs, source-docs, rehab-safety, accessibility, code-and-tests (by path)
  hooks/                   Node hook scripts
.source-docs/              customer documents (hidden, read-only, not in git); agent-factory-spec/ = this process
docs/knowledge/  docs/adr/
specs/                     constitution, features.json, progress.md, NNN-slug/…
```

## Run states and the Judge
`run.json` is the single source of truth for a run (gitignored local state; on acceptance a tracked `run-record.json` is written).
States: `in_progress → evidence_ready → verifying → reviewing → ready_for_owner → done`, plus `blocked`, `paused`, `cancelled`.
Every transition is validated and appended to `events`. Limits in `harness.json → factory.limits`:
`maxAttempts` (3), `escalateSameFailureAfter` (2), `maxHelpers` (3), `maxAutoContinues` (40 forced continuations of the Lead),
`maxRunMinutes` (480 wall clock per budget window), `maxWaitMinutes` (90 for one background agent).

The **Judge** (`run.mjs judge`) creates a temporary `git worktree` at the candidate SHA, runs `judge.setup` and every `judge.commands`
entry there, and records exit codes, durations and output tails in `specs/<id>/evidence/judge-<sha>-a<attempt>.json`.
No commands configured → BLOCKED, never PASS. The architect fills them in during `000-project-setup`.

## Hooks
| Event | Script | What it does |
|---|---|---|
| SessionStart | `session-start.mjs` | Injects the state: documents, constitution, features, the run with its next action, git |
| UserPromptSubmit | `approve.mjs --from-hook` | Intercepts `/sdd-approve <id> design\|spec\|plan\|result` and records the approval with hashes / the SHA; also the owner's chat phrases (approve, cancel, resume, pause), only when the whole message is the phrase |
| PreToolUse Edit/Write | `sdd-gate.mjs` | Code only in run state `in_progress`, on `feat/<id>`, with current approvals |
| PreToolUse Bash | `git-guard.mjs` | No commits/pushes/local merges into main, no forced or bare push, no history rewrites; `gh pr merge` of feat/<id> only for the owner-approved SHA. Matches text, so a command that merely mentions these (e.g. in a heredoc) is blocked too: put such text in a file |
| PostToolUse Edit/Write | `features-guard.mjs` | No removed features/ACs, no changed AC text after approval, status and passes must match the run |
| Stop | `stop-verify.mjs` | If `verify.command` is set and code is uncommitted, runs the quick check |
| Stop | `stop-guard.mjs` | While a run is active, the Lead can't end its turn (unless waiting for an agent); bounded by the limits above |

Manual approval (if the hook didn't fire): `! node .claude/hooks/approve.mjs 001-slug design` (`--revoke` to withdraw).

## Browser verification (Claude in Chrome)
- **What you need:** Chrome open, the extension connected to Claude Code, `localhost` allowed in the extension.
- **Who checks:** `qa-evaluator` (every AC) and `ux-accessibility-reviewer` (interface walkthrough). Procedure: `.claude/skills/browser-check/SKILL.md`.
- **Without a real hand:** the game has a test mode `?input=sim` and `window.__rehabTest` (`.claude/rules/code-and-tests.md`).
  ACs that need the real camera are `MANUAL`: you confirm them when you accept the result.
- **Safety limits:** own tab only, only `browser.allowedOrigins` (localhost), no `alert` / `confirm`, browser agents one at a time.
  Extension unavailable → `UNVERIFIED` → the run blocks; it never turns into PASS.

## Limitations (honestly)
- Hooks and Bash deny rules are not a security boundary: an agent could in theory get around them with another command.
  They protect against accidental process violations, not malicious ones. `.claude/hooks/**`, `.claude/factory/**`,
  `settings.json` and `harness.json` are under `ask`, so you confirm any change to the gates.
- Verifier/Reviewer independence is a fresh subagent context, not a separate machine; the Lead saves reviewer replies, so a dishonest
  Lead could forge them. There is no hidden test suite the Builder can't read (spec 02: QA fixtures outside the Builder's repo) — not
  available in a single local checkout.
- No token or money accounting: Claude Code doesn't expose it per run. Budgets are attempts, forced continuations and wall clock.
- Not the self-hosted Agent Factory from the spec (control API, PostgreSQL, sandbox, own model gateway, no Claude runtime). This harness
  follows its protocol inside Claude Code, as BOOTSTRAP.md allows until that factory exists.

## Testing the harness
```bash
node --test .claude/factory/test/run.test.mjs     # state machine, Judge, verdicts, escalation, guards
node .claude/hooks/session-start.mjs
node .claude/factory/run.mjs status
```

## Extending
- New agent → `.claude/agents/<name>.md` + a row in the role table in `rules/orchestration.md`.
- New procedure → `.claude/skills/<name>/SKILL.md` (under 500 lines, details in sibling files).
- A new run state or gate → `state.mjs` + a test in `factory/test/run.test.mjs` first.
- Every harness component encodes an assumption about what the model can't do on its own. Revisit them when the model changes.
