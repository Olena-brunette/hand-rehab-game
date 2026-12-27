# ADR 0011: G1 input — Pointer Events with per-pointerId drag kept in the view; the domain sees only discrete, idempotent actions

- Status: proposed; revised 2026-12-26 with plan v2
- Date: 2026-12-26
- Feature: 001-circuit-board

## Context
G1 must support drag, tap-to-select/tap-to-place and keyboard (SW#2, SW#3 G1; constitution IV), release a dragged part without progress
on pointer cancel, leaving the window, hide/minimise or pause (AC-6), keep state through reload mid-drag (AC-8, edge cases), never count
an element twice including repeated delivery (AC-5), judge two simultaneous drags independently (edge cases), and offer an optional
two-finger rotate gesture (AC-10). The 000 `InputSource` delivers discrete `action` events through one reducer path (contracts of 000).
Facts checked: `setPointerCapture` throws `NotFoundError` for an inactive pointerId (MDN Element.setPointerCapture); `pointercancel` fires
on app switch, orientation change, palm rejection, `touch-action` takeover or too many pointers, followed by `pointerout`/`pointerleave`
(MDN pointercancel_event); synthetic TouchEvents do not set `isTrusted` (playwright.dev/docs/touch-events).

## Options considered
1. **Drag state in the domain** (DRAG_START / DRAG_MOVE / DRAG_END events, persisted) — every move goes through the reducer and storage;
   reload mid-drag must "un-drag"; cancel must be an event that the reducer may ignore while paused (000 ignores input when not active),
   leaving a part stuck as "dragging".
2. **Drag in the view, domain sees only the outcome** — the field tracks active pointers in a `Map<pointerId, Gesture>` (refs, no React
   re-render per move, CSS transform); on `pointerup` it hit-tests the pointer point and emits one discrete action (`plata/place`,
   `plata/wire-end`); cancel = discard the gesture, the part visually returns to its unchanged domain position. Reload mid-drag restores the
   pre-drag position automatically.
3. Touch Events / mouse events separately — two code paths, no unified pointerId model; Pointer Events are supported in all target browsers.

## Decision
Option 2.
- Listeners: `pointerdown` on a part/contact (unlocked/idle) starts a candidate gesture; it becomes a drag after 8 CSS px of movement
  (game parameter), otherwise `pointerup` is a tap. `setPointerCapture` is attempted in `try/catch` (synthetic events in test mode have no
  active pointer). Field root has `touch-action: none`; the page elsewhere keeps default touch-action (no scroll lock outside the field).
- Cancel triggers (all → discard gesture, emit nothing): `pointercancel`; `lostpointercapture` without a prior `pointerup`; pointer
  position outside `[0, innerWidth) × [0, innerHeight)`; `pointerout` on the document with `relatedTarget === null`; `visibilitychange`
  to hidden; `pagehide`; window `blur`; the frame setting `disabled` (pause, reminder, dialog); unmount.
- Multi-touch: each pointerId is judged independently; one gesture per part; a second pointer on another part starts a second drag; a
  second pointer on empty field while a part is dragged or selected starts the rotate gesture **only** when the setting is on
  (cumulative two-pointer angle ±45° → one 90° step, emitted as the same `plata/rotate` action as the buttons).
- Domain actions carry an `eventId` (random, from the view or the sim API); the reducer drops ids seen in the last 32 accepted events,
  and every action is additionally state-guarded (a locked part or connected wire ignores further actions). Progress is derived from
  state (locked + connected), never incremented.
- Keyboard and taps produce the same actions as drag outcomes (`plata/select`, `plata/place`, …), so there is one domain path.
- Point → target resolution (`resolvePoint`, pure): the target box containing the point, else the nearest target box within 4 px (half the
  8 px gap), ties in row-major order; used identically for taps and drops, so tap area = drop area (AC-3) and a drop in the gap next to a
  slot is judged on that slot (AC-4).
- The view records the last input modality (`keydown` vs `pointerdown`); programmatic focus moves (parking, lock, return, wire connect,
  next step) happen only after keyboard input, with `focus({ preventScroll: true })` and `scrollIntoView({ block: 'nearest' })` only if
  the target is not fully visible.
- Rotation keys: `code` `KeyQ`/`KeyE` (the Й/У keys on a Ukrainian layout) or `key` ∈ {q, й} / {e, у} in either case.

## Consequences
- Unit tests cover the reducer without a browser; the pointer layer is covered by Playwright mouse (Chromium + WebKit) and CDP touch
  (`Input.dispatchTouchEvent` incl. `touchCancel`, Chromium only), plus `__rehabTest.plata.drag(...)` for live Chrome checks.
- Touch drag in WebKit and the two-finger gesture on a real phone are MANUAL (no trusted touch-move in Playwright WebKit).
- No per-move persistence cost; nothing about a drag is stored.
