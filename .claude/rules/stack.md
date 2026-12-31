---
paths:
  - "src/**"
  - "e2e/**"
  - "*.config.*"
---

# Stack rules (React 19 + TypeScript 6 strict + Vite 8; ADR 0002–0009)

## Layers (enforced by ESLint `no-restricted-imports`, ADR 0004)
- `src/domain/**` is pure TypeScript: no `react`, `react-dom`, no imports from `src/view/**`, `src/platform/**`, `src/test-mode/**`,
  no DOM access. Reducers, the lifecycle machine, progress and validators live here and are unit-tested.
- `src/platform/**` owns browser APIs (IndexedDB, history, visibility, matchMedia, crypto, logging, input sources).
- `src/view/**` is thin React: renders state and dispatches events.
- `src/games/**` holds game modules behind the `GameModule` contract (`specs/000-project-setup/contracts/game-module.md`).
- Only `src/main.tsx` imports `src/test-mode/**`, as a dynamic import guarded by `import.meta.env.DEV` and `?input=sim` (ADR 0008).
  Nothing in view, games, domain or platform imports test mode.

## Text and language
- No literal text in JSX and no string literals in `aria-label`, `title`, `alt`, `placeholder` in `src/view/**` and `src/games/**`
  (ESLint `no-restricted-syntax`). All user-visible text comes from `src/i18n/uk.ts` via `t()` (AC-1, ADR 0007).

## Browser APIs
- No `alert`, `confirm`, `prompt` (ESLint `no-alert`); use the in-app `ConfirmDialog`.
- Ids and seeds use `crypto.getRandomValues`, never `crypto.randomUUID` (insecure LAN context, ADR 0005; lint-banned).
- No `screen.orientation.lock` and no Fullscreen API (lint-banned, AC-12).
- No `console.*` outside `src/platform/log.ts`; log through it with the `[rehab]` prefix.
- No network requests beyond the own origin; no analytics, CDNs or external fonts (constitution III).

## CSS
- Sizes in `rem` (text must scale to 200%); colours, spacing and frame metrics from the tokens in `src/view/styles/tokens.css`.
- CSS Modules per component; global styles only in `src/view/styles/global.css`.
- Service controls are at least 44×44 CSS px, non-overlapping, with `touch-action: manipulation`; visible focus outline.
- Respect reduced motion (`@media (prefers-reduced-motion)` and `data-reduced-motion` on `<html>`).

## Tests
- Unit/integration tests sit next to the code as `*.test.ts` (Vitest, node env, `fake-indexeddb/auto`); no jsdom.
- e2e tests live in `e2e/` as `*.spec.ts` (Playwright: chromium, webkit, webkit-touch) and use `e2e/fixtures.ts`
  (network guard, sim helpers, axe).
- Test names start with the AC id: `test('AC-4: …')`. Red first, then green.
- Emulated results (Playwright WebKit, touch emulation) are reported as emulation, never as iOS Safari on a device.
