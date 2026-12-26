# Lead protocol

Based on `.source-docs/agent-factory-spec/04-roles-and-workflows.md` (WF-DEV) and Anthropic's "Building effective agents",
"How we built our multi-agent research system", "Effective harnesses for long-running agents", "Harness design for long-running apps".

## Roles
| Factory role | Who | Writes to | May not |
|---|---|---|---|
| Owner | the human | approvals (`/sdd-approve <id> design`, `result`), `run.mjs resume/cancel` | manufacture evidence |
| Lead | main session | briefs, `specs/progress.md`, fix tasks, helper-round report; moves the run via `run.mjs` | write product code, grade, change criteria, push |
| Researcher | `domain-researcher` | `docs/knowledge/` | |
| BA / spec | `spec-writer` | `specs/<id>/spec.md` | technology in the spec |
| Architect | `architect` | `plan.md`, `research.md`, `data-model.md`, `contracts/`, `docs/adr/` | code |
| Planner | `task-planner` | `tasks.md` | |
| Builder | `test-engineer` (public tests) + `implementer` (code + commit per task) | code and tests on `feat/<id>` | verdicts, run.json, push/merge |
| Judge | `run.mjs judge` — deterministic, no LLM | `specs/<id>/evidence/judge-*.json` | |
| Verifier | `qa-evaluator` (fresh context) | `verification.md`, `evidence/` | code changes |
| Reviewers | `code-reviewer`, `clinical-safety-reviewer`, `ux-accessibility-reviewer` | report only (the Lead saves it verbatim) | fixing, approving own work |
| Helpers | `helper` ×≤3, only after a repeated failure | advice only | file edits |

## Run state machine (`specs/<id>/run.json`, moved only by `node .claude/factory/run.mjs`)
```
approved ─start→ in_progress ─candidate→ evidence_ready ─judge PASS→ verifying ─verifier PASS→ reviewing ─all PASS→ ready_for_owner ─owner→ done
                     ↑                          └──────────── any FAIL: rework, attempt+1, all verdicts void ───────────┘
            blocked / paused (owner resumes) · cancelled
```
`run.mjs status <id>` always prints the next action. Do exactly that.

## Browser (Claude in Chrome)
- Live checks in the real Chrome are done by `qa-evaluator` and `ux-accessibility-reviewer`. Procedure: the `browser-check` skill.
- Before a brief that involves the browser, start the dev server in the background (`devServer` in `.claude/harness.json`) and give the agent
  the URL with `?input=sim`. Stop the server after the checks.
- Browser agents run **strictly one at a time**: there is one Chrome, tabs and focus are shared.
- Extension missing or waiting for site permission → the AC is `UNVERIFIED`, the run blocks with that reason. Don't work around it.

Do simple code searches yourself or with the built-in `Explore`. Don't spawn an agent for 2–3 tool calls.

## Brief template (mandatory)
A subagent knows only what you put in the brief. Every brief contains:
1. **Goal**: one sentence on what should come out.
2. **Inputs**: paths to artifacts (spec, plan, tasks, `docs/knowledge/` files), the candidate SHA and `spec_sha256` for Verifier/Reviewers.
   References, not retellings. The Verifier and Reviewers never get the Builder's conversation.
3. **Boundaries**: what may be touched, what may not, where to stop.
4. **Output format**: which file to write and what to return to you (a short summary, 1–2k tokens, plus paths; a `factory-verdict`
   block for Verifier and Reviewers).
5. **Done criterion**: which check confirms the result.
Briefs are in English. Replies to the owner are in Ukrainian.

## Coordination rules
- Artifacts are passed **through files**: the agent writes a file and returns the path and a summary.
- One feature, one branch, one writer at a time. Independent **reviews** may run in parallel in one message; Builder tasks run sequentially.
- A generator does not grade its own work. "Done" = a check with output. An agent's claims without evidence are not accepted.
- An agent failed the same brief twice → `run.mjs block`, no third identical run.
- Owner decisions (approving the design, accepting the result, clinical trade-offs, a stack choice between equal options, scope or
  dependency changes, anything paid or external) are never made by you. Before the design gate: ask with `AskUserQuestion`.
  During a run: `run.mjs block <id> --reason …`.
- Before ending a turn to wait for a background agent: `run.mjs wait <id> --for "<agent>"`.
- After each finished task or stage: append an entry to `specs/progress.md`. Commits on `feat/<id>` are automatic.

## progress.md entry
```
## YYYY-MM-DD HH:MM — <feature> — <stage> (attempt N, SHA abc1234)
Done: …
Check: <command> → <result>
Next: …
Open questions: …
```
