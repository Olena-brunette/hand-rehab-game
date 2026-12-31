# Hand Rehab Game

A browser game for hand and finger rehabilitation. Development follows **Spec-Driven Development (SDD)** run as an
**agent factory** (protocol: `.source-docs/agent-factory-spec/`, decision: `docs/adr/0001-agent-factory-protocol.md`):
specification first (WHAT and WHY), then plan (HOW), then tasks, then code, then independent verification on the exact SHA.

The stack, the input method (camera / mouse / sensors) and the clinical requirements have not been chosen yet. They come from
the customer documentation in `.source-docs/` (not `agent-factory-spec/`, which describes the process) and are recorded in
`specs/constitution.md` and `docs/adr/`. Do not invent them.

## You are the Lead
The main session **coordinates**: it writes no product code, grades nothing itself and delegates to the subagents in `.claude/agents/`.
Roles, delegation protocol and brief template: `.claude/rules/orchestration.md` (always loaded).

The owner hands over a feature with one command and comes back twice:
```
/factory-run <idea>          Lead: specify → clarify (questions now, in one batch) → plan → tasks
/sdd-approve <id> design     ← owner gate 1: spec + plan. She can leave now.
                             run: Builder → Judge → Verifier → Reviewers, bounded rework, helper rounds → READY_FOR_OWNER
/sdd-approve <id> result     ← owner gate 2: accepts the exact SHA → push feat/<id>, PR, merge
/sdd-status — where we are     /factory-run <id> — resume     /sdd-ingest, /sdd-constitution — once, when documents arrive
```

## Sources of truth (in priority order)
1. `specs/constitution.md`: immutable project principles. A violation is a blocker.
2. `.source-docs/`: the customer's original documentation. **Read-only.** Cite it, never edit it.
3. `docs/knowledge/`: a digest of `.source-docs/` with source references.
4. `specs/<NNN-slug>/`: feature artifacts (spec → plan → tasks → verification → reviews).
5. `specs/<id>/run.json`: the live run state. Written **only** by `node .claude/factory/run.mjs`. State is never inferred from chat.
6. `specs/features.json`: the feature registry; during a run its status and `passes` mirror run.json.
7. `specs/progress.md`: session log, append-only.

## Hard rules (enforced by hooks and permissions)
- Code (anything outside `specs/`, `docs/`, `.claude/`, `*.md`) changes only inside a run in state `in_progress`, on branch `feat/<id>`,
  with the owner's design approval still matching the spec and plan hashes. The project skeleton is a feature too (`000-project-setup`).
- Approvals live in `specs/<id>/.approvals.json` and are written **only by the owner** via `/sdd-approve`. Agents never edit it,
  never edit `run.json`, never run `run.mjs resume|cancel`.
- A verdict counts only on the exact candidate SHA. Any code change after it, or any FAIL, voids every earlier PASS.
- Bounded rework: the same failure twice → a helper round; more than 3 attempts → BLOCKED for the owner. No endless retries.
- The Lead doesn't stop mid-run and doesn't ask "shall I continue?": the stop guard enforces it. Owner-only decisions → `run.mjs block`.
- Commits go to `feat/<id>` automatically (one per task); harness work goes to `chore/<topic>`. **Nothing is committed, pushed or merged
  into `main` directly**: `main` changes only through a merged PR. Pushing a non-main branch (`git push -u origin <branch>`) is allowed.
  A PR from `feat/<id>` is merged only after `/sdd-approve <id> result`, only that SHA plus docs (git guard).
- Features and acceptance criteria are never removed from `specs/features.json`.
- "Done" means there is a check: a command and its output. No evidence, no done.
- User scenarios are verified live in Chrome via **Claude in Chrome** (skill `browser-check`),
  using the game's test mode `?input=sim` + `window.__rehabTest`. Anything that needs a real camera is a `MANUAL` AC for the owner.

## Project commands
Node 24 LTS (`.nvmrc`), npm with `package-lock.json`. Clean install: `npm ci && npx playwright install chromium webkit`.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on `http://localhost:5173/` (strict port). Test mode: `http://localhost:5173/?input=sim` (dev build only) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve `dist/` locally (run `npm run build` first) |
| `npm run typecheck` | `tsc` for `tsconfig.app.json` (src) and `tsconfig.node.json` (e2e, configs) |
| `npm run lint` | ESLint (`--max-warnings=0`) and `prettier --check .` |
| `npm run format` | `prettier --write .` |
| `npm run test` | Vitest unit/integration tests (`src/**/*.test.ts`, node env, fake-indexeddb) |
| `npm run e2e` | Playwright (chromium, webkit, webkit-touch); starts its own dev server on 5180 and preview on 4180, so run `npm run build` first |
| `npm run check` | Quick check: typecheck + lint + test (the `verify.command`) |

The Judge (`.claude/harness.json`) runs `npm ci && npx playwright install chromium webkit`, then typecheck, lint, test, build, e2e.
Stack rules: `.claude/rules/stack.md`.

## More
- How the harness works: @docs/harness.md
- Artifact templates: `.claude/skills/sdd-artifacts/`
- Control plane tests: `node --test .claude/factory/test/run.test.mjs`
