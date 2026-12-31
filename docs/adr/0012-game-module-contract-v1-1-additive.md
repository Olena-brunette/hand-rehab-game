# ADR 0012: Game module contract v1.1 — additive hooks for task details, board-based easing with frame-side acceptance, distinct seeds, settings and field box

- Status: proposed; revised 2026-12-26 with plan v2
- Date: 2026-12-26
- Feature: 001-circuit-board

## Context
000 defines `GameModule` v1 (specs/000-project-setup/contracts/game-module.md). G1 needs things v1 does not express:
easing that is "strictly easier than the **current** board" and repeatable to a floor (AC-15, A-11) — v1 `ease.apply(level, settings)` only
sees the level; a next/reset board "different from the previous" (AC-14, AC-16) — v1 `generate` cannot see the previous board and the
constitution fixes its signature; a tray and rotate controls in the frame's control panel (AC-18); a task text that names each mechanic
(AC-9); per-game settings in the settings screen and an offer to replace an incompatible board (AC-17); portrait tablets stacked rather
than side by side (AC-18 vs the 000 rule "container ≥ 620 px → side by side"). 000 is not implemented yet; its contracts say later features
extend, never break.

## Options considered
1. **Change v1 signatures** (e.g. `ease.apply(challenge, …)`) — breaks the 000 contract and its check module.
2. **Additive optional hooks (v1.1)** — v1 modules (check module) keep working; the frame uses a hook only when present.
3. **G1-specific code inside the frame** — couples the frame to one game; S2–S4 would repeat it.

## Decision
Option 2. Optional members (full types in specs/001-circuit-board/contracts/game-module-ext.md):
`taskDetails`, `easeBoard { profile, lowerBoundPx, apply, floor, next, reroll }`, `distinctFrom`, `isCompatible`, `SettingsSection`,
`minFieldBox`; `FieldProps.box` (field slot size measured by the frame). Lifecycle events that create a new board (`NEXT_LEVEL`,
`RESET_CONFIRMED`, `SKIP`, `EASE`, `REPLACE_INCOMPATIBLE`) carry `seedCandidates: Seed[16]` from the platform, and the pure lifecycle takes
the first candidate whose board passes `distinctFrom(current, next)`. New app event `GAME_SETTINGS_CHANGED`.
No IndexedDB schema change: per-game settings already live in `GameRecord.settings` (validated by the module) and boards in
`ActiveTask.challenge`.

**Eased-board acceptance (frame side).** The 000 rule "an eased result is accepted only if never harder" is extended to board-based easing
without the frame knowing the game: modules expose a generic `DifficultyProfile` (level, total steps, smallest target, tolerance,
similarity, hints, mechanics, easing depth, floor flag). The frame accepts an `easeBoard.apply` result only if: same level; total ≤;
smallest target ≥ before and ≥ the player's lower bound; tolerance ≥; similarity ≤; hints on; mechanics ⊆; `validate` true; movements ⊆ and
none disabled; strictly easier unless already at the floor (then a distinct floor board). On failure it installs `easeBoard.floor(level, …)`
(never a no-op, never the rejected board) and logs the rule. Step-up after a completed eased board (`easeBoard.next`) is accepted only if
it is at level + 1, exactly one depth less eased, not harder than the normal board at that level, and valid; skip/replace of an eased
board (`easeBoard.reroll`) keeps level and depth. A shared `assertEaseBoardContract` helper (with violating test doubles) proves both the
module and the frame rule, like the 000 `assertEaseContract`.

**Dropped from v1 of this ADR:** `Panel` and `layout: 'orientation'`. They made the frame switch on viewport orientation while 000 switches
on container width (≥ 620 px) — the two disagreed at 768×1024. Now the frame keeps the single 000 rule, and a module arranges its own
controls inside its field from the box it is given.

## Consequences
- The 000 implementation must route these events/hooks, measure the field slot, render title + level on one row and expose safe-area
  insets as `--sai-*` custom properties; tasks for 001 include the frame changes, tested with the check module (v1 path) and Плата (v1.1).
- `__rehabTest` becomes version 2 (additive `plata` namespace).
- Later games reuse the same hooks and the same acceptance helper; a game whose difficulty does not map onto `DifficultyProfile` needs a
  new ADR rather than bypassing the check.
