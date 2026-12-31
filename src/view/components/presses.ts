// Which clicks a Button acts on (T-921, T-918, T-903; AC-4, AC-6, AC-8, AC-13; contracts/game-module.md "Which presses count").
// General rule: after a pause of FAST_SERIES_MS, one tap that the browser delivers to a button always acts, whatever happened before.
// Its one limit: a leftover click, whose press was on another button or began before this button was rendered, never acts.
// Why leftovers exist: a tap often removes the button it activates, so the next tap of a quick series, or a click the browser delivers
// late, reaches whatever took that place. The browser's own counters cannot tell them apart: Chromium counts quick taps on different
// buttons as one burst (`detail` 2, 3, …), and WebKit hands the click of a tap just beside a button to the button, without a
// `pointerdown` on it.
//
// How: every `pointerdown` in the document is remembered until a click uses it up, and each click is matched to the press that caused
// it (`possibleCauses`, `takePress`). A press is calm if the previous press anywhere on the page, ignored ones included, began at
// least FAST_SERIES_MS earlier. Times are read from the events; no timer runs. A button accepts a click when
// 1. the press was on this button, or no waiting press can explain the click;
// 2. or the press was on no button (a near miss) and began after this button was rendered. In a fast series it must also be outside the
//    box of the last activated button if that one has gone: it was still meant for that button;
// 3. and, for a mouse, a later click of a multi-click burst belongs to a burst that began on this button. A calm press begins a burst;
// 4. and, for a button that confirms a discard (reset, repeat), the press is calm. A click without a press is compared by its own time
//    with the last press.
// Keyboard, assistive-technology and programmatic clicks (`detail` 0) are always accepted.
//
// Held Enter (T-922): browsers click a button again on every key repeat, and focus may have moved to another button by then. The repeats
// are cancelled for every <button> of the page, so no click comes from them. Space clicks once, on release, and needs nothing.

/** Presses closer together than this are one fast series; it never confirms a discard. */
export const FAST_SERIES_MS = 500;
/** Some presses never get a click (a long press, for example). Keeping only the newest ones bounds the list. */
const MAX_WAITING = 16;

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** A `pointerdown`; `B` is the button type (an element, or anything comparable in unit tests). */
export interface Press<B> {
  /** Position in the order of all presses, to compare with the moment a button was rendered. */
  readonly seq: number;
  /** The button under the pointer, or null. */
  readonly button: B | null;
  readonly pointerId: number;
  readonly mouse: boolean;
  readonly x: number;
  readonly y: number;
  /** Milliseconds since the previous press anywhere on the page. */
  readonly sincePrevious: number;
}

/**
 * Finds the press that caused a click on `button` (null: a click on something else) and the presses that still wait for a click.
 * Clicks arrive in the order of their presses, so older presses than the one found on the button itself will get none.
 */
export function takePress<B>(
  waiting: readonly Press<B>[],
  button: B | null,
): { readonly press: Press<B> | null; readonly rest: readonly Press<B>[] } {
  const own = button === null ? -1 : waiting.findIndex((p) => p.button === button);
  if (own >= 0) return { press: waiting[own] ?? null, rest: waiting.slice(own + 1) };
  const [oldest, ...rest] = waiting;
  if (oldest === undefined) return { press: null, rest };
  // A near miss is the newest press; an older one that is still waiting has probably lost its click.
  const newest = rest.at(-1);
  if (button !== null && newest?.button === null) return { press: newest, rest: rest.slice(0, -1) };
  return { press: oldest, rest };
}

/**
 * The waiting presses that can have caused a click. A touch click may name its press by `pointerId`; where it names none (the id is
 * missing or belongs to no press), every waiting press can be the cause. A calm press ends the series before it: what still waits from
 * there (a second contact, a long press) has lost its click.
 */
export function possibleCauses<B>(
  waiting: readonly Press<B>[],
  click: { readonly pointerId?: number; readonly pointerType?: string },
): readonly Press<B>[] {
  const named =
    click.pointerType === 'touch' ? waiting.filter((p) => !p.mouse && p.pointerId === click.pointerId) : [];
  const causes = named.length > 0 ? named : waiting;
  return causes.slice(Math.max(0, causes.findLastIndex(isCalm)));
}

function isCalm({ sincePrevious }: { readonly sincePrevious: number }): boolean {
  return sincePrevious >= FAST_SERIES_MS;
}

export interface ClickFacts<B> {
  readonly button: B;
  /** `event.detail`: 0 without a pointer, else the position in the browser's multi-click burst. */
  readonly detail: number;
  readonly press: Press<B> | null;
  /** Number of the last press that began before the button was rendered. */
  readonly shownAt: number;
  /** The button that got the first click of the current burst. */
  readonly burstButton: B | null;
  /** Box of the last activated button, if that button has gone and the press is not calm. */
  readonly goneBox: Box | null;
  readonly confirmsDiscard: boolean;
  /** Milliseconds from the last press to this click. */
  readonly sinceLastPress: number;
}

