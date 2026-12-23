# The SDD harness: how it works

## Where the ideas come from
| Idea | Anthropic source |
|---|---|
| An orchestrator plus narrowly specialized workers; briefs with goal, inputs, boundaries and output format | Building effective agents; How we built our multi-agent research system |
| A separate skeptical evaluator (qa-evaluator); a "definition of done" agreed before code (ACs in the spec) | Harness design for long-running apps |
| A JSON feature registry (`passes: false`), one feature at a time, a progress log, git as memory, e2e in a browser | Effective harnesses for long-running agents |
| Files as external memory, subagents return condensed summaries, context is a finite resource | Effective context engineering for AI agents |
| A short CLAUDE.md, rules with `paths:`, skills for procedures, "a rule that can't bend goes into a hook or a deny rule" | Claude Code best practices (code.claude.com) |
| Skills with progressive disclosure (SKILL.md + templates next to it) | Equipping agents for the real world with Agent Skills |

## Layout
```
CLAUDE.md                  instructions for the orchestrator (short, always in context)
.claude/
  settings.json            permissions (deny for .source-docs and .approvals.json) and hooks
  harness.json             code gate settings, verify command, dev server and browser settings (filled in by the architect)
  agents/                  10 subagents (see the table in rules/orchestration.md)
  skills/                  /sdd-* commands, browser-check and sdd-artifacts (templates)
  rules/                   orchestration (always), specs, source-docs, rehab-safety, accessibility, code-and-tests (by path)
  hooks/                   Node hook scripts
.source-docs/              your documents (hidden, read-only, not in git)
docs/knowledge/            digest of the documents with references
docs/adr/                  architecture decisions
specs/                     constitution, features.json, progress.md, NNN-slug/…
```

## Hooks
| Event | Script | What it does |
|---|---|---|
| SessionStart | `session-start.mjs` | Injects the current state: documents, constitution, features, approvals, next tasks, last progress entry, git |
| UserPromptSubmit | `approve.mjs --from-hook` | Intercepts `/sdd-approve <id> <spec\|plan>` and records the approval with the file hash. An agent cannot write it |
| PreToolUse Edit/Write | `sdd-gate.mjs` | Blocks code changes without an active feature, current spec and plan approvals, and a tasks.md |
| PostToolUse Edit/Write | `features-guard.mjs` | Prevents removing features or ACs, changing AC text after spec approval, and setting `passes: true` without verification.md |
| Stop | `stop-verify.mjs` | If `verify.command` is set and code changed, runs the check and won't let the turn end red |

Manual approval (if the hook didn't fire): `! node .claude/hooks/approve.mjs 001-slug spec` (`--revoke` to withdraw).

## Browser verification (Claude in Chrome)
Agents check the game in your real Chrome through the Claude in Chrome extension.
- **What you need:** Chrome open, the extension connected to Claude Code, `localhost` allowed in the extension.
- **Who checks:** `qa-evaluator` (acceptance of every AC in `/sdd-verify`), `ux-accessibility-reviewer` (interface walkthrough),
  the orchestrator (a short smoke check after each `/sdd-implement` phase). Procedure: `.claude/skills/browser-check/SKILL.md`.
  It can also be run by hand: `/browser-check AC-3`.
- **Without a real hand:** the game has a test mode `?input=sim` and `window.__rehabTest` (feed a gesture, lose tracking, read
  state). This is an architecture requirement in `.claude/rules/code-and-tests.md`. You check the real camera from the checklist in `verification.md`.
- **Safety limits:** own tab only, only origins from `browser.allowedOrigins` (localhost), no `alert` / `confirm`,
  browser agents run one at a time. If the extension is unavailable, the AC gets `UNVERIFIED`, not `PASS`.
- Settings: `.claude/harness.json` → `devServer` (command and URL filled in by the architect) and `browser`.
  Reading pages and the console and managing its own tabs are allowed without a prompt. Clicks, navigation and JS still ask for permission
  until you allow them in `/permissions`.

## Limitations (honestly)
- Bash rules in permissions are not a security boundary: an agent could in theory get around a deny with another command.
  The gates protect against accidental process violations, not malicious ones.
- `.claude/harness.json` and the hooks can be changed. Settings put them under `ask`, so you confirm such changes.
- The hooks need Node (dependency-free .mjs scripts).

## Testing the hooks
```bash
echo '{"tool_input":{"file_path":"src/main.ts"}}' | node .claude/hooks/sdd-gate.mjs; echo "exit=$?"   # expected exit=2
echo '{"tool_input":{"file_path":"specs/x.md"}}'  | node .claude/hooks/sdd-gate.mjs; echo "exit=$?"   # expected exit=0
node .claude/hooks/session-start.mjs
```

## Extending
- New agent → `.claude/agents/<name>.md` + a row in the table in `rules/orchestration.md`.
- New procedure → `.claude/skills/<name>/SKILL.md` (under 500 lines, details in sibling files).
- A rule for part of the code → `.claude/rules/<topic>.md` with `paths:`.
- Every harness component encodes an assumption about what the model can't do on its own. Revisit them when the model changes.
