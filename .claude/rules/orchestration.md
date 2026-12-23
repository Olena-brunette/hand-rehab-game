# Orchestrator protocol

Based on Anthropic's "Building effective agents" (orchestrator-workers, evaluator-optimizer),
"How we built our multi-agent research system", "Effective harnesses for long-running agents"
and "Harness design for long-running apps".

## Who does what

| Work | Agent | Writes to |
|---|---|---|
| Digest `.source-docs/`, build the knowledge base | `domain-researcher` | `docs/knowledge/` |
| Feature specification (WHAT and WHY) | `spec-writer` | `specs/<id>/spec.md` |
| Clinical safety of a spec, plan or code | `clinical-safety-reviewer` | report only |
| Technical plan, ADRs, data model, contracts | `architect` | `specs/<id>/plan.md`, `research.md`, `data-model.md`, `contracts/`, `docs/adr/` |
| Breaking the plan into tasks | `task-planner` | `specs/<id>/tasks.md` |
| Tests from acceptance criteria (red first) | `test-engineer` | test files |
| Implementing one task | `implementer` | code |
| Reviewing changes | `code-reviewer` | report only |
| UX and accessibility for people with motor impairments | `ux-accessibility-reviewer` | report only |
| Independent feature acceptance | `qa-evaluator` | `specs/<id>/verification.md` |

## Browser (Claude in Chrome)
- Live checks in the real Chrome are done by `qa-evaluator`, `ux-accessibility-reviewer` and by you (smoke check after a phase).
  Procedure: the `browser-check` skill.
- Before a brief that involves the browser, start the dev server in the background (`devServer` in `.claude/harness.json`) and give the agent the URL
  with `?input=sim`. Stop the server after the checks.
- Browser agents run **strictly one at a time**: there is one Chrome, tabs and focus are shared.
- If the extension isn't connected or is waiting for site permission, that's the user's call: tell them what to do, don't work around it.
- Anything that can't be checked without a real camera or sensor becomes a manual checklist for the user.

Do simple code searches yourself or with the built-in `Explore`. Don't spawn an agent for 2–3 tool calls.

## Brief template (mandatory)

A subagent knows only what you put in the brief. Every brief contains:

1. **Goal**: one sentence on what should come out.
2. **Inputs**: paths to artifacts (spec, plan, tasks, `docs/knowledge/` files). References, not retellings.
3. **Boundaries**: what may be touched, what may not, where to stop.
4. **Output format**: which file to write and what to return to you (a short summary, 1–2k tokens, plus paths).
5. **Done criterion**: which check confirms the result.

## Coordination rules

- Artifacts are passed **through files**: the agent writes a file and returns the path and a summary. No long texts in the reply.
- Launch independent tasks (`[P]` in tasks.md, parallel reviews) in one message; otherwise one after another.
- A generator does not grade its own work. Checking is done by `qa-evaluator` or a reviewer, not the author.
- "Done" = a check with output. An agent's claims without evidence are not accepted.
- If an agent fails the same task twice, stop: refine the brief or ask the user. No third identical run.
- Decisions that belong to the human (approving spec and plan, clinical trade-offs, stack choice between equal options)
  go to the user via `AskUserQuestion`. Don't make them yourself.
- After each finished task or stage: update `specs/features.json` (status), append an entry to `specs/progress.md`,
  offer a commit.

## progress.md entry

```
## YYYY-MM-DD HH:MM — <feature> — <stage>
Done: …
Check: <command> → <result>
Next: …
Open questions: …
```
