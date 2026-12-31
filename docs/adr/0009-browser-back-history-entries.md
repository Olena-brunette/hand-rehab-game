# ADR 0009: Browser/system Back — one history entry per screen, no router

- Status: proposed (partially supersedes 0006: the "Browser Back exits the app" consequence)
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
ADR 0006 keeps `screen` in the app reducer and accepted that browser Back / the Android back gesture / the iOS edge swipe leaves the page.
The plan UX review (specs/000-project-setup/reviews/plan-ux-accessibility-reviewer.md) and the clinical review (N3) ask that Back behave
like the in-app «Назад», because a player with limited hand control will use the system gesture to stop, and stopping must be one action
and never a loss (specs/constitution.md I, IV; spec AC-7, AC-8, AC-12). Constraints that stay: the reducer is the single source of truth,
no router dependency (constitution VI), the URL and the `?input=sim` query are never changed (AC-14, ADR 0008), no deep links.

Platform facts (checked against docs, research.md "Back navigation"): `history.pushState(state, '')` without a URL argument keeps the
current URL and does not fire `popstate`; `popstate` fires when the user traverses to another entry of the same document. In Chromium
(Android back, desktop Escape) a modal `<dialog>` receives the back press as a *close request*: it fires `cancel` (which may be skipped
without recent user activation, in which case only `close` fires) and the history entry is not traversed.

## Options considered
1. **Keep 0006 (Back exits)** — zero code; Back mid-task drops the player out of the app (progress is saved, but the stop action is
   surprising and the room/frame is lost). Rejected by both plan reviews.
2. **History entries per screen, own ~60-line `platform/nav-history.ts`** — the reducer decides the screen; the module mirrors it into
   history with `pushState`/`history.back()` and turns `popstate` into the same domain events as «Назад». URL untouched. No dependency.
3. **Hash routing** — URL reflects the screen; two sources of truth, interferes with `?input=sim` and reload restore (ADR 0006 option 2).
4. **react-router 7** — a dependency for five screens; same two-sources problem.

## Decision
Option 2.
- **Depth model.** Every screen of 000 is one step from the station, so history has at most two app entries: the base entry
  (`state = { km: 1, depth: 0 }`, station) and one screen entry (`{ km: 1, depth: 1 }`). On boot the app `replaceState`s the base entry;
  if the restored entry already has `depth: 1` (reload on a screen entry), it calls `history.back()` once; the browser either fires a
  `popstate` (swallowed) or loads the base entry afresh (which boots normally at `depth: 0`), so the station is always the base entry.
  Otherwise (`history.state` null or foreign) the current entry becomes the base entry.
- **Reducer → history.** After a dispatch the nav module compares the previous and next `screen`:
  station → other: `pushState({km:1, depth:1}, '')`; other → other: `replaceState` (same depth); other → station by an in-app action:
  `history.back()` with an `expectPop` flag, the resulting `popstate` is swallowed. No URL argument is ever passed.
- **history → reducer (`popstate` not expected).** The module dispatches `NAV_BACK`; the reducer maps it exactly like the screen's own
  «Назад»: room/history/settings → station; game frame in any lifecycle → `LEAVE` (lifecycle table in contracts/game-module.md) → station;
  reminder open → same as «Назад» (the reminder never blocks «Назад», AC-5).
  **Dialog open** (`reset-confirm`, `repeat-confirm`): `NAV_BACK` = cancel (as Escape), the screen stays, and the module re-pushes the
  `depth:1` entry so the next Back again means «Назад». A dialog `close` event without the confirm return value is also treated as cancel,
  which covers the Chromium close-request path where no `popstate` fires.
- **Station Back** has no app entry to pop, so the browser leaves the page (normal browser behaviour; all state is already saved).
- **Forward** to a `depth:1` entry while on the station is swallowed with `history.back()`; Forward never reopens a screen.
- The current depth is exposed in `__rehabTest.getState().nav.depth` (contracts/rehab-test-api.md).

## Consequences
- Back, Android back and the iOS edge swipe behave like «Назад»; a dialog is cancelled first; nothing is credited or penalised (AC-7, AC-8).
- One more platform module with unit tests (pure diff function `navOps(prevScreen, nextScreen)`) and e2e (`page.goBack()` from every
  screen and state, URL and `?input=sim` unchanged, station Back leaves to the previous page).
- Later features with deeper screens (e.g. calibration inside a room) extend the depth model in their own ADR.
- Rollback: delete the module and its effect hook; behaviour returns to ADR 0006 option 1.
