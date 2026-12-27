---
feature: 000-project-setup
created: 2026-12-26
---

# Research: 000-project-setup

Selection criteria (in order): constitution fit (React + TS strict + Vite SPA, IndexedDB, minimal deps, local-only); passes the ACs and DoD
(SW#7); runs on the owner's machine without global installs (Windows 11, Node 24.18.0, npm 11.12.1 present); licence compatible with a private
project; maintained and version-compatible with each other (peer ranges); minimal option first (SW#8).

## Versions checked (2026-12-26)
Source: npm registry (`npm view <pkg> version license engines peerDependencies`), plus the official pages listed below.

| Package | Version | Licence | Role | Compatibility note |
|---|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | runtime | only runtime deps |
| vite | 8.4.6 | MIT | build/dev server | node `^20.19 \|\| >=22.12` |
| @vitejs/plugin-react | 6.4.0 | MIT | JSX/Fast Refresh | peer vite `^8`; babel/compiler peers optional, not used |
| typescript | 6.0.3 | Apache-2.0 | typecheck | 7.1.2 is latest but outside typescript-eslint peer `<6.1.0` |
| @types/react / @types/react-dom | 19.3.4 / 19.3.0 | MIT | types | |
| @types/node | 24.19.5 | MIT | config/e2e types | matches Node 24 |
| vitest | 5.1.2 | MIT | unit/integration | peer vite `^6.4 \|\| ^7 \|\| ^8`; node `^22.12 \|\| ^24 \|\| >=26` |
| fake-indexeddb | 6.2.9 | Apache-2.0 | IDB in unit tests | |
| @playwright/test | 1.66.1 | Apache-2.0 | e2e | Node 22/24/26; Windows 11 supported for Chromium/WebKit/Firefox |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | a11y in e2e | dev only, not bundled |
| eslint / @eslint/js | 10.17.0 / 10.0.1 | MIT | lint | |
| typescript-eslint | 8.77.0 | MIT | TS lint | peer eslint `^8.57 \|\| ^9 \|\| ^10`, typescript `>=4.8.4 <6.1.0` |
| eslint-plugin-react-hooks | 7.1.1 | MIT | hooks rules | peer eslint up to `^10` |
| globals | 17.15.1 | MIT | lint env | |
| prettier | 3.10.3 | MIT | format | |

Rejected after checking: `eslint-plugin-jsx-a11y 6.10.2` (peer eslint `≤ ^9`), `typescript 7.1.2` (no lint-compatible API without
`@typescript/typescript6` aliasing), `jsdom 31.3.0` / `happy-dom 21.0.4` (not needed, see ADR 0003), `idb 8.0.4` (ISC, fine, but not needed, ADR 0005).

Official sources consulted:
- https://nodejs.org/en/about/previous-releases — v24 Krypton LTS, v26 Lithium LTS (latest 26.15.1), v27 alpha; production should use LTS.
- https://typescript-eslint.io/users/dependency-versions/ — TypeScript `>=4.8.4 <6.1.0`, ESLint `^8.57 || ^9 || ^10`.
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (7.0, 2026-07-08) — native port ships without the JS API; compatibility
  package `@typescript/typescript6` for tools.
- https://playwright.dev/docs/intro — system requirements (Windows 11+, Node 22/24/26), all three engines on Windows/Linux/macOS.
- https://playwright.dev/docs/browsers — Playwright WebKit is not branded Safari; `npx playwright install webkit`.
- https://developer.mozilla.org/docs/Web/API/History/pushState, https://developer.mozilla.org/docs/Web/API/Window/popstate_event — URL optional, no popstate on push.
- https://developer.mozilla.org/docs/Web/API/CloseWatcher; https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/platform-controls-dismiss-dialog;
  https://groups.google.com/a/chromium.org/g/blink-dev/c/jM5au7yYzHM — Android back = close request for modal dialogs, user-activation rule.
- https://developer.mozilla.org/docs/Web/CSS/touch-action — `manipulation`: pan and pinch zoom only, no double-tap zoom.

## Decisions and options (summary; full reasoning in ADRs)
| Topic | Options | Chosen | ADR |
|---|---|---|---|
| Node / package manager | Node 24 LTS + npm; Node 26 LTS; pnpm/yarn | Node 24 LTS + npm, lockfile v3 | 0002 |
| TypeScript | 6.0.3; 7.1 + alias | 6.0.3 strict | 0002 |
| Unit runner | Vitest; Jest | Vitest 5, node env | 0003 |
| E2E | Playwright; Cypress; WebdriverIO | Playwright 1.66 Chromium + WebKit (+ touch project) | 0003 |
| A11y automation | axe-core; jsx-a11y; none | @axe-core/playwright | 0003, 0004 |
| Lint/format | ESLint 10 + ts-eslint; Biome; + jsx-a11y | ESLint 10 + ts-eslint + react-hooks; Prettier | 0004 |
| IndexedDB | raw + own wrapper; idb; localStorage; Dexie | raw + own wrapper | 0005 |
| Routing | none; own hash; react-router | none (screen in state) | 0006 |
| Browser/system Back | exits the page (0006); history entry per screen with own module; hash routing; react-router | one history entry per screen, URL untouched, `popstate` → same events as «Назад» | 0009 (partially supersedes 0006) |
| i18n | typed TS dict + `t()`; i18next; JSON | typed TS dict | 0007 |
| Test mode | dev-only flag; prod flag; separate build | dev-only `?input=sim` | 0008 |
| State management | `useReducer` + context; Zustand; Redux | `useReducer` + context, pure domain reducer (no dep) | plan |
| Styling | plain CSS + CSS Modules; Tailwind | CSS custom properties (Appendix A tokens) + CSS Modules (built into Vite) | plan |
| Dialogs | native `<dialog>.showModal()`; custom | native `<dialog>` (iOS Safari ≥ 15.4) with own focus return and backdrop-click cancel; any `close` without the confirm return value = cancel | plan |
| Reminder | modal dialog with focus trap; non-modal region with initial focus | non-modal `role="region"`, initial focus on «Зрозуміло», no Tab trap (AC-5 wins over a trap; plan "Spec interpretation") | plan |
| Focus-indicator contrast check | axe (does not measure it); screenshot diff; computed-style ratio | computed style: solid outline with offset, ratio vs the adjacent background ≥ 3:1 measured in e2e | plan |

## Platform facts relied upon (to re-check in e2e/manual, not assumed)
- `crypto.randomUUID()` exists only in secure contexts; the owner's phone over `http://<LAN-IP>` is not secure → use `crypto.getRandomValues`.
- IndexedDB works in insecure contexts; may be unavailable/limited in some private modes → memory fallback + notice (AC-10).
- Safe-area: needs `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` and `env(safe-area-inset-*)`.
  Playwright cannot emulate insets → static check + MANUAL on the owner's iPhone.
- iOS "Text Size" setting scales web text only with `font: -apple-system-body` on the root; `-webkit-text-size-adjust: 100%` must not
  block user zoom; never `maximum-scale`/`user-scalable=no`. Verified MANUAL on the phone; e2e emulates 200% via root font-size + rem-only CSS.
- `visibilitychange` (`document.hidden`) plus `pagehide` cover minimise/tab switch on iOS Safari and Android Chrome.
- `prefers-reduced-motion` via `matchMedia`; Playwright `reducedMotion: 'reduce'` emulates it.
- **Back navigation (ADR 0009).** `history.pushState(state, unused)` with no URL argument keeps the current URL (query included) and does
  not fire `popstate`; `popstate` fires on traversal between entries of the same document (MDN History API: pushState, popstate event).
  Chromium treats the Android back button / Escape as a *close request*: an open modal `<dialog>` gets `cancel` (skipped without recent
  user activation, then only `close`) and no history traversal happens (Chrome "Close requests for CloseWatcher, `<dialog>`, and popover"
  intent to ship; developer.chrome.com "Platform controls dismiss dialog"; MDN CloseWatcher). Firefox is adding the same; WebKit has no
  back button, the iOS edge swipe traverses history → our `popstate` path. Hence both paths (dialog `close`, `popstate`) map to cancel.
  Playwright `page.goBack()` traverses history (popstate path) in both engines; the close-request path is covered by `dialog.close()`
  without a return value in e2e and by the owner on Android if available.
- `touch-action: manipulation` disables double-tap-to-zoom on the element while keeping pinch zoom (MDN `touch-action`); applied to
  buttons and labels only, never to the root, so page zoom stays available (AC-13).
- `<dialog>` opened with `showModal()` is rendered in the top layer, outside the app shell, so the shell's `env(safe-area-inset-*)`
  padding does not apply to it; it needs its own margins and `max-height` (UA default `max-height: calc(100% - 2em - 6px)` ignores insets).

## Prototype
None needed: no hypothesis requires a spike (no camera in 000).
