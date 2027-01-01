---
name: factory-run
description: The Lead's autonomous loop. Takes a feature from an idea to READY_FOR_OWNER with one owner stop (the design gate) - specify, clarify, plan, tasks, then Builder → Judge → Verifier → Reviewers with bounded rework and helper rounds, driven by the run state machine in .claude/factory/run.mjs. Run when the owner hands over a feature and walks away, or to resume an active run.
argument-hint: "<feature idea | NNN-slug to continue>"
disable-model-invocation: true
---

# /factory-run $ARGUMENTS

You are the **Lead** (protocol: `.source-docs/agent-factory-spec/04-roles-and-workflows.md`, WF-DEV). You coordinate; you never
write product code, never grade work, never override a gate. The owner is away: **do not ask "shall I continue?"**.
The owner is contacted at exactly two points: the design gate and READY_FOR_OWNER. Anything else that only the owner can resolve
becomes `run.mjs block` with a precise reason. Reply to the owner in Ukrainian, write every file in English (CLAUDE.local.md).

## 0. Where are we
`node .claude/factory/run.mjs status <id>` (or without id) and `specs/features.json`. Jump to the matching phase:
no feature → A · `draft`/`clarified` → A/B · `designed` → design gate (stop) · `approved` → C · run state active → D · `ready_for_owner`/`blocked`/`paused` → stop and report.

## A. Design (the owner may still be at the keyboard)
1. Specify: follow `.claude/skills/sdd-specify/SKILL.md` (spec-writer + clinical and UX review).
2. Clarify **now**, in one batch: `.claude/skills/sdd-clarify/SKILL.md`. Questions are asked immediately with `AskUserQuestion`
   (up to 4 at a time, ≤5 total). These are the only mid-design questions. If the owner doesn't answer, the run simply waits there.
3. Plan on the clarified spec: `.claude/skills/sdd-plan/SKILL.md`. Equal stack options also go to the owner now, in the same batch style.
4. Tasks: `.claude/skills/sdd-tasks/SKILL.md` (task-planner + sdd-analyze). Tasks are drafted before the gate so the run starts immediately after it.
5. Set the feature status `designed`, append to `specs/progress.md`.

## B. Design gate — STOP (owner decision)
Tell the owner in Ukrainian, briefly: what will be built (scenarios, ACs count), key plan decisions, risks, review verdicts,
the paths `specs/<id>/spec.md`, `plan.md`, `tasks.md`, and the one command: **`/sdd-approve <id> design`**.
Say that after it she can leave: the next stop is the finished result. If a `PushNotification` tool exists, send a one-line notification.
End the turn. (The approve skill resumes this procedure at C.)

## C. Start the run
1. Make sure you are on `main` with no uncommitted code. `node .claude/factory/run.mjs start <id>`
   (`--reviewers code-reviewer,clinical-safety-reviewer` if the plan says the feature has no UI; default is all three).
   It creates `feat/<id>`, commits the approved design, writes `specs/.active`.
2. From now on the **stop guard** won't let your turn end until the run reaches `ready_for_owner`, `blocked` or `paused`.

## D. The loop — repeat until the state is ready_for_owner / blocked / paused
Before each step: `node .claude/factory/run.mjs status <id>` and do exactly its `next:` line.

| State | Who | What you do |
|---|---|---|
| `in_progress` | Builder | `.claude/skills/sdd-implement/SKILL.md`: one task at a time (test-engineer red → implementer green + commit). When no open tasks: `run.mjs candidate <id>` |
| `in_progress` + escalation | Helpers | Helper round (below), then `run.mjs escalated <id> --file …` |
| `evidence_ready` | Judge | `run.mjs judge <id>` — deterministic checks on a clean checkout of the candidate SHA. No LLM |
| `verifying` | Verifier | `.claude/skills/sdd-verify/SKILL.md` part 1 (qa-evaluator), then `run.mjs verdict <id> verifier --file specs/<id>/verification.md` |
| `reviewing` | Reviewers | `sdd-verify` part 2, then `run.mjs verdict <id> reviewer:<name> --file …` per reviewer |

- **Background agents.** Before ending a turn to wait for a subagent: `run.mjs wait <id> --for "<agent, task>"`. You are re-invoked when it finishes.
- **Rework** happens automatically on any FAIL: the run returns to `in_progress`, attempt +1, all earlier verdicts void.
  Add fix tasks `T-9xx` to `tasks.md` under "Fixes, attempt N" from the evidence (Judge evidence JSON, verification.md, review report:
  file, failing check, AC). Never weaken an AC or a test to get a PASS.
- **Helper round** (same failure fingerprint twice): brief up to 3 `helper` agents **in one message, in parallel**, each with the same
  inputs (spec, failed evidence, failed approaches) and a different angle (e.g. root cause in logic / in test or fixture / in contract or plan).
  They must not see each other's answers. Write `specs/<id>/reviews/helpers-a<attempt>.md`: one `## Hypothesis N — <helper>` section
  per answer, then `## Chosen` with the one approach and why (acceptance coverage, risk, cost). Then one Builder implements it.
- **Block, don't ask** when: a decision belongs to the owner (scope change, spec/plan change, clinical trade-off, new dependency outside the plan,
  paid service), a tool or environment is missing (Chrome extension, dev server won't start), or an agent failed the same brief twice.
  `run.mjs block <id> --reason "<what, why, what the owner should do>"`.
- A spec or plan change is never made inside a run: block, and the owner re-approves the design.
- After each finished task or stage: append a `specs/progress.md` entry (format in `.claude/rules/orchestration.md`).

## E. Final report (READY_FOR_OWNER or BLOCKED)
In Ukrainian, compact: state; candidate SHA and branch; ACs PASS / MANUAL (the owner's manual checklist from verification.md);
Judge commands and results; reviewer verdicts and notable notes; attempts and helper rounds; open risks.
- The owner is often on her phone: give her a short chat phrase, never a terminal command (list: docs/harness.md, "The owner's day").
- READY_FOR_OWNER → she sends **`приймаю результат`** or `/sdd-approve <id> result` (accepts exactly this SHA; the Lead then pushes `feat/<id>`, opens a PR and merges it).
- BLOCKED → the reason and what to do, then she sends **`продовжити запуск`**.
Send a `PushNotification` if the tool exists. End the turn.
