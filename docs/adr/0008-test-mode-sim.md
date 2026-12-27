# ADR 0008: Test mode — `?input=sim` in the dev build only, `window.__rehabTest` v1, separate database, test-only check task

- Status: proposed
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
Agents verify the game live in Chrome without a hand or camera (src: .claude/rules/code-and-tests.md; SW#5 "MockLandmarkSource only in
tests/marked dev mode"). AC-14: visible marker; drive input; complete the check task; simulate storage failure; read screen, lifecycle and
levels; separate data; never remembered; absent without the switch. A-1: the frame is exercised by a check task that exists only in test mode.

## Options considered
1. **Dev build only**: `main.tsx` does `if (import.meta.env.DEV && params.get('input') === 'sim') await import('./test-mode/install')`.
   Vite replaces `import.meta.env.DEV` with `false` in production and drops the branch, so the production bundle contains no test API.
2. **Also in production behind the flag** — lets the owner's phone use sim mode on a production build, but ships test code to players
   (forbidden: "never shipped to production").
3. A separate build mode (`vite build --mode sim`) — a third artefact to keep in sync.

## Decision
Option 1. Test mode = dev build + `?input=sim` read at boot, never written to storage, cookies or URL state. It:
uses database `kosmichna-maisternia-sim`; replaces the input source with `SimInputSource`; registers the test-only check module
(`src/games/check/`), reachable from a station entry labelled as test mode and via `__rehabTest.openCheckTask()`; shows a persistent
«ТЕСТОВИЙ РЕЖИМ» marker; installs `window.__rehabTest` (contract: specs/000-project-setup/contracts/rehab-test-api.md, version 1).
The e2e suite asserts on the production preview that `?input=sim` yields no marker, no check entry and `window.__rehabTest === undefined`.

## Consequences
- The owner's phone check of normal mode can use either the dev server (`--host`) or the preview build; sim mode needs the dev server.
- Later features extend `__rehabTest` (e.g. `setPose`, `gesture` in S3) without breaking v1 methods; `version` increments on additions.
