# ADR 0006: Navigation — no router; the current screen is domain state

- Status: proposed; partially superseded by 0009 (browser/system Back handling)
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
Screens: station, room ("under repair"), game frame, history, settings (spec FR-2..FR-7). Rotation/resize must keep screen, dialog,
level and task (AC-12). `__rehabTest.getState()` must report the current screen (AC-14). No deep links or sharing are required;
the app is a single offline-capable SPA later (S5).

## Options considered
1. **No router: `screen` is a field of the app state** (reducer) — zero deps, screen survives re-render/resize trivially, testable as pure state.
   Browser Back / Android back gesture leaves the page instead of going to the previous screen.
2. **Hash routing (own ~30 lines, `hashchange`)** — browser Back works, URL reflects screen; adds two sources of truth (URL and state),
   interacts with the `?input=sim` query and with restore on reload.
3. **react-router 7** — full router, a dependency for five screens.

## Decision
Option 1. `screen: { name: 'station' } | { name: 'room', gameId } | { name: 'game', gameId } | { name: 'history' } | { name: 'settings' }`
lives in the app reducer. On reload the app opens the station (the active task is offered via «Продовжити ремонт», AC-2/AC-9).
In-app «Назад» and «До станції» are the navigation; focus moves to the new screen heading (AC-17).

## Consequences
- ~~Hardware/browser Back exits the app page.~~ Superseded by ADR 0009: one history entry per screen (URL untouched), `popstate` dispatches
  the same events as «Назад», Back with an open dialog cancels it, Back on the station leaves the page. The rest of this ADR (no router,
  `screen` in the reducer as the single source of truth, station on reload) stays in force.
