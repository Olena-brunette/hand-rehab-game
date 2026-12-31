# ADR 0004: Lint and format — ESLint 10 flat config + typescript-eslint 8 + react-hooks 7; Prettier 3

- Status: proposed
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
DoD item 1 requires lint (src: SW#7 item 1). Constitution: minimal dependencies, all UI strings from a dictionary (IV, AC-1), layers
domain / view / platform / game modules (Constraints and stack).

## Options considered
1. **ESLint 10.17 + @eslint/js 10.0.1 + typescript-eslint 8.77 + eslint-plugin-react-hooks 7.1.1 + globals 17.15** — all MIT, all declare ESLint 10.
2. **+ eslint-plugin-jsx-a11y 6.10.2** — peer range `^3 … ^9`, does not declare ESLint 10; would force ESLint 9 or a peer override.
   Its static checks overlap with axe-core in real browsers (ADR 0003).
3. **+ eslint-plugin-react** (for `jsx-no-literals`) — large plugin for one rule; the same check is expressible with core `no-restricted-syntax`.
4. **Biome** — one fast tool for lint+format, but no type-aware rules equivalent to typescript-eslint strict-type-checked and no react-hooks rules parity.
5. Format: **Prettier 3.10.3** (MIT) vs no formatter.

## Decision
- ESLint 10 flat config `eslint.config.js`: `@eslint/js` recommended, `typescript-eslint` `strictTypeChecked` (project service),
  `react-hooks` recommended, `--max-warnings=0`.
- Project rules with core ESLint only:
  - **No UI literals (AC-1):** in `src/view/**` and `src/games/**` `no-restricted-syntax` forbids non-whitespace `JSXText` and string literals
    in `aria-label`, `title`, `alt`, `placeholder` attributes; text comes from `t()`.
  - **Layering:** `no-restricted-imports` — `src/domain/**` may not import `react`, `src/view/**`, `src/platform/**`, `src/test-mode/**`;
    `src/view/**` and `src/games/**` may not import `src/test-mode/**`; only `src/main.tsx` imports `src/test-mode/**` (dynamic, DEV-guarded).
  - `no-alert` (no `alert/confirm/prompt`, code-and-tests rule); `no-console` except via `src/platform/log.ts` (`[rehab]` prefix).
- Prettier 3.10.3, `printWidth 110`, `endOfLine lf` (matches `.gitattributes`). `.prettierignore` excludes `specs/`, `docs/`, `.claude/`,
  `.source-docs/`, `*.md`, `dist/`, reports — process docs are not reformatted.
- `npm run lint` = `eslint . --max-warnings=0 && prettier --check .`.

## Consequences
- jsx-a11y is not used; a11y is enforced by axe-core in e2e and by the UX reviewer. Revisit when jsx-a11y declares ESLint 10.
- Type-aware lint costs a few seconds; acceptable for `verify.command`.
