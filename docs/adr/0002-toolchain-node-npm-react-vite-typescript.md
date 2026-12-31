# ADR 0002: Toolchain — Node 24 LTS, npm with package-lock, React 19.3, Vite 8.4, TypeScript 6.0 (strict)

- Status: proposed (accepted when the owner approves the 000-project-setup design)
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
The constitution fixes React + TypeScript strict + Vite SPA, minimal dependencies, committed lockfile with checked licences
(src: specs/constitution.md "Constraints and stack", VI; .source-docs/space-workshop-harness.md#5, #7 item 1). Installing global tools
needs the owner (src: docs/knowledge/delivery.md "Step 0"). The Judge runs a clean install from the lockfile on a fresh checkout.
Versions were checked against the npm registry (`npm view`, 2026-12-26) and the official sites listed in research.md.

## Options considered
1. **Node 24 LTS (installed: 24.18.0) + npm 11 (installed: 11.12.1)** — already on the owner's machine, no global install; LTS; satisfies
   every engine range of the chosen tools (Vite `>=22.12`, Vitest `^24`, ESLint `>=24`, Playwright 22/24/26). Older LTS line than 26.
2. **Node 26 LTS (26.15.1)** — newest LTS, longer support window. Needs the owner to install a global runtime now.
3. **pnpm / Yarn** — faster installs, stricter hoisting; extra global tool (corepack or install), no requirement needs it.
4. **TypeScript 7.1 (native)** — 8–12x faster checks, but `typescript-eslint@8.77` declares `typescript >=4.8.4 <6.1.0`
   (typescript-eslint.io/users/dependency-versions), and 7.x needs an alias workaround (`@typescript/typescript6`) for lint tooling.
5. **TypeScript 6.0.3** — last JS-API release, inside the typescript-eslint range, one package, strict mode as required.

## Decision
- Runtime: **Node 24 LTS**, `engines.node: ">=24.0.0"`, `.nvmrc` = `24`.
- Package manager: **npm** with a committed `package-lock.json` (lockfileVersion 3); `npm ci` is the clean install.
- Runtime dependencies (the only two): **react 19.3.1, react-dom 19.3.1** (MIT).
- Build: **vite 8.4.6** + **@vitejs/plugin-react 6.4.0** (MIT; no optional Babel/compiler peers).
- Language: **typescript ~6.0.3** (Apache-2.0), `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noEmit`;
  types `@types/react 19.3.4`, `@types/react-dom 19.3.0`, `@types/node 24.19.x` (configs and e2e only).
- Versions are pinned exactly in `package.json` (no `^`) so the lockfile and the manifest agree; updates are deliberate.

## Consequences
- Zero global installs; `npm ci && npx playwright install chromium webkit` is the whole setup.
- Moving to Node 26 or TypeScript 7 later is a one-line change plus a lint-compat check; record it in a superseding ADR.
- Vite 8 bundles with Rolldown; if a plugin incompatibility appears, roll back to Vite 7 (supported by Vitest 5 peer range).
