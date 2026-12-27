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

## Running the game
Node 24 LTS (`.nvmrc`), npm. Clean install: `npm ci && npx playwright install chromium webkit`.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on `http://localhost:5173/` (strict port) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve `dist/` locally (run `npm run build` first) |
| `npm run typecheck` | TypeScript check of `src/`, `e2e/` and configs |
| `npm run lint` | ESLint (`--max-warnings=0`) and `prettier --check .` |
| `npm run format` | `prettier --write .` |
| `npm run test` | Vitest unit/integration tests (`src/**/*.test.ts`) |
| `npm run e2e` | Playwright (chromium, webkit, webkit-touch); starts its own servers on 5180 (dev) and 4180 (preview), so run `npm run build` first |
| `npm run check` | Quick check: typecheck + lint + test |

- **Local URL:** `http://localhost:5173/`.
- **Test mode:** `http://localhost:5173/?input=sim` (dev build only). Input is simulated and `window.__rehabTest` is available for
  automated checks. Test mode uses its own database and never touches player data.
- **Phone on the same Wi-Fi:** `npm run dev -- --host`, then open the `Network:` URL Vite prints (e.g. `http://192.168.x.x:5173/`) on
  the phone.

### Where data is stored and how to reset it
All data stays in the browser on this device; nothing is sent anywhere.
- Player progress, history and settings: IndexedDB database `kosmichna-maisternia`.
- Test mode (`?input=sim`): a separate IndexedDB database `kosmichna-maisternia-sim`; `window.__rehabTest.reset()` deletes it.

To reset everything: open DevTools → Application → Storage → IndexedDB, delete `kosmichna-maisternia` (and
`kosmichna-maisternia-sim`), then reload the page. Alternatively, clear the site data for `localhost:5173` in the browser settings.
Resetting the level of one game inside the app ("Почати з першого рівня") keeps the history.
