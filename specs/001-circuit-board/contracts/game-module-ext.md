# Contract extension: GameModule v1.1, eased-board acceptance and frame/app events (additive to specs/000-project-setup/contracts/game-module.md)

Version 4 (plan v4). Decision: docs/adr/0012-game-module-contract-v1-1-additive.md. Every member below is **optional**; a v1 module (the
test-only check module) is unaffected. Nothing in v1 changes meaning. v1 of this extension had `Panel` and `layout: 'orientation'`; both are
**dropped** — a module renders its own controls inside its field, and the frame keeps the single 000 layout rule.

## Additional optional module members
```ts
/** Generic difficulty description of one challenge; the frame compares profiles without knowing the game. */
export interface DifficultyProfile {
  level: number;                     // level number the challenge belongs to
  total: number;                     // = progress(c, initialTaskState(c)).total (steps)
  minTargetPx: number;               // smallest game-target visual size (CSS px)
  tolerancePx: number;               // drop tolerance margin (CSS px)
  similarity: number;                // 0 = all distinct; higher = more similar shapes
  hintsOn: boolean;
  mechanics: ReadonlyArray<string>;  // module-defined mechanic ids
  easedDepth: number;                // 0 = normal make-up; 1…4 = easing depth
  atFloor: boolean;                  // the challenge is the module's floor make-up
}

export interface GameModuleV11<C, S, Settings> extends GameModule<C, S, Settings> {
  /** Short band label for `challenge` (e.g. «помірний»); the frame renders it on the title row after the level number as
   *  `frame.title.levelBand` «Рівень {level} · {band}» (AC-9). Absent → the title row shows the level only (v1). */
  levelBand?(challenge: C): MessageRef;
  /** Extra task lines under taskText, e.g. the mechanics line (AC-9). Плата returns exactly one line (mechanics), never the band. */
  taskDetails?(challenge: C, state: S): MessageRef[];
  /** Board-based easing (used by the frame instead of v1 `ease` when present). All members pure, deterministic, never throw. */
  easeBoard?: {
    profile(challenge: C): DifficultyProfile;
    lowerBoundPx(settings: Settings): number;                       // player's lower bound for game targets
    /** One easing step from `challenge`; at the floor: a new floor challenge from `seed`. Never raises level. */
    apply(challenge: C, settings: Settings, seed: Seed): C;
    /** The module's floor make-up at `level` (valid for every settings value; proved by the module's exhaustive test). */
    floor(level: number, settings: Settings, seed: Seed): C;
    /** Step back up after a completed eased challenge (Q1): the challenge for `nextLevel` one depth less eased than `completed`;
     *  null when `completed` was not eased (the frame then uses `generate`). */
    next(completed: C, nextLevel: number, settings: Settings, seed: Seed): C | null;
    /** A new challenge at the same level and easing depth as `current`, built for `settings` (used by SKIP and REPLACE_INCOMPATIBLE
     *  when `current` is eased; depth 0 → the frame uses `generate`). */
    reroll(current: C, settings: Settings, seed: Seed): C;
  };
  /** True when `next` is a visibly different arrangement from `prev` (AC-14, AC-16). */
  distinctFrom?(prev: C, next: C): boolean;
  /** False when `challenge` violates the current settings (AC-17); the frame then offers replacement, never replaces silently. */
  isCompatible?(challenge: C, settings: Settings): boolean;
  /** Section shown on the 000 settings screen under the module's name (AC-17). */
  SettingsSection?: React.ComponentType<{ settings: Settings; onChange(next: Settings): void }>;
  /** Minimum field-slot box the frame must provide at the two smallest viewports (checked in e2e). Плата: portrait 360×404, landscape 492×266. */
  minFieldBox?: { portrait: { w: number; h: number }; landscape: { w: number; h: number } };
}

/** FieldProps v1.1 (additive): the frame measures the field slot and passes it down. */
export interface FieldPropsV11<C, S> extends FieldProps<C, S> {
  box: { w: number; h: number };     // CSS px: field column width × (middle clientHeight − field slot offsetTop), via ResizeObserver
}
```
Плата: `movementsOf(board) = []` and `disabledMovements(settings) = ∅` — G1 defines no movement ids (its gesture option is an input
preference; buttons always work), so the 000 disabled-movement rule holds trivially and is still exercised by the shared helpers.