export function acceptsClick<B>(click: ClickFacts<B>): boolean {
  const { button, detail, press, goneBox } = click;
  if (detail === 0) return true;
  if (press !== null && press.button !== button) {
    if (press.button !== null || press.seq <= click.shownAt) return false;
    if (goneBox !== null && contains(goneBox, press)) return false;
  }
  if (press?.mouse === true && detail > 1 && click.burstButton !== button) return false;
  return !click.confirmsDiscard || (press?.sincePrevious ?? click.sinceLastPress) >= FAST_SERIES_MS;
}

function contains(box: Box, { x, y }: { readonly x: number; readonly y: number }): boolean {
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

export interface PressTracker {
  /**
   * Follows the presses and clicks of the document, and cancels the repeats of a held Enter on its buttons; returns the cleanup.
   * The app shell calls it once.
   */
  listen(target: Document): () => void;
  /** Number of the last press so far: what a button remembers when it is rendered. */
  lastPress(): number;
  /** The decision for the click being handled; an accepted one makes `button` the last activated button. */
  accept(
    event: MouseEvent,
    button: HTMLButtonElement,
    options: { readonly shownAt: number; readonly confirmsDiscard: boolean },
  ): boolean;
}

function createPressTracker(): PressTracker {
  let seq = 0;
  let lastPressAt = -Infinity;
  let waiting: readonly Press<HTMLButtonElement>[] = [];
  let clickPress: Press<HTMLButtonElement> | null = null;
  let burstButton: HTMLButtonElement | null = null;
  let activated: { readonly button: HTMLButtonElement; readonly box: Box } | null = null;

  const buttonOf = (event: Event): HTMLButtonElement | null =>
    event.target instanceof Element ? event.target.closest('button') : null;

  const onPointerDown = (event: PointerEvent): void => {
    seq += 1;
    const sincePrevious = event.timeStamp - lastPressAt;
    lastPressAt = event.timeStamp;
    // Other mouse buttons produce no click.
    if (event.button !== 0) return;
    const press: Press<HTMLButtonElement> = {
      seq,
      button: buttonOf(event),
      pointerId: event.pointerId,
      mouse: event.pointerType === 'mouse',
      x: event.clientX,
      y: event.clientY,
      sincePrevious,
    };
    waiting = [...waiting, press].slice(-MAX_WAITING);
  };
  // The press became a scroll or a system gesture: it gets no click.
  const onPointerCancel = (event: PointerEvent): void => {
    const cancelled = waiting.findLast((p) => p.pointerId === event.pointerId);
    waiting = waiting.filter((p) => p !== cancelled);
  };
  // Capture phase: runs before the button's own handler, and also for clicks that no Button handles.
  const onClick = (event: MouseEvent & Partial<Pick<PointerEvent, 'pointerId' | 'pointerType'>>): void => {
    if (event.detail === 0) return;
    const button = buttonOf(event);
    const causes = possibleCauses(waiting, event);
    const { press } = takePress(causes, button);
    // If several presses can be the cause, the quickest one decides: a discard is never confirmed on a guess.
    clickPress = press && { ...press, sincePrevious: Math.min(...causes.map((p) => p.sincePrevious)) };
    // Clicks arrive in the order of their presses, so the older presses will get none.
    if (press !== null) waiting = waiting.filter((p) => p.seq > press.seq);
    // The system's double-click time can be longer than FAST_SERIES_MS, so `detail` alone does not show a new burst.
    if (event.detail === 1 || (clickPress !== null && isCalm(clickPress))) burstButton = button;
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat && event.key === 'Enter' && buttonOf(event) !== null) event.preventDefault();
  };

  return {
    listen(target) {
      target.addEventListener('keydown', onKeyDown, true);
      target.addEventListener('pointerdown', onPointerDown, true);
      target.addEventListener('pointercancel', onPointerCancel, true);
      target.addEventListener('click', onClick, true);
      return () => {
        target.removeEventListener('keydown', onKeyDown, true);
        target.removeEventListener('pointerdown', onPointerDown, true);
        target.removeEventListener('pointercancel', onPointerCancel, true);
        target.removeEventListener('click', onClick, true);
      };
    },
    lastPress: () => seq,
    accept(event, button, { shownAt, confirmsDiscard }) {
      const calm = clickPress !== null && isCalm(clickPress);
      const accepted = acceptsClick({
        button,
        detail: event.detail,
        press: clickPress,
        shownAt,
        burstButton,
        goneBox: activated !== null && !activated.button.isConnected && !calm ? activated.box : null,
        confirmsDiscard,
        sinceLastPress: event.timeStamp - lastPressAt,
      });
      if (accepted && event.detail > 0) activated = { button, box: button.getBoundingClientRect() };
      return accepted;
    },
  };
}

/** One per page, like the pointer events it follows. */
export const pressTracker = createPressTracker();
