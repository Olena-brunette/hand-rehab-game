---
feature: 001-circuit-board
title: Mini-game G1 «Плата» — circuit board assembly (slice S1)
version: 3
created: 2026-12-26
---

# Spec: Mini-game G1 «Плата» — circuit board assembly (slice S1)

> WHAT and WHY. No technologies, libraries, files, APIs.

## Context and goal
«Космічна майстерня» lets an adult practising fine motor skills after a hand injury do varied hand tasks inside a programme already
agreed with their specialist (src: .source-docs/space-workshop-harness.md#1; docs/knowledge/users.md). G1 «Плата» is the first real
room (slice S1): the player assembles a working board from parts, connects contacts and routes a wire to the matching socket, by touch,
pointer or keyboard, without a camera (src: .source-docs/space-workshop-harness.md#3 G1, #6 step 1).

G1 is framed as a **precision and coordination game**; it makes no claim about which anatomical movement is trained or measured
(src: docs/knowledge/decisions.md D-10 Q-09). Difficulty grows through number of parts, similar shapes, smaller targets (never below a
player-set lower bound), rotation, wires, obstacles and order — never through physical load (src: .source-docs/space-workshop-harness.md#3
intro, #3 G1, #4; specs/constitution.md I).

This feature plugs the game into the station, frame, lifecycle, saving, reset, reminder and test mode defined by
`specs/000-project-setup/spec.md` and does not redefine them. It replaces the «Ремонтується» screen of the Плата room with the real game.

Benefit: a playable board on every visit, with unlimited fresh variants, that the player can always ease, skip, pause or restart, and
whose progress is never lost or double-counted.

## Users
- **Player** — adult after a hand/finger injury, the only in-app role (src: docs/knowledge/users.md; docs/knowledge/decisions.md D-01, D-10 Q-06).
- **Automated checker / QA** — plays boards in test mode without a hand (src: .source-docs/space-workshop-harness.md#5, #7 items 3–4).
- **Owner** — checks by hand on her phone and a computer (src: docs/knowledge/decisions.md D-09).

## Terms
- **Board** — one challenge: a field with slots (places for parts), the parts tray, and at higher levels contacts, sockets, wires,
  obstacles and a required order. Each board comes from a game level, a seed, the game settings and a generator version.
- **Part** — a movable element; it matches exactly one slot. **Lock** — a part accepted in its slot; it no longer moves.
- **Game target** — a part, slot, contact, socket or free cell that the player aims at. **Service control** — any other button
  (rotate, undo, «Полегшити», «Пропустити», frame controls); always at least 44×44 CSS px (src: .source-docs/space-workshop-harness.md#2;
  specs/constitution.md IV).
- **Hit area** — the area in which a tap or drop on a game target counts. **Tolerance** — how close to the slot a dropped part must be
  to count; the hit area of a slot covers at least its tolerance.
- **Hints** — visible guidance which slot fits which part (a matching outline in the slot, including the required orientation).
- **Tray spot** — the part's own starting place in the tray. **Available position** — a place in the field, inside the visible area, not
  covering a slot, another part or a service control, from which the part can be picked up again.
- **Mechanic** — one of: rotation, wire routing, obstacles, required order. Number of parts, shape similarity and target size are
  parameters, not mechanics.
- **Waypoint** — an optional intermediate free cell the player picks while routing a wire; **segment** — the route between two
  consecutive points (contact, waypoints, socket).
- **Level-1 make-up** — three large, visually distinct parts and three matching slots, hints shown, wide tolerance, no mechanics.

## User scenarios

### US1 — Assemble a level-1 board by dragging or by tapping (P1)
The player enters Плата and sees a simple board: three large, clearly different parts and three matching slots, with hints and wide
tolerance, a short task text and a small static picture of the two ways to move a part. They move each part either by dragging it or by
tapping it and then tapping the slot (or with the keyboard). A correct part locks with a visible reaction; a part on a wrong slot stays
selected next to it with a short reason; a part dropped elsewhere calmly goes back to its tray spot. When all three are locked, the board
is complete.
**Why P1:** this is the playable core of slice S1 and the DoD G1 checks "drag, tap-to-place, errors" (src: .source-docs/space-workshop-harness.md#7 item 3).
**How to verify independently:** fresh start, enter Плата, finish one board only by drag and another only by tap; try a wrong slot and a
cancelled drag.

**Acceptance criteria:**
- **AC-1:** When the player enters the Плата room, the system shall show the game inside the common game frame (not the «Ремонтується» screen), the station shall no longer label Плата «Ремонтується», the task text shall read «Перетягни деталь або торкнись її, потім гнізда», the same screen shall offer an always-reachable «Як грати і клавіші» block (open by default on level 1) with a static (non-animated) picture showing both the drag and the tap-then-slot methods, and on level 1 the board shall have the level-1 make-up: exactly three large, visually distinct parts and three matching slots, each game target at least 44×44 CSS px, with hints shown and wide tolerance. (src: .source-docs/space-workshop-harness.md#2, #3 G1; specs/000-project-setup/spec.md AC-2, AC-3, AC-4; reviews/spec-ux-accessibility-reviewer.md AC-1, AC-9)
- **AC-2:** When the player drags a part and releases it on its matching slot within the tolerance and (if required) in the required orientation and order, the system shall lock the part in that slot with a visible reaction that is also conveyed by shape or text (not by colour alone) and advance the task progress by exactly one; when reduced motion is on, every part and wire animation (lock, snap, return to tray, move next to a slot, wire drawing) shall be replaced by an instant change of state. (src: .source-docs/space-workshop-harness.md#2, #3 G1; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md AC-4/AC-6)
- **AC-3:** When the player taps (or activates by keyboard) a part and then taps (or activates) a slot, the system shall treat it exactly as a drop on that slot; a slot's tap hit area shall be at least as large as its drop tolerance area; the selected part shall be shown as selected by more than colour; activating the selected part again, another part, or an empty area of the field shall change or clear the selection without progress or moving any part; no step of this path shall require dragging, long-press, double-tap or press-and-hold. (src: .source-docs/space-workshop-harness.md#2, #3 G1; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md AC-3/AC-4)
- **AC-4:** When a part is dropped or placed on a slot where it cannot lock, the system shall add no progress, keep the rest of the board unchanged, keep the part selected at an available position next to that slot, and show one neutral reason: «Це інше гніздо» for a non-matching slot, «Поверни деталь» for the matching slot in a wrong orientation, or the next expected step for a correct part out of order; when a part is dropped outside any slot or outside the tolerance, the system shall return it to its tray spot (or, if that spot is taken, the nearest available position) with no progress; no message shall speak of failure, penalty or loss, and a board shall never become complete while any slot is empty or holds a non-matching part. (src: .source-docs/space-workshop-harness.md#2, #3 G1 AC; specs/constitution.md I; reviews/spec-clinical-safety-reviewer.md N5; reviews/spec-ux-accessibility-reviewer.md AC-10/AC-4, AC-3/AC-4)
- **AC-5:** When an already locked part, an already filled slot or an already connected socket receives another drop, tap, keyboard action or a repeated delivery of the same input event, the system shall leave the task progress unchanged, so that each part and each connection counts at most once and the progress always equals the number of correctly locked parts and completed connections. (src: .source-docs/space-workshop-harness.md#3 G1 AC, #4)
- **AC-6:** When a drag of a part or a wire is cancelled by the device or browser, the pointer leaves the window, the app is hidden or minimised, or the player pauses during a drag, the system shall release a dragged part to an available position without locking it, return a dragged wire to its last confirmed point (contact or waypoint), and give no progress in either case. (src: .source-docs/space-workshop-harness.md#3 G1 AC, #2; specs/000-project-setup/spec.md AC-7)
- **AC-7:** When the last required part or connection of a board is completed, including when the final action is delivered several times quickly, the system shall complete the task through the common frame with exactly one history record for Плата; when the player then goes to the next level, the system shall generate the next board from a new seed. (src: .source-docs/space-workshop-harness.md#3 G1, #4, #7 items 3, 5; specs/000-project-setup/spec.md AC-6)

### US2 — The board survives rotation, resizing and reload (P1)
The player turns the phone to landscape (where Плата is most comfortable) or reloads the page in the middle of a board and finds the same
board with the same parts where they left them, and a half-routed wire still in place.
**Why P1:** explicit G1 acceptance criterion and DoD item 5 (src: .source-docs/space-workshop-harness.md#2, #3 G1 AC, #7 item 5).
**How to verify independently:** lock one part, move another to a free spot, start a wire with one waypoint, rotate between 390×844 and
844×390, resize, reload; compare.

**Acceptance criteria:**
- **AC-8:** When the device is rotated, the window is resized, or the app is reloaded or reopened during a board, the system shall show the same level, seed and board, with every locked part still locked, every other part in the same relative position (or, if that position no longer fits, moved to an available position), each part's current orientation, completed connections, any wire route in progress with its confirmed waypoints, the required-order step and the task progress unchanged, and shall not generate a new board. (src: .source-docs/space-workshop-harness.md#2, #3 G1 AC, #4, #7 item 5; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md AC-11/A-3)

### US3 — Harder boards without physical load (P2)
As the level rises the board becomes more interesting: more parts, similar shapes, smaller targets down to the player's lower bound, parts
that must be turned with buttons, wires to the right socket, obstacles, and a required order. Difficulty is grouped into bands
начальний / помірний / складний / експертний. New mechanics arrive one at a time. A hard board is still bounded in size and fits the
screen.
**Why P2:** level 1 alone is playable (US1); progression is what makes the game last, but it builds on US1.
**How to verify independently:** in test mode open boards at representative levels of each band and at a very high level; walk consecutive
levels around each first appearance of a mechanic; play one board with rotation, one with a wire and obstacles, one with a required order.

**Acceptance criteria:**
- **AC-9:** When a board is generated for a level, the system shall assign it to one of the bands начальний, помірний, складний or експертний (level 1 in начальний; a higher level never in a lower band than a lower level); introduce in later bands more parts, similar shapes, smaller targets, rotation, wire routing, obstacles and required order, with at most one mechanic appearing for the first time between any two consecutive levels and the task text of every board naming each mechanic it contains; never make any game target or its hit area smaller than the player's configured lower bound, never place two game targets closer than a minimum gap, and never exceed a bounded number of parts, connections, obstacles, steps and wire route length per board; when the parts at the lower bound and the minimum gap would not fit the smallest supported viewport (390×844 and 844×390), use fewer parts rather than smaller targets; and keep producing valid new boards at any level beyond the expert band without further growth being required; the level-to-band mapping, the minimum gap and the size and count bounds are fixed in the plan and are game parameters, not medical values. (src: .source-docs/space-workshop-harness.md#3 G1, #4; specs/constitution.md I; .claude/rules/rehab-safety.md "Gradual progression"; reviews/spec-clinical-safety-reviewer.md N1, N2, N4; reviews/spec-ux-accessibility-reviewer.md AC-9/AC-18/A-5)
- **AC-10:** When a board contains a part that must be turned, the system shall show the required orientation in the hint (when hints are on), show on-screen rotate controls (each at least 44×44 CSS px, also operable by named keyboard keys) that turn the selected part — including a part just released after a drag or kept next to a slot per AC-4 — in fixed steps, lock the part only in the required orientation (otherwise per AC-4), accept a two-finger rotate gesture only if the player enabled it in Плата settings (off by default), and every board shall be solvable using the buttons alone, with no physical twisting of the hand or wrist required. (src: .source-docs/space-workshop-harness.md#3 G1; docs/knowledge/decisions.md D-10 Q-10; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md AC-10/AC-4)
- **AC-11:** When a board contains wires, the system shall let the player connect a contact to a socket either by dragging or by tapping the contact and then the socket, in which case the system routes the wire automatically through free cells around obstacles; the player may optionally tap free cells as waypoints (up to a per-wire cap fixed in the plan) and undo the last segment with a service control or a named key; the route shall never pass through an obstacle and never exceed the per-board route-length bound; any wire shall be completable with at most two taps (contact, socket); each contact, socket and free cell tap target shall be at least the lower bound; a route in progress shall survive pause, resume and stray taps (a tap on an empty area, an obstacle or a cell not reachable from the last point leaves it unchanged, with a neutral note if no free route exists); the connection shall count only when the wire reaches its matching socket, while ending at a wrong socket keeps the route at its last confirmed point with the neutral reason «Це інше гніздо» and no progress. (src: .source-docs/space-workshop-harness.md#3 G1, #4; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md AC-11/A-3; reviews/spec-clinical-safety-reviewer.md N1, N2)
- **AC-12:** When a board requires an order, the system shall show the order by number or text (not by colour alone) and highlight the next expected step; a correct part or connection placed out of order shall be treated per AC-4 (kept selected next to its slot, or the wire kept at its last confirmed point, with a neutral note naming the next step), and progress shall advance only for the step in order. (src: .source-docs/space-workshop-harness.md#3 G1; specs/constitution.md IV; reviews/spec-clinical-safety-reviewer.md N5)

### US4 — Fresh, valid, reproducible boards (P1)
Every board is solvable, distinct and reproducible: the same inputs give the same board; consecutive boards differ; generation never
hangs.
**Why P1:** an unsolvable or repeating board would be a dead end for the player; reproducibility is what makes reload and checks possible
(src: .source-docs/space-workshop-harness.md#4, #7 item 4; specs/constitution.md V).
**How to verify independently:** automated generator checks over ≥ 1000 seeds; in the browser compare two consecutive levels and a repeat.

**Acceptance criteria:**
- **AC-13:** When boards are generated for at least 1000 seeds at each of representative levels (level 1, a level in each band, the levels where each mechanic first appears and the level before it, and a very high level far beyond the start of the expert band) and at boundary settings (lowest and highest allowed target lower bound, rotation gesture on and off, hints on and off), the system shall return for every case, within a bounded generation time and with a guaranteed valid fallback if attempts run out: a board that has a valid solution reachable with buttons and taps alone, no duplicate or impossible targets, all targets within the field, no game target or hit area below the lower bound, no two game targets closer than the minimum gap, a layout that fits the smallest supported viewport, every wire route within the length bound, no part starting already in its matching slot, at most one newly appearing mechanic compared with the previous level, and parameters within the settings; the same game, level, seed, settings and generator version shall always give an identical board. (src: .source-docs/space-workshop-harness.md#3 G1, #4, #7 item 4; specs/constitution.md V, VII; reviews/spec-clinical-safety-reviewer.md N1, N2, N4)
- **AC-14:** When the player completes a board and continues to the next level, the system shall present a configuration different from the previous board (different arrangement of parts and slots) that is solvable; when the player activates «Повторити» after completion, the system shall present the same board again from its start. (src: .source-docs/space-workshop-harness.md#3 G1 AC, #4; specs/000-project-setup/spec.md AC-4)

### US5 — Return to comfort: ease, skip, restart (P1)
If a board feels too hard or uncomfortable, the player can ease it (again and again, down to the simplest board), skip it, pause, or start
Плата from level 1 — without penalty.
**Why P1:** safety requirement of every game (src: specs/constitution.md I; .source-docs/space-workshop-harness.md#2, #4).
**How to verify independently:** at a high level, ease repeatedly until the simplest board appears and once more; skip once; reset Плата
from level 1; check level, history, other games.

**Acceptance criteria:**
- **AC-15:** When the player activates «Полегшити» during a board, the system shall replace it, with the neutral note «Нова, простіша плата», by a new board at the same level that is strictly easier than the current one (fewer or larger, more distinct parts, hints on, wider tolerance, fewer mechanics; never below the lower bound); each further activation shall ease again until the level-1 make-up is reached, and at that floor «Полегшити» shall give a new level-1-make-up board from a new seed with a neutral note that this is the simplest board — never a no-op, a loop back to a harder board, or an error; easing shall add no penalty, failure message or history record and never lower the station repair progress; easing applies to the current board, and after an eased board is completed the following boards shall return to the level's normal make-up one easing step per completed board, never jumping back at once; when the player activates «Пропустити», the system shall replace the current board with a new board at the same level and the same easing step, without a completion record, level change or penalty. (src: .source-docs/space-workshop-harness.md#4; specs/constitution.md I; specs/000-project-setup/spec.md FR-11; reviews/spec-clinical-safety-reviewer.md N3; reviews/spec-ux-accessibility-reviewer.md AC-15)
- **AC-16:** When the player confirms «Почати з першого рівня» in Плата, the system shall set only Плата to level 1 with a new level-1 board from a new seed (different from the level-1 board before the reset) and no easing step carried over, keeping Плата history, the station repair progress and all other games unchanged. (src: .source-docs/space-workshop-harness.md#2, #4; specs/000-project-setup/spec.md AC-8)

### US6 — Плата settings (P2)
In settings the player can set the lower bound of game target size, whether the two-finger rotate gesture is enabled, and whether hints are
shown.
**Why P2:** defaults make the game fully playable; settings let the player match it to their own comfort and programme.
**How to verify independently:** change each setting, generate new boards, check the current board's replacement offer.

**Acceptance criteria:**
- **AC-17:** When the player opens settings, the system shall show for Плата: a target-size lower bound adjustable only within the allowed range, a two-finger rotate gesture option (off by default) and a hints option (on by default), each with its current value; the default lower bound shall be at least 44×44 CSS px; when the gesture option is on, settings shall show one neutral line that the rotate buttons remain available and the gesture is optional, with no comfort or medical claim; after a change, every new board shall respect it; if the current board becomes incompatible (for example targets below the new lower bound), the system shall keep history and offer to replace the current board with a compatible one, never changing it silently and never assigning a regime; the default lower bound and the allowed range are fixed in the plan as game parameters, not medical values. (src: .source-docs/space-workshop-harness.md#2, #3 G1, #4; specs/constitution.md I, IV; docs/knowledge/decisions.md D-10 Q-10; reviews/spec-clinical-safety-reviewer.md Q1, Q2)

### US7 — Accessible, honest, checkable board (P1)
**Why P1:** the player has limited hand mobility, iOS Safari on a phone is the main entry, and every AC must be verifiable with evidence
(src: .source-docs/space-workshop-harness.md#2, #5, #7 item 6; specs/constitution.md IV, V).
**How to verify independently:** walk a board at the five viewports, by keyboard only and by touch only; open with and without test mode.

**Acceptance criteria:**
- **AC-18:** When a board is shown at 390×844, 844×390, 768×1024, 1024×768 or 1440×900, the system shall fit the whole field, all parts and the rotate controls in view without overlapping the frame's service controls or the safe-area insets; arrange the field, the parts tray and the board's controls by the space available to the game rather than by device orientation — side by side with the rotate controls next to the parts tray when that space is wider than tall, stacked vertically otherwise — which at 844×390, 1024×768 and 1440×900 shall give side by side and at 390×844 and 768×1024 stacked, with the field and both rotate controls in view together without scrolling; keep parts and slots distinguishable by shape and label or symbol (not colour alone); let the whole board be completed with keyboard alone, with a visible focus indicator on parts, slots, contacts, sockets and free cells, the keys for rotation and undo named on their controls and the full key list (including wire waypoints) in the «Як грати і клавіші» block, and, after keyboard input, focus moving to the next step (the next unplaced part, the next expected step on ordered boards, or the next wire's contact) after a part locks or returns; and give each game target a text name announced by assistive technology. (src: .source-docs/space-workshop-harness.md#2, #7 item 6; specs/constitution.md IV, VII; reviews/spec-ux-accessibility-reviewer.md AC-18)
- **AC-19:** When a Плата board is in progress or completed, the system shall show no timer, speed or accuracy score, streak, losing state or measured-movement claim, and shall describe the game only as an assembly / precision task, not as treatment or a measurement of movement. (src: .source-docs/space-workshop-harness.md#2, #Appendix A; docs/knowledge/decisions.md D-10 Q-09; specs/constitution.md I, II)
- **AC-20:** When Плата is opened in test mode, the system shall let an automated checker read the current level, band, seed, generator version, board layout (parts, slots, orientations, contacts, sockets, obstacles, order, game-target and hit-area sizes) and its solution, and drive drag, tap-to-select/tap-to-place, cancelled pointer, rotation, wire routing by contact-and-socket taps, waypoints and undo, ease, skip and completion; when opened without test mode, none of these capabilities shall be available. (src: .source-docs/space-workshop-harness.md#5, #7 items 3–4; specs/000-project-setup/spec.md AC-14; specs/constitution.md V)

## Edge cases
- **Loss of input:** pointer cancelled, pointer leaves the window, multi-touch interrupts a drag, app hidden mid-drag → part released /
  wire back to its last confirmed point, no progress (AC-6); app hidden → paused by the frame (000 AC-7).
- **Calibrated range exceeded:** not applicable — touch game without calibration; precision limits come from settings (src: specs/constitution.md I, "Deviations").
- **Interruption:** «Назад»/«До станції» mid-board → interrupted, same board with locked parts and wire in progress on return (000 AC-7,
  AC-8 here). Reload mid-drag → the dragged part is restored to an available position, not locked (AC-6, AC-8).
- Two parts dropped at once with two fingers → each judged independently; neither counts twice (AC-5).
- Rotation of the device while a part is selected (tap path) → board kept; selection may be cleared, no progress lost (AC-8).
- Stray tap while a wire route is in progress → route unchanged (AC-11). A waypoint from which no free route to the socket exists → neutral
  note, the player undoes it (AC-11).
- Part kept next to a slot (AC-4) and the device rotated → it stays at an available position (AC-8).
- Lower bound set so high that a band's part count no longer fits → fewer parts, never smaller targets (AC-9).
- «Полегшити» pressed repeatedly at the floor → each press gives a new simplest board, never a no-op or error (AC-15).
- Eased board completed → the next boards step back up one easing step each; skip keeps the step, reset clears it (AC-15, AC-16).
- Settings changed so the current board is incompatible → replacement offered, history kept (AC-17).
- Settings changed while a reset dialog is open, or reset during a drag → drag released first, no progress (AC-6, AC-16).
- Generator runs out of attempts at a very high level or extreme settings → guaranteed valid fallback board, never a hang (AC-13).
- Saved board from an older generator version → the same saved board is restored (it is stored, not regenerated) (src: .source-docs/space-workshop-harness.md#4).

## Patient safety
- **Pain and fatigue:** the frame's number-free reminder at game start and on pause (000 AC-5; src: docs/knowledge/decisions.md D-06). Плата
  adds no session timers, limits or norms. «Полегшити» (repeatable down to the simplest board), «Пропустити», pause and «Почати з першого
  рівня» are always available (AC-15, AC-16; 000 AC-4, AC-16).
- **No physical load as difficulty:** difficulty grows only by parts, similarity, target size within the player's lower bound, rotation by
  buttons, wires, obstacles and order; boards, wire routes and taps per wire are bounded; no hand or wrist twisting is ever required
  (AC-9, AC-10, AC-11; src: .source-docs/space-workshop-harness.md#3 G1, #4).
- **Gradual progression:** at most one new mechanic appears between consecutive levels and it is named in the task text (AC-9, AC-13;
  src: .claude/rules/rehab-safety.md "Gradual progression"). After easing, boards return to normal difficulty one easing step per
  completed board, never in one jump (AC-15, A-1; src: reviews/plan-clinical-safety-reviewer.md Q1).
- **Precision limit from the player:** targets and their hit areas never go below the player's lower bound, with a minimum gap between
  targets; space shortage reduces part count, never size; the default (≥ 44×44 CSS px) and the range are game parameters fixed in the plan,
  not medical values (AC-9, AC-17; specs/constitution.md II).
- **Fewer repeated movements after an error:** a part on the wrong slot, in the wrong orientation or out of order stays next to the slot
  instead of going back to the tray; a wire keeps its confirmed route (AC-4, AC-11, AC-12).
- **Tracking loss / input loss:** no camera; a cancelled or lost pointer never gives progress (AC-6); nothing is credited "by guess" (AC-5).
- **Interruption:** stopping is never a failure; state, including a wire in progress, is kept for return (000 AC-7; AC-8).
- **No pressure:** no timers, scores, streaks or losing states; wrong placement is answered neutrally and an error never resets the board
  or session (AC-4, AC-19).
- **Honesty:** precision/coordination game, no movement or treatment claims; the gesture note makes no comfort claim (AC-17, AC-19;
  docs/knowledge/decisions.md D-10 Q-09).

## Functional requirements
- **FR-1:** The system shall provide the Плата game module in the common frame, replacing the «Ремонтується» screen, with task text and a
  «Як грати і клавіші» block with a static picture of both placement methods and the key list. (→ AC-1, AC-18)
- **FR-2:** The system shall support drag, tap-to-select/tap-to-place and keyboard placement with locking, near-slot keeping with a reason
  for wrong slot / orientation / order, return to the tray spot for drops elsewhere, single counting and reduced motion. (→ AC-2–AC-6)
- **FR-3:** The system shall complete a board exactly once and continue with a new seed. (→ AC-7, AC-14)
- **FR-4:** The system shall keep the active board state, including a wire in progress, across rotation, resize and reload. (→ AC-8)
- **FR-5:** The system shall generate boards deterministically from level, seed, settings and generator version, with the solution
  created and validated before the parts are shuffled, bounded attempts and a guaranteed fallback, in four difficulty bands, one new
  mechanic at a time, with hit areas, gaps and fit to the smallest viewport enforced. (→ AC-9, AC-13, AC-14)
- **FR-6:** The system shall support rotation by buttons (gesture optional), wire routing by contact-and-socket taps with automatic
  routing, optional waypoints and undo, obstacles, and required order. (→ AC-10–AC-12)
- **FR-7:** The system shall offer repeatable easing down to the level-1 make-up with a gradual return one easing step per completed
  board, skipping through the frame contract (000 FR-11) and
  per-game reset. (→ AC-15, AC-16)
- **FR-8:** The system shall provide Плата settings: target-size lower bound within a range, rotate gesture with a neutral note, hints. (→ AC-17)
- **FR-9:** The board shall be accessible, responsive (arranged by the available space: side by side when wider than tall), pressure-free and controllable in test mode. (→ AC-18–AC-20)

## Data and privacy
- Stored locally only (within 000's per-game state): Плата level, seed, generator version, the active board with part positions,
  orientations, locks, connections, wire routes in progress and order step, Плата settings, and history records (unique id, game, level,
  time, outcome). No names, diagnosis, photos, strength or medical data (src: specs/constitution.md III; .source-docs/space-workshop-harness.md#4, #5).
- Nothing leaves the device (src: specs/constitution.md III). Test-mode data stays separate (000 AC-14).

## Success criteria (measurable, technology-free)
- **SC-1:** 100% of generated boards over ≥ 1000 seeds per representative level and boundary setting are valid, solvable, within size,
  gap, hit-area, route-length and fit limits, and reproducible (AC-13).
- **SC-2:** 0 cases in automated runs where a wrong part, a cancelled pointer, a stray tap or a repeated event changes progress (AC-4–AC-6, AC-11).
- **SC-3:** Exactly one history record per completed board in 100% of automated runs, including fast repeated final actions (AC-7).
- **SC-4:** After rotation and reload, board state equals the pre-change state in 100% of automated runs (AC-8).
- **SC-5:** A level-1 board can be completed by touch only, by mouse only and by keyboard only at each of the five viewports (AC-1–AC-3, AC-18).
- **SC-6:** Every wire on every generated board can be connected with two taps (AC-11, AC-13).

## Out of scope
- Other rooms: Пульт керування, Енергоконтакти, Маніпулятор, Вантажний відсік (slices S2–S4); they stay «Ремонтується».
- Camera, hand tracking, calibration (S3).
- Offline/installable app behaviour (S5).
- Sound and a mute control (no sounds in this feature).
- Export or deletion of local data.
- An owner- or specialist-set medical floor for target size (see A-8).
- Physical-device verification is the owner's manual checklist, not an automated result (src: docs/knowledge/decisions.md D-09).
- Any measurement or scoring of movement quality, speed or accuracy.

## Assumptions (documented defaults, per .source-docs/space-workshop-harness.md#8)
- **A-1:** Easing = a new easier board at the **same level number**; level is unchanged so repair progress never drops; easing applies to
  the current board only; after an eased board is completed, the following boards return to the level's normal make-up one easing step
  per completed board (no sudden jump back); «Пропустити» and board replacement keep the current easing step, «Почати з першого рівня»
  clears it (src: reviews/plan-clinical-safety-reviewer.md Q1; .claude/rules/rehab-safety.md "Gradual progression"). Skip = a new board at the same level, no completion record. Whether skips
  appear in history is not required for G1 (only G5 requires it); the plan may record them with outcome "skipped".
- **A-2:** «Повторити» after completion replays the same board (same seed); a new seed comes with «Наступний рівень» and with reset
  (src: .source-docs/space-workshop-harness.md#4 "можно повторить прежний вариант до сброса").
- **A-3:** Wire routing grammar: tap (or drag from) the contact, then tap the socket; the game routes through free cells. Waypoints are
  optional free-cell taps; undo removes the last segment, and undo with only the contact left ends the route without progress. The
  waypoint cap per wire, the route-length bound and the cell grid are fixed in the plan (src: reviews/spec-ux-accessibility-reviewer.md
  AC-11/A-3; reviews/spec-clinical-safety-reviewer.md N2).
- **A-4:** Hints are on by default at all levels; when hints are turned off, level 1 still has three large distinct parts (the hint
  setting does not change the level-1 composition).
- **A-5:** The target-size lower bound range, the minimum gap, the tolerance widths, the rotation step, band boundaries, the per-board size
  bounds (including the obstacle cap), the waypoint cap, the route-length bound and the target size of the level-1 make-up and the easing
  floor are game parameters fixed in the plan; none is a medical value and none is shown to
  the player as a norm.
- **A-6:** Rotate controls, undo and «Полегшити»/«Пропустити» are service controls (≥ 44×44 CSS px); only parts, slots, contacts, sockets
  and free cells are game targets that may shrink to the lower bound (src: specs/constitution.md IV; .source-docs/space-workshop-harness.md#2).
- **A-7:** Band names are the Ukrainian rendering of the source's начальный / умеренный / сложный / экспертный: начальний / помірний /
  складний / експертний (src: .source-docs/space-workshop-harness.md#4).
- **A-8 (Q1):** The lower bound is a player setting within a range fixed in the plan as a game parameter; its default is never below the
  service-control size of 44×44 CSS px; the range may go below 44 px (smaller targets are configurable difficulty, src:
  .source-docs/space-workshop-harness.md#2). The level-1 make-up and the easing floor keep large targets (size fixed in the plan, always
  ≥ 44×44 CSS px) regardless of the player's lower bound. There is no owner-set medical floor.
- **A-9 (Q2):** When the two-finger gesture is enabled, settings show one neutral line, e.g. «Кнопки повороту залишаються доступними, жест —
  необов'язковий»; no comfort or medical claim. Exact wording is fixed in the plan's string list.
- **A-10 (N4):** "Smooth introduction" is enforced as "at most one mechanic appears for the first time between two consecutive levels"
  (a band step is one such level step). Which level introduces which mechanic, and whether other parameters pause on that level, is for
  the plan.
- **A-11 (N3):** "Strictly easier" means at least one of: fewer parts, larger targets, more distinct shapes, wider tolerance, hints on,
  one mechanic fewer — and none of these made harder. The floor is the level-1 make-up.

## Open questions
None blocking. Assumptions A-1…A-11 are for the owner to confirm or correct at the design gate.

## Acceptance for features.json
```json
[
  { "id": "AC-1", "text": "When the player enters the Плата room, the system shall show the game inside the common game frame (not the «Ремонтується» screen), the station shall no longer label Плата «Ремонтується», the task text shall read «Перетягни деталь або торкнись її, потім гнізда», the same screen shall offer an always-reachable «Як грати і клавіші» block (open by default on level 1) with a static (non-animated) picture showing both the drag and the tap-then-slot methods, and on level 1 the board shall have the level-1 make-up: exactly three large, visually distinct parts and three matching slots, each game target at least 44×44 CSS px, with hints shown and wide tolerance.", "passes": false },
  { "id": "AC-2", "text": "When the player drags a part and releases it on its matching slot within the tolerance and (if required) in the required orientation and order, the system shall lock the part in that slot with a visible reaction that is also conveyed by shape or text (not by colour alone) and advance the task progress by exactly one; when reduced motion is on, every part and wire animation (lock, snap, return to tray, move next to a slot, wire drawing) shall be replaced by an instant change of state.", "passes": false },
  { "id": "AC-3", "text": "When the player taps (or activates by keyboard) a part and then taps (or activates) a slot, the system shall treat it exactly as a drop on that slot; a slot's tap hit area shall be at least as large as its drop tolerance area; the selected part shall be shown as selected by more than colour; activating the selected part again, another part, or an empty area of the field shall change or clear the selection without progress or moving any part; no step of this path shall require dragging, long-press, double-tap or press-and-hold.", "passes": false },
  { "id": "AC-4", "text": "When a part is dropped or placed on a slot where it cannot lock, the system shall add no progress, keep the rest of the board unchanged, keep the part selected at an available position next to that slot, and show one neutral reason: «Це інше гніздо» for a non-matching slot, «Поверни деталь» for the matching slot in a wrong orientation, or the next expected step for a correct part out of order; when a part is dropped outside any slot or outside the tolerance, the system shall return it to its tray spot (or, if that spot is taken, the nearest available position) with no progress; no message shall speak of failure, penalty or loss, and a board shall never become complete while any slot is empty or holds a non-matching part.", "passes": false },
  { "id": "AC-5", "text": "When an already locked part, an already filled slot or an already connected socket receives another drop, tap, keyboard action or a repeated delivery of the same input event, the system shall leave the task progress unchanged, so that each part and each connection counts at most once and the progress always equals the number of correctly locked parts and completed connections.", "passes": false },
  { "id": "AC-6", "text": "When a drag of a part or a wire is cancelled by the device or browser, the pointer leaves the window, the app is hidden or minimised, or the player pauses during a drag, the system shall release a dragged part to an available position without locking it, return a dragged wire to its last confirmed point (contact or waypoint), and give no progress in either case.", "passes": false },
  { "id": "AC-7", "text": "When the last required part or connection of a board is completed, including when the final action is delivered several times quickly, the system shall complete the task through the common frame with exactly one history record for Плата; when the player then goes to the next level, the system shall generate the next board from a new seed.", "passes": false },
  { "id": "AC-8", "text": "When the device is rotated, the window is resized, or the app is reloaded or reopened during a board, the system shall show the same level, seed and board, with every locked part still locked, every other part in the same relative position (or, if that position no longer fits, moved to an available position), each part's current orientation, completed connections, any wire route in progress with its confirmed waypoints, the required-order step and the task progress unchanged, and shall not generate a new board.", "passes": false },
  { "id": "AC-9", "text": "When a board is generated for a level, the system shall assign it to one of the bands начальний, помірний, складний or експертний (level 1 in начальний; a higher level never in a lower band than a lower level); introduce in later bands more parts, similar shapes, smaller targets, rotation, wire routing, obstacles and required order, with at most one mechanic appearing for the first time between any two consecutive levels and the task text of every board naming each mechanic it contains; never make any game target or its hit area smaller than the player's configured lower bound, never place two game targets closer than a minimum gap, and never exceed a bounded number of parts, connections, obstacles, steps and wire route length per board; when the parts at the lower bound and the minimum gap would not fit the smallest supported viewport (390×844 and 844×390), use fewer parts rather than smaller targets; and keep producing valid new boards at any level beyond the expert band without further growth being required; the level-to-band mapping, the minimum gap and the size and count bounds are fixed in the plan and are game parameters, not medical values.", "passes": false },
  { "id": "AC-10", "text": "When a board contains a part that must be turned, the system shall show the required orientation in the hint (when hints are on), show on-screen rotate controls (each at least 44×44 CSS px, also operable by named keyboard keys) that turn the selected part — including a part just released after a drag or kept next to a slot per AC-4 — in fixed steps, lock the part only in the required orientation (otherwise per AC-4), accept a two-finger rotate gesture only if the player enabled it in Плата settings (off by default), and every board shall be solvable using the buttons alone, with no physical twisting of the hand or wrist required.", "passes": false },
  { "id": "AC-11", "text": "When a board contains wires, the system shall let the player connect a contact to a socket either by dragging or by tapping the contact and then the socket, in which case the system routes the wire automatically through free cells around obstacles; the player may optionally tap free cells as waypoints (up to a per-wire cap fixed in the plan) and undo the last segment with a service control or a named key; the route shall never pass through an obstacle and never exceed the per-board route-length bound; any wire shall be completable with at most two taps (contact, socket); each contact, socket and free cell tap target shall be at least the lower bound; a route in progress shall survive pause, resume and stray taps (a tap on an empty area, an obstacle or a cell not reachable from the last point leaves it unchanged, with a neutral note if no free route exists); the connection shall count only when the wire reaches its matching socket, while ending at a wrong socket keeps the route at its last confirmed point with the neutral reason «Це інше гніздо» and no progress.", "passes": false },
  { "id": "AC-12", "text": "When a board requires an order, the system shall show the order by number or text (not by colour alone) and highlight the next expected step; a correct part or connection placed out of order shall be treated per AC-4 (kept selected next to its slot, or the wire kept at its last confirmed point, with a neutral note naming the next step), and progress shall advance only for the step in order.", "passes": false },
  { "id": "AC-13", "text": "When boards are generated for at least 1000 seeds at each of representative levels (level 1, a level in each band, the levels where each mechanic first appears and the level before it, and a very high level far beyond the start of the expert band) and at boundary settings (lowest and highest allowed target lower bound, rotation gesture on and off, hints on and off), the system shall return for every case, within a bounded generation time and with a guaranteed valid fallback if attempts run out: a board that has a valid solution reachable with buttons and taps alone, no duplicate or impossible targets, all targets within the field, no game target or hit area below the lower bound, no two game targets closer than the minimum gap, a layout that fits the smallest supported viewport, every wire route within the length bound, no part starting already in its matching slot, at most one newly appearing mechanic compared with the previous level, and parameters within the settings; the same game, level, seed, settings and generator version shall always give an identical board.", "passes": false },
  { "id": "AC-14", "text": "When the player completes a board and continues to the next level, the system shall present a configuration different from the previous board (different arrangement of parts and slots) that is solvable; when the player activates «Повторити» after completion, the system shall present the same board again from its start.", "passes": false },
  { "id": "AC-15", "text": "When the player activates «Полегшити» during a board, the system shall replace it, with the neutral note «Нова, простіша плата», by a new board at the same level that is strictly easier than the current one (fewer or larger, more distinct parts, hints on, wider tolerance, fewer mechanics; never below the lower bound); each further activation shall ease again until the level-1 make-up is reached, and at that floor «Полегшити» shall give a new level-1-make-up board from a new seed with a neutral note that this is the simplest board — never a no-op, a loop back to a harder board, or an error; easing shall add no penalty, failure message or history record and never lower the station repair progress; easing applies to the current board, and after an eased board is completed the following boards shall return to the level's normal make-up one easing step per completed board, never jumping back at once; when the player activates «Пропустити», the system shall replace the current board with a new board at the same level and the same easing step, without a completion record, level change or penalty.", "passes": false },
  { "id": "AC-16", "text": "When the player confirms «Почати з першого рівня» in Плата, the system shall set only Плата to level 1 with a new level-1 board from a new seed (different from the level-1 board before the reset) and no easing step carried over, keeping Плата history, the station repair progress and all other games unchanged.", "passes": false },
  { "id": "AC-17", "text": "When the player opens settings, the system shall show for Плата: a target-size lower bound adjustable only within the allowed range, a two-finger rotate gesture option (off by default) and a hints option (on by default), each with its current value; the default lower bound shall be at least 44×44 CSS px; when the gesture option is on, settings shall show one neutral line that the rotate buttons remain available and the gesture is optional, with no comfort or medical claim; after a change, every new board shall respect it; if the current board becomes incompatible (for example targets below the new lower bound), the system shall keep history and offer to replace the current board with a compatible one, never changing it silently and never assigning a regime; the default lower bound and the allowed range are fixed in the plan as game parameters, not medical values.", "passes": false },
  { "id": "AC-18", "text": "When a board is shown at 390×844, 844×390, 768×1024, 1024×768 or 1440×900, the system shall fit the whole field, all parts and the rotate controls in view without overlapping the frame's service controls or the safe-area insets; arrange the field, the parts tray and the board's controls by the space available to the game rather than by device orientation — side by side with the rotate controls next to the parts tray when that space is wider than tall, stacked vertically otherwise — which at 844×390, 1024×768 and 1440×900 shall give side by side and at 390×844 and 768×1024 stacked, with the field and both rotate controls in view together without scrolling; keep parts and slots distinguishable by shape and label or symbol (not colour alone); let the whole board be completed with keyboard alone, with a visible focus indicator on parts, slots, contacts, sockets and free cells, the keys for rotation and undo named on their controls and the full key list (including wire waypoints) in the «Як грати і клавіші» block, and, after keyboard input, focus moving to the next step (the next unplaced part, the next expected step on ordered boards, or the next wire's contact) after a part locks or returns; and give each game target a text name announced by assistive technology.", "passes": false },
  { "id": "AC-19", "text": "When a Плата board is in progress or completed, the system shall show no timer, speed or accuracy score, streak, losing state or measured-movement claim, and shall describe the game only as an assembly / precision task, not as treatment or a measurement of movement.", "passes": false },
  { "id": "AC-20", "text": "When Плата is opened in test mode, the system shall let an automated checker read the current level, band, seed, generator version, board layout (parts, slots, orientations, contacts, sockets, obstacles, order, game-target and hit-area sizes) and its solution, and drive drag, tap-to-select/tap-to-place, cancelled pointer, rotation, wire routing by contact-and-socket taps, waypoints and undo, ease, skip and completion; when opened without test mode, none of these capabilities shall be available.", "passes": false }
]
```

## Changelog
- 2026-12-26 — v2 (not yet approved, edited in place): resolved spec reviews by clinical-safety-reviewer (N1–N5, Q1–Q2) and
  ux-accessibility-reviewer (all items). Changes: tap-contact-then-socket wire routing with automatic routing, optional capped waypoints,
  undo, persistence through pause and stray taps, bounded route length (AC-6, AC-8, AC-11, AC-20, A-3); hit areas, minimum gap, fewer
  parts instead of smaller ones, one new mechanic per level step named in the task text (AC-3, AC-9, AC-13, A-10); near-slot keeping with
  a reason for wrong slot / orientation / order, return to the tray spot (AC-4, AC-10, AC-12); level-1 targets ≥ 44 px, task text and
  static picture (AC-1); reduced motion for all part and wire animations (AC-2); repeated easing to the level-1 floor with «Нова, простіша
  плата» (AC-15, A-11); lower bound range and neutral gesture note (AC-17, A-8, A-9); landscape side by side, keyboard focus and named
  keys (AC-18). AC count unchanged (20).
- 2026-12-26 — v3 (not yet approved, edited in place): aligned with plan v2 and reviews/plan-clinical-safety-reviewer.md Q1. A-1 and
  AC-15: easing applies to the current board, then a gradual return one easing step per completed board; skip/replacement keep the step;
  AC-16: reset clears it. A-8, A-5: level-1 make-up and easing floor keep large targets (size in the plan) regardless of the lower bound.
  AC-9, A-5: obstacle count bounded. AC-18, FR-9: arrangement by available space, not device orientation (same split at the five
  viewports), field and rotate controls visible together; rotate/undo keys on their controls, full key list in «Як грати і клавіші»;
  focus to the next step after keyboard input. AC-1, FR-1: the picture lives in «Як грати і клавіші», open by default on level 1.
  Acceptance block updated for AC-1, AC-9, AC-15, AC-16, AC-18. AC IDs and count unchanged (20).