## Rule: eased-board acceptance (frame side, `src/domain/ease-board.ts`, B1)
Every result `after` of `easeBoard.apply(before, settings, seed)` is accepted only if **all** hold (profiles `b = profile(before)`,
`a = profile(after)`):
1. `a.level === b.level`;
2. `a.total <= b.total` and `a.total === progress(after, initialTaskState(after)).total`;
3. `a.minTargetPx >= b.minTargetPx` and `a.minTargetPx >= lowerBoundPx(settings)`;
4. `a.tolerancePx >= b.tolerancePx`; `a.similarity <= b.similarity`; `a.hintsOn` is true;
5. `a.mechanics ⊆ b.mechanics`;
6. `validate(after, settings) === true` (Плата: `validateBoard` OK, all invariants);
7. `movementsOf(after) ⊆ movementsOf(before)` and `movementsOf(after) ∩ disabledMovements(settings) = ∅` (000 rule);
8. strictly easier unless `b.atFloor`: at least one of `total <`, `minTargetPx >`, `tolerancePx >`, `similarity <`, `mechanics ⊂`, hints
   switched on; if `b.atFloor`: `a.atFloor` and `distinctFrom(before, after)` (new floor board, never the same board).
On any failure the frame logs `[rehab] warn ease-rejected <gameId> rule=<n>` and installs `easeBoard.floor(level, settings, seed)` instead
(it must pass rules 1, 3, 6, 7; note `easedFloor`) — **never a no-op and never the rejected board**. If the floor itself fails validation
(a module bug excluded by its exhaustive test) the frame logs `[rehab] error ease-floor-invalid <gameId>` and keeps the current board.

## Rule: step-up acceptance (frame side, Q1)
On `NEXT_LEVEL` after a completed challenge `c` with `profile(c).easedDepth = d ≥ 1`, the frame calls `easeBoard.next(c, L+1, settings, seed)`
and accepts result `n` only if: `profile(n).level === L+1`; `profile(n).easedDepth === d − 1`; compared with `g = generate(L+1, seed, settings)`
(same seed): `n.total <= g.total`, `n.minTargetPx >= g.minTargetPx`, `n.tolerancePx >= g.tolerancePx`, `n.similarity <= g.similarity`,
`n.mechanics ⊆ g.mechanics`; `validate(n, settings)`; rule 7 above. On failure → `floor(L+1, settings, seed)` (logged as above).
`d − 1 = 0` → `next` returns a normal board equal to `generate(L+1, seed, settings)`.

## Shared contract test (`src/domain/testing/ease-board-contract.ts`)
`assertEaseBoardContract(module, { seeds, levels, settingsSamples, presses: 6 })` — for every sample, level and seed: starting from
`generate(...)`, applies `apply` up to `presses` times and asserts each result passes the acceptance rule (incl. strictness), the floor is
reached in ≤ 4 presses, presses at the floor give distinct floor boards, nothing throws, determinism (same inputs → deep-equal); then, from
every depth reached, completes the board and checks `next` against the step-up rule down to depth 0. Its own test
(`ease-board-contract.test.ts`) runs it against a compliant double and against violating doubles (raises level; more steps; smaller
targets; below bound; narrower tolerance; more similar; hints off; extra mechanic; invalid result; movement outside the previous board or
disabled; not strictly easier; same board at floor; step-up skips a depth or exceeds the normal board) — each must make the helper fail.
`ease-board.test.ts` proves, with the same doubles, that the frame installs the floor board, writes no history and keeps the level.

