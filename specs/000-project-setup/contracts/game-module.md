# Contract: GameModule and the common frame lifecycle (v1, plan v3)

Module: `src/domain/game-module.ts` (types, pure) and `src/view/frame/` (rendering). FR-11: one contract by which a game supplies name,
task text, field, progress and completion to the frame, can offer skip and easing, and produces levels deterministically
(src: SW#4; specs/constitution.md I, V). No real generator, skip or easing is built in 000; the test-only check module
(`src/games/check/`) is the only implementation.

## Module interface
```ts
import type { GameId, ModuleId, Seed, MessageRef, MovementId } from './ids';
// MovementId = string, defined by each game's own spec; 000 defines no movements.

export interface Progress { readonly done: number; readonly total: number } // 0 <= done <= total, total >= 1, bounded (constitution I)

/** MessageRef = { key: MessageKey; params?: Record<string, string | number> } — text always from the dictionary (AC-1). */
export interface GameModule<C, S, Settings> {
  readonly id: ModuleId;
  readonly generatorVersion: number;            // integer >= 1; bump on any change that alters output for the same inputs
  readonly nameKey: MessageRef;                 // mode name shown in the frame (AC-4)

  /** Pure, deterministic, total: same inputs -> deep-equal output; never throws, never hangs (bounded retries,
   *  then a guaranteed-valid fallback template). No Date, Math.random, I/O. (SW#4, constitution V) */
  generate(gameId: GameId, level: number, seed: Seed, settings: Settings, generatorVersion: number): C;
  /** Solvability, distinctness, admissible parameters; used by generate() internally and by tests.
   *  MUST return false if the challenge requires any movement in disabledMovements(settings). */
  validate(challenge: C, settings: Settings): boolean;
  /** Movements the challenge asks the player to perform (empty for the check module). */
  movementsOf(challenge: C): ReadonlyArray<MovementId>;
  /** Movements the settings switch off (empty for the check module). */
  disabledMovements(settings: Settings): ReadonlySet<MovementId>;
  /** Runtime guards for restoring persisted JSON (A-4). */
  isChallenge(x: unknown): x is C;
  isTaskState(x: unknown, challenge: C): x is S;

  initialTaskState(challenge: C): S;
  /** Pure reducer for one input event. Must ignore events that do not apply. */
  reduce(challenge: C, state: S, input: InputEvent): S;
  progress(challenge: C, state: S): Progress;
  isComplete(challenge: C, state: S): boolean;
  taskText(challenge: C, state: S): MessageRef; // short task text (AC-4)

  defaultSettings: Settings;
  isSettings(x: unknown): x is Settings;

  /** Optional hooks shown by the frame only if present and available (FR-11, constitution I). */
  skip?: { available(challenge: C, state: S, settings: Settings): boolean };          // frame: completes nothing, credits nothing,
                                                                                       // generates the next variant at the same level
  ease?: { available(level: number, settings: Settings): boolean;
           apply(level: number, settings: Settings): { level: number; settings: Settings };
           /** true iff `after` is not harder than `before` on every difficulty dimension the module has. Required with ease. */
           notHarder(before: Settings, after: Settings): boolean };

  /** React view of the field. Receives read-only data and an `onInput` that feeds the same reducer path as the InputSource. */
  Field: React.ComponentType<FieldProps<C, S>>;
}

export interface FieldProps<C, S> {
  challenge: C; state: S; reducedMotion: boolean; disabled: boolean;
  onInput(e: InputEvent): void;
}
```
### Rule: disabled movements are never generated (constitution I)
- `generate(gameId, level, seed, settings, v)` shall return a challenge `c` with `movementsOf(c) ∩ disabledMovements(settings) = ∅` for every
  input, including its bounded-retry fallback template (the fallback is chosen from templates that use only permitted movements).
- `validate(c, settings)` shall return `false` for any `c` that needs a disabled movement; `generate` never returns a challenge that fails
  `validate` with the same settings.
- Settings that leave no permitted movement for the game are invalid: `isSettings` returns `false`, the settings UI of a later feature
  must not offer that combination, and the frame never passes such settings to `generate`.
- When settings change while a task exists, the frame re-validates the stored challenge with the new settings; if it fails, the task is
  replaced by a newly generated one at the **same level** (no credit, no history, nothing lowered).

### Rule: no dead controls in the field (AC-4, AC-13; T-917)
- `FieldProps.disabled` is `true` in every state except `active` with the reminder closed. While it is `true`, a field may show its
  content (e.g. the board or the target), but no control that looks pressable: such a control is not rendered, rather than rendered
  disabled or dimmed. Content that stays visible must not look like a button.
- The module does not explain how to start: the frame shows the start line in every game (see "Frame controls by state").

### Rule: easing is never harder (constitution I)
The frame accepts an `ease.apply` result only if **all** hold, otherwise it changes nothing and logs `[rehab] ease rejected <gameId>`:
1. `1 <= after.level <= before.level`;
2. `isSettings(after.settings)` and `disabledMovements(after.settings) ⊇ disabledMovements(before.settings)` (easing never re-enables a
   movement the player switched off);
3. `ease.notHarder(before.settings, after.settings) === true`;
4. module-independent load proxy: for the same seed, `progress(generate(after), initial).total <= progress(generate(before), initial).total`.
Repair progress is unaffected because it derives from history (data-model.md).

### Shared contract tests (`src/domain/testing/generator-contract.ts`)
- `assertGeneratorContract(module, { seeds: 1000, levels: [1, 2, 10, 100], settingsSamples })` — determinism, validity, boundedness and,
  for **every** settings sample, the disabled-movement rule above. `settingsSamples` = `defaultSettings` plus, for each movement the module
  can generate, a sample that disables it (and pairwise combinations while at least one movement stays permitted); each later game supplies
  them from its spec.
- `assertEaseContract(module, { seeds, levels, settingsSamples })` — runs only if `ease` exists; checks rules 1–4 for every sample.
- In 000 the check module has no movements and no ease, so both helpers are additionally proven by their own unit tests against two
  test-double modules in `src/domain/testing/generator-contract.test.ts`: a compliant one with two movements and an ease hook (helpers
  pass) and violating ones (generates a disabled movement; fallback uses a disabled movement; ease raises level; ease returns harder
  settings by `notHarder`; ease re-enables a movement; ease raises `total`) — each must make the helper fail. The frame's acceptance rule
  is unit-tested in `src/domain/ease.test.ts` with the same doubles (rejected result → state object unchanged, no write).

## Registry
`src/games/registry.ts` exports `rooms: ReadonlyArray<{ gameId: GameId; nameKey; Icon; module?: GameModule }>` in station order.
In 000 every `module` is `undefined` → «Ремонтується». In test mode `main.tsx` passes `{ checkModule }` to the app; the frame can host it
under any `gameId` (`__rehabTest.openCheckTask(gameId)`), its history entries carry `moduleId: 'check'` and live only in the sim DB.

## Check module (test-only, A-1)
- Challenge: `{ steps: 3, variant: seed % 1000 }`; `generatorVersion: 1`; task text «Тестове завдання: зроби 3 кроки» (dictionary, labelled test).
- Field: a «Зробити крок» button (≥ 44×44), shown only while the field is not `disabled` → `{ type:'action', name:'step' }`; progress `done/3`; complete at 3.
- `movementsOf` → `[]`, `disabledMovements` → empty set, no `ease`, no `skip`.
- Contract test runs it through `assertGeneratorContract(module, { seeds: 1000, levels: [1, 2, 10, 100], settingsSamples: [{}] })`
  (determinism, validity, boundedness) — the helper is reused by every later game with movement-disabling samples.

## Lifecycle state machine (pure, `src/domain/lifecycle.ts`)
| From | Event | To | Effects (persisted atomically where noted) |
|---|---|---|---|
| — (no task) | `OPEN(gameId)` | `ready` | generate task (level, seed); save game |
| `ready`, `interrupted` | `START` | `active` | reminder opens (AC-5); save |
| `active` | `INPUT(e)` | `active` / → `COMPLETE` | module.reduce; save taskState; if `isComplete` → `COMPLETE(taskId)` once |
| `active` | `COMPLETE(taskId)` | `completed` | **one tx:** history `put(id = taskId)` + game save (AC-6) |
| `active` | `PAUSE(reason: 'player' \| 'hidden' \| 'input-lost')` | `paused` | pause screen + reminder (AC-5, AC-7, AC-16); save |
| `paused` | `RESUME` | `active` | taskState unchanged (AC-5) |
| `active`, `paused` | `REPEAT_REQUEST` | (dialog) | confirm dialog; cancel → no change (AC-4) |
| `active`, `paused` | `REPEAT_CONFIRMED(token)` | `ready` | same challenge, `initialTaskState` (AC-4) |
| `completed` | `REPEAT(taskId)` | `ready` | same level, same seed, new `taskId` (AC-4) |
| `completed` | `NEXT_LEVEL(taskId)` | `ready` | `level + 1`, new seed, new task; save (AC-6) |
| `active`, `paused` | `LEAVE` | `interrupted` | no history, no credit, in-task progress kept; save (AC-7) |
| `ready` (not started) | `LEAVE` | `ready` (unchanged) | same task kept (taskId, seed, challenge); nothing written except the screen change; not "interrupted", no message |
| `interrupted` | `LEAVE` | `interrupted` (unchanged) | no write |
| `completed` | `LEAVE` | `completed` (unchanged) | history already holds exactly one entry; nothing new written; on return the completed view with «Наступний рівень»/«Повторити» is shown for the same `taskId`, so idempotency still holds (AC-6) |
| any | `RESET_REQUEST` | (dialog) | confirm dialog names the game (AC-8) |
| any, dialog open | `DIALOG_CANCEL` (cancel button, Escape, backdrop, dialog `close` without confirm, browser Back) | unchanged | dialog closes, nothing else (AC-4, AC-8, ADR 0009) |
| any, no dialog | `NAV_BACK` (browser/system Back, ADR 0009) | as `LEAVE` | identical to «Назад» on that screen |
| any | `RESET_CONFIRMED(gameId, token)` | `ready` | that game only: `level = 1`, new seed, new task; history untouched (AC-8) |
| `active` (reload) | `RESTORE` | `paused` | restored task shown on pause screen when opened (AC-9) |

Events that do not match the table (wrong state, stale `taskId`, consumed token) return the same state object; no write happens.
`LEAVE` is caused by «Назад», «До станції» and `NAV_BACK`; it never produces failure text, penalty or credit in any state.
«Продовжити ремонт» (data-model.md "Start/continue label") targets only tasks in `interrupted` or `paused`; a left `ready` or `completed`
task is not a continue target.

## Frame controls by state (AC-4, AC-16)
| State | Controls (all ≥ 44×44, each performs its action) |
|---|---|
| `ready` / `interrupted` | «Почати» / «Продовжити», «Почати з першого рівня» |
| `active` | pause, «Повторити», «Почати з першого рівня» (visually separated group) |
| `paused` (pause screen) | «Продовжити», «Назад», «Почати з першого рівня» + reminder card |
| `completed` | text feedback, «Наступний рівень», «Повторити», «До станції» |
Always: «Назад» top, «До станції» bottom, mode name, level, task text, field slot, progress (text, not colour only).
Start line: in `ready` and `interrupted` the frame shows one line that names the button to press: «Щоб почати, натисни «Почати».»
(`frame.startHint`) or «Щоб продовжити, натисни «Продовжити».» (`frame.continueHint`). It is plain text in the middle, after the task
text and before the field slot, outside the `role="status"` region. No other state shows it.

### Frame layout (AC-4, AC-5, AC-12, AC-16)
The frame is a `100dvh` grid `header / middle / footer` inside the safe-area-padded shell. **Header and footer never scroll; only the
middle scrolls** (`overflow-y: auto`, `min-height: 0`).
- Header (fixed): «Назад» (start), **task progress** (centre, text «Готово: {done} з {total}», key `frame.progress`, shown whenever a task
  exists, incl. `ready` and the pause screen), and in `active` the pause button (end). Wraps onto a second line at 200% text rather than
  truncating; progress therefore stays visible at any text size.
- Middle (scrolls): title row (mode name `h1` + level on one row), task text, start line (`ready`, `interrupted`), field slot or reminder; on the pause screen: heading
  «Пауза» and the reminder card.
- Footer (fixed): state controls from the table above with the reset group visually separated; «До станції»; on the pause screen
  «Продовжити», «Почати з першого рівня», «До станції». At 200% text the footer buttons wrap into rows; they are never moved into the
  scrolling middle.
- Landscape / wide container (≥ 620 px, Appendix A): two columns, field column (middle content, **reminder placed here**) and control
  column (header/footer controls stacked, never scrolling). The reminder therefore never sits on top of, or pushes out, pause controls.
  In this layout progress is the **last item of the title row** in the field column, and the title row is `position: sticky; top: 0`
  inside the field-column scroller, so progress stays in view while the middle scrolls (e.g. at 200% text).
- Buttons: `touch-action: manipulation` (no double-tap zoom on fast taps; pinch zoom kept).

#### Pinned frame metrics (100% text, 16 px root; games budget their fields on these; e2e measures them)
| Element | Stacked layout (container < 620 px) | Two columns (container ≥ 620 px) |
|---|---|---|
| Service button | height 44 px (2.75rem), inline padding 12 px (0.75rem), label one line | same |
| Test-mode marker (sim only) | first shell row, one line, **24 px** (1.5rem line, no padding) | **first item of the control column** on the game frame (24 px); first shell row on other screens |
| Header | **60 px**: one row, padding-block 8 px, «Назад» · progress · pause | no header row: «Назад» + pause share the first button row of the control column |
| Footer | **max 2 rows = 112 px** (padding-block 8 px, row gap 8 px). Row 1: module service controls (e.g. «Полегшити», «Пропустити») then the state's primary controls («Почати» / «Продовжити» / «Повторити» / «Наступний рівень»); row 2: reset group «Почати з першого рівня» at the start in its own outlined container, «До станції» at the end (≥ 16 px apart). Pause screen: row 1 «Продовжити», row 2 reset + «До станції». | no footer row: control column, see next row |
| Control column | — | width **240 px**, gap to the field column **12 px**, full shell height, never scrolls; items top to bottom: marker (sim), «Назад» · pause, service controls, state controls, reset group, «До станції» (pushed to the bottom); one button per row except the first; item gap 8 px, **16 px before the reset group** |
| Middle text | title row **28 px** (`h1` 1.25rem / 1.75rem; level 1rem inline); task text and start line 22 px per line; text lines with no gap between them; **8 px** before the field slot | same; title row also carries progress (end) |
| Shell padding | `max(0.75rem, safe-area inset)` per side | same |
Width rule: footer row 1 holds up to three buttons and row 2 two buttons within a 366 px shell (390 px viewport); a module that adds
footer buttons must keep its labels within that row (e2e: footer `clientHeight` ≤ 112 at 390×844, 100% text). Control column: at
844×390 the active game state with two service controls is 24 + 6×44 + 5×8 + 16 = **344 px ≤ 357 px** (margin 13). At 200% text these
metrics do not hold; the header and footer wrap (never scroll) and the middle shrinks.

**Storage notice at 200% text (T-911):** the notices share one scrolling area and the middle keeps at least one control plus one line of
text (4.125rem) at 390×844 and 844×390. Portrait: the area sits above the frame, and header and footer give up spare padding. Short landscape
(shell < 24rem high, e.g. 844×390 at 200% text, but also 750×342 at **100%**): start column = notices, then all frame controls in wrapping rows
with 4 px (0.25rem) inline padding; end column = marker, progress, then the scrolling middle. So with a notice at 750×342 / 100% the progress is
always visible but not in the title row.

**Small phones at 200% text (T-912), with or without a notice.** px below are measured at 200% text. Controls stay in DOM order, 8 px apart.
- Portrait (e.g. 390×664, 375×553, 360×640): progress line, «Назад» · «Пауза», middle, then the footer as one wrapping group.
- Landscape (e.g. 750×342, 667×331): the short landscape columns above, also without a notice. 844×390 without a notice is not included.
- What does not fit scrolls in this order: notices (at least one dismiss button high), then footer controls. «Назад», «Пауза» and «Продовжити»
  stay in view. The middle keeps a control plus a line of text (132 px) at 390×664 and 750×342, and one control (88 px) on smaller phones.
- In the reminder on phones at large text the lines sit closer and «Зрозуміло» is as low as 44 px, so the title, the first line of text
  and the whole button fit in the lowest middle (102 px: 390×664 at 150% with a notice). It stays 8 px away from «Продовжити» (T-919).
- Measured limits (test-mode marker showing): with a notice at 375×553 the row «Почати з першого рівня» / «До станції» (when completed:
  «Повторити» / «До станції») needs scrolling. Beyond these phones, controls are
  cut by some px even after scrolling in two cases: portrait under 520 px high with a notice (560 px at about 330 px wide), landscape under
  326 px high (the footer controls below the first row).

### Which presses count (AC-3, AC-4, AC-5, AC-6, AC-8, AC-13, AC-16, AC-17; T-903, T-918, T-921, T-922)
Applies to every `Button` (`src/view/components/Button.tsx`, rule in `presses.ts`); games use it for their own controls.
- **General rule: after a pause of 500 ms (`FAST_SERIES_MS`), one tap that the browser delivers to a button always acts, whatever happened
  before it:** taps on other buttons, several contacts at once, a long press, a scroll. The pause is measured by event time from the
  previous press anywhere on the page to this one (a "calm" press); no timer runs and nothing shows a countdown.
- **Its one limit: a leftover never acts.** A click is matched to the `pointerdown` that caused it, and is ignored if that press was on
  another button or began before this button was rendered.
- **Quick taps act too.** Without a pause a click acts if its press was on the button, or if no waiting press can explain it. A press
  beside the button that the browser hands to it also acts, but in a fast series not inside the place of the last activated button when
  that button has gone. The later clicks of a mouse multi-click act only on the button where it began.
- **A fast series never discards anything.** The confirm buttons of `ConfirmDialog` («Скинути рівень», «Почати знову»; prop
  `confirmsDiscard`) also ignore every press that is not calm. Ignored presses count as the previous press. If several presses could have
  caused the click, the quickest decides.
- Keyboard and assistive-technology clicks (`detail` 0) always act at once.
- **One key press activates one control once, however long it is held.** The repeated `keydown`s of a held Enter (`event.repeat`) are
  cancelled on every `<button>` of the page, a plain one such as a room card included, also when focus has moved to another button. The
  next press after the release acts at once. Space acts on release, as in the browser; the repeats of Tab and other keys are left alone.

## Reminder (AC-5, A-7)
`ReminderCard` is **never an overlay and not a dialog**: a non-modal `<section role="region" aria-labelledby="reminder-title">` rendered in the
scrolling middle (field slot on START, pause screen middle on PAUSE), so it cannot cover «Назад» or the pause controls. One large close
button («Зрозуміло»). On open, focus moves to «Зрозуміло» (AC-17 "focus into it"); there is **no Tab trap**: Tab / Shift+Tab leave the
card normally, so «Назад», pause and the pause-screen controls stay one action away by keyboard, touch and mouse (AC-5, AC-16; plan
"Spec interpretation"). The app never moves focus out of the card programmatically while it is open. Escape also closes it. While it is
open, the field gets `disabled: true` (`FieldProps`), so it shows no pressable control, and the reducer ignores `INPUT`, so nothing can be credited.
On close, focus returns per the focus-restore rule below.
«Зрозуміло» is described by the reminder text (`aria-describedby`) and is sticky at the bottom edge of the middle (T-919): the card opens
whole if it fits the middle, else from its title on, always with the whole button in view. The button follows the text in the flow, so at
the end of the scroll it covers none of it; on the short stacked frame (844×390 at 200% text) it sits beside the text. Nothing scrolls
smoothly, and a notice that comes or goes does not scroll the open reminder.

## Focus restore (AC-17)
On closing a dialog or the reminder, focus goes to the first of: (1) the opener, if still connected, visible and enabled; (2) the first
focusable control of the current field slot, or on the pause screen «Продовжити»; (3) the screen `h1` (`tabindex="-1"`). Example: the
reminder opened by «Почати» returns focus to the first field control («Зробити крок» in the check module, which appears as the reminder
closes), because «Почати» no longer exists in `active`; the reminder opened by pause returns focus to «Продовжити». The same rule applies
when a lifecycle change takes the focused control away: on completion the field control is removed, so focus goes to the `h1`, while
the middle scrolls just enough to show the praise (T-919); once the player has scrolled, nothing scrolls it back. The next task opens at its
title. Unit-tested as a pure `pickRestoreTarget()`; e2e per state.

## Exercise events (log)
The frame logs transitions as `[rehab] lifecycle <from>→<to> <gameId> <event>` via `src/platform/log.ts` (no data beyond ids and levels).

## Changelog
- 2026-12-31 — T-922: a held Enter activates one control once.
- 2026-12-30 — T-921: a calm tap always acts; the place of a button that has gone matters only in a fast series.
- 2026-12-30 — T-918: which presses count; the confirm buttons ignore a fast series.
- 2026-12-30 — T-917: no pressable-looking control in a `disabled` field; the frame's start line in `ready` and `interrupted`.
- 2026-12-26 — plan v3: header carries task progress (stacked) / sticky title row carries it (two columns); pinned frame metrics
  table (header 60, footer max 2 rows 112, control column 240 + 12, marker 24, title row 28, text lines 22, 8 px before the field) that
  game budgets rest on (UX re-review of 001).
