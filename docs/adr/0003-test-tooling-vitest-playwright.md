# ADR 0003: Tests — Vitest 5 (node env + fake-indexeddb) for unit/integration, Playwright 1.66 (Chromium + WebKit) for e2e, axe-core for a11y

- Status: proposed
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
DoD requires unit/integration tests, Playwright e2e in Chromium and WebKit where possible, screenshots as evidence, no Chromium in place
of Safari (src: .source-docs/space-workshop-harness.md#7 items 1, 5, 6). Exercise logic is tested without a browser; user scenarios end
to end in a browser (src: .claude/rules/code-and-tests.md). Storage failure and schema migration must be tested (src: SW#7 item 5).
The Judge runs everything headless, no camera, no network beyond localhost.

## Options considered
1. **Vitest 5.1.2** — shares the Vite config/transform, TS out of the box, MIT. vs **Jest** — separate transform config (ts-jest/babel), more deps.
2. DOM environment for unit tests: **none (node env)** vs **jsdom 31 / happy-dom 21** + Testing Library. jsdom has incomplete `<dialog>`,
   no layout, no real focus visibility — the very things AC-12/13/17 test. Real-browser e2e already covers view behaviour.
3. IndexedDB in unit tests: **fake-indexeddb 6.2.9** (Apache-2.0, spec-conformant in-memory IDB) vs mocking our wrapper (would not test the
   real transaction/version/quarantine code paths).
4. E2E: **@playwright/test 1.66.1** (Apache-2.0; Windows 11 supports Chromium, WebKit, Firefox per playwright.dev/docs/intro) — named by
   the brief. Alternatives (Cypress, WebdriverIO) have no WebKit or need extra drivers.
5. Accessibility checks: **@axe-core/playwright 4.14.1** (MPL-2.0, dev-only, never bundled) for contrast/names/roles vs hand-written checks only.

## Decision
- Unit/integration: Vitest 5.1.2, `environment: 'node'`, files `src/**/*.test.ts`; storage integration tests use `fake-indexeddb/auto`.
  No jsdom, no Testing Library.
- E2E: Playwright 1.66.1, projects `chromium` (Desktop Chrome), `webkit` (Desktop Safari), `webkit-touch` (`devices['iPhone 13']`,
  390×844, touch). Viewports from SW#7 item 6 are iterated inside specs. Two `webServer`s on dedicated ports (dev 5180 for `?input=sim`,
  preview 4180 for the production build), `reuseExistingServer: false`, so the Judge never collides with the Lead's dev server on 5173.
- A shared fixture fails any test whose page makes a request to a non-localhost origin (privacy guard, constitution III).
- axe-core runs on every screen in e2e (rules: color-contrast, button-name, aria-*, region-less checks disabled only with a recorded reason).
- Playwright WebKit and emulation are reported as emulation, never as iOS Safari on a device (constitution V, D-09).

## Consequences
- View logic that must be unit-tested lives in pure domain functions (reducers, selectors), keeping components thin.
- `npx playwright install chromium webkit` downloads browsers in setup (network allowed in setup only).
- MPL-2.0 for axe-core is file-level copyleft on axe's own files; it is a dev tool and not distributed — recorded in the licence list.
- Rollback: add jsdom + Testing Library later if a component needs isolated tests.