## Lifecycle additions (pure, `src/domain/lifecycle.ts`)
| From | Event | To | Effects |
|---|---|---|---|
| `completed` | `NEXT_LEVEL(taskId, seedCandidates)` | `ready` | v1 effects; challenge = `easeBoard.next(current, L+1, …)` if the module has it and the completed board was eased (step-up acceptance), else `generate`; new seed = first candidate whose board `b` satisfies `distinctFrom(current, b)`; if none of the 16 do, **candidate 0** is used and `[rehab] warn distinct-seed-exhausted` is logged. |
| any with a task | `RESET_CONFIRMED(gameId, token, seedCandidates)` | as v1 | v1 effects (level 1, normal `generate`, easing depth cleared) + distinct seed rule. |
| `active`, `paused` | `SKIP(taskId, seedCandidates)` | `active` (from paused: `paused`) | new task (new `taskId`) at the **same level and same easing depth** (depth 0: `generate`; depth ≥ 1: `easeBoard.reroll`, accepted only if level and depth are equal, it is not harder than `generate` at that level (step-up comparisons) and valid; else floor), distinct seed rule; no history, no level change (AC-15). Note `skipped`. |
| `active`, `paused` | `EASE(taskId, seedCandidates)` | same state | new task at the same level from `easeBoard.apply(current, settings, seed)` → eased-board acceptance (floor fallback); distinct rule applies; no history; note `eased` / `easedFloor` (AC-15). |
| `ready`, `active`, `paused`, `interrupted` | `REPLACE_INCOMPATIBLE(taskId, seedCandidates)` | `ready` | new task at the same level and easing depth with current settings (`generate` or `easeBoard.reroll`, same acceptance as SKIP); no history (AC-17). |
| any | `GAME_SETTINGS_CHANGED(gameId, settings)` | unchanged | `module.isSettings` must pass; saved in `GameRecord.settings`; current task untouched (AC-17). |
| `completed` | `REPEAT(taskId)` | `ready` | v1, clarified: reuses the stored `challenge` snapshot (so an eased board replays as itself), new `taskId`, `initialTaskState` (AC-14). |

Stale `taskId`/token → same state, no write (v1 rule). `seedCandidates` come from `platform/seed.ts` (16 × `crypto.getRandomValues`).

## Frame layout requirements (additive to 000 "Frame layout")
- One layout rule: the 000 container query (≥ 620 px → field column + control column). The frame never switches on viewport orientation.
- Metrics: the 000 "Pinned frame metrics" (contracts/game-module.md) are the only chrome numbers games may budget on; this extension adds
  none to the frame chrome except that «Полегшити» and «Пропустити» take places in footer row 1 / the control column (see below).
- Mode name and level (with the `levelBand` label when the module has it) render on **one title row** (28 px) in the middle; then task text, `taskDetails` (22 px lines, no gaps), 8 px,
  the field slot. **Progress** follows the 000 rule: in the fixed header between «Назад» and pause (stacked), at the end of the sticky
  title row (two columns) — never below the field slot. Плата's note is not a frame line: it is rendered inside the field (Плата
  contract "View").
- The field slot reports `box` (`FieldPropsV11`) measured with a `ResizeObserver` on the field column and the middle scroller.
- Shell insets via custom properties: `--sai-top: env(safe-area-inset-top, 0px)` (and right/bottom/left) on `:root`; shell padding
  `max(0.75rem, var(--sai-*))`. E2E overrides the four properties with an injected style tag to emulate device insets.
- `minFieldBox` asserted by e2e at 390×844 (portrait value) and 844×390 (landscape value) with the iPhone insets injected, in sim mode
  (marker present), together with the 000 pinned metrics (header 60, footer ≤ 112, control column 240).
- «Полегшити» and «Пропустити» (service controls ≥ 44×44) in the active controls group (stacked: start of footer row 1 before «Повторити»;
  two columns: one row each after «Назад» · pause) and on the pause
  screen when `easeBoard`/`skip` is present; their notes go to the module's note area and live region.
- Incompatibility offer: when `isCompatible` is false and the task is not completed and not declined this session → inline region above the
  field (not modal, never covering «Назад»/pause) with text `frame.offer.incompatible`, buttons «Замінити плату» (→ `REPLACE_INCOMPATIBLE`)
  and «Залишити цю» (→ session decline).
- Field `disabled` becomes true on pause, reminder open, dialog open, offer interaction and lifecycle ≠ active — the Плата field cancels
  any gesture when it does (AC-6).

## Registry
`rooms` entry `plata` gets `module: plataModule` (production and test mode) → the station no longer shows «Ремонтується» for Плата (AC-1).

## Changelog
- 2026-12-26 — v3: budgets rest on the 000 pinned frame metrics; progress in the header (stacked) / sticky title row (two columns), not
  below the field; note rendered inside the Плата field; `minFieldBox` 360×404 / 492×266 measured in sim mode (UX re-review).
- 2026-12-26 — v4 (plan v4): optional `levelBand` hook (band on the title row; `taskDetails` stays the mechanics line, so budgets are
  unchanged); distinct-seed fallback fixed to candidate 0 (the "candidate 15" sentence removed).
