import { describe, expect, test } from 'vitest';

import { acceptsClick, type ClickFacts, FAST_SERIES_MS, type Press, takePress } from './presses';

const press = (seq: number, button: string | null, extra: Partial<Press<string>> = {}): Press<string> => ({
  seq,
  button,
  pointerId: 1,
  mouse: false,
  x: 50,
  y: 50,
  sincePrevious: Infinity,
  ...extra,
});

/** A plain tap on «start», which was rendered after press 1. */
const click = (extra: Partial<ClickFacts<string>> = {}): ClickFacts<string> => ({
  button: 'start',
  detail: 1,
  press: press(2, 'start'),
  shownAt: 1,
  burstButton: 'start',
  goneBox: null,
  confirmsDiscard: false,
  sinceLastPress: 0,
  ...extra,
});

describe('takePress', () => {
  test('AC-13: a click takes the oldest press on its own button and drops the ones before it', () => {
    const [stale, first, second] = [press(1, 'back'), press(2, 'step'), press(3, 'step')];
    expect(takePress([stale, first, second], 'step')).toEqual({ press: first, rest: [second] });
  });

  test('AC-13: without a press on the button a click takes the newest press if that one was on no button', () => {
    const near = press(2, null);
    expect(takePress([near], 'start')).toEqual({ press: near, rest: [] });
    expect(takePress([press(1, 'back'), near], 'start')).toEqual({ press: near, rest: [] });
  });

  test('AC-8: otherwise a click takes the oldest press, which is on another button', () => {
    const [first, second] = [press(1, 'next'), press(2, 'next')];
    expect(takePress([first, second], 'start')).toEqual({ press: first, rest: [second] });
  });

  test('AC-13: a click on something else uses up the oldest press', () => {
    const [first, second] = [press(1, null), press(2, null)];
    expect(takePress([first, second], null)).toEqual({ press: first, rest: [second] });
  });

  test('AC-13: no waiting press', () => {
    expect(takePress([], 'start')).toEqual({ press: null, rest: [] });
  });
});

describe('acceptsClick', () => {
  test('AC-13: a press on the button counts, also when touch taps are numbered as one burst', () => {
    expect(acceptsClick(click())).toBe(true);
    expect(acceptsClick(click({ detail: 3, burstButton: 'close' }))).toBe(true);
  });

  test('AC-13: a click that no press explains counts', () => {
    expect(acceptsClick(click({ press: null }))).toBe(true);
  });

  test('AC-8: a press on another button does not count', () => {
    expect(acceptsClick(click({ press: press(1, 'next') }))).toBe(false);
    expect(acceptsClick(click({ press: press(2, 'next') }))).toBe(false);
  });

  test('AC-13 AC-8: a near miss counts if it began after the button was rendered', () => {
    expect(acceptsClick(click({ press: press(2, null) }))).toBe(true);
    expect(acceptsClick(click({ press: press(1, null) }))).toBe(false);
  });

  test('AC-8: a near miss inside the box of the activated button that has gone does not count', () => {
    const goneBox = { left: 0, right: 100, top: 0, bottom: 60 };
    expect(acceptsClick(click({ press: press(2, null), goneBox }))).toBe(false);
    expect(acceptsClick(click({ press: press(2, null, { x: 101 }), goneBox }))).toBe(true);
    expect(acceptsClick(click({ goneBox })), 'a press on the button itself does').toBe(true);
  });

  test('AC-6: a mouse burst counts only on the button it began on', () => {
    const mouse = press(2, 'start', { mouse: true });
    expect(acceptsClick(click({ detail: 2, press: mouse, burstButton: 'next' }))).toBe(false);
    expect(acceptsClick(click({ detail: 2, press: mouse, burstButton: 'start' }))).toBe(true);
  });

  test('AC-4 AC-8: a discard is confirmed only by a press that does not follow another one quickly', () => {
    const after = (sincePrevious: number, confirmsDiscard = true): boolean =>
      acceptsClick(click({ press: press(2, 'start', { sincePrevious }), confirmsDiscard }));
    expect(after(FAST_SERIES_MS - 1)).toBe(false);
    expect(after(FAST_SERIES_MS)).toBe(true);
    expect(after(Infinity), 'the first press on the page').toBe(true);
    expect(after(0, false), 'other buttons never wait').toBe(true);
  });

  test('AC-4 AC-8: a click without a press is compared by its own time with the last press', () => {
    const at = (sinceLastPress: number): boolean =>
      acceptsClick(click({ press: null, confirmsDiscard: true, sinceLastPress }));
    expect(at(FAST_SERIES_MS - 1)).toBe(false);
    expect(at(FAST_SERIES_MS)).toBe(true);
  });

  test('AC-17: a click without a pointer always counts', () => {
    expect(
      acceptsClick(
        click({ detail: 0, press: press(1, 'next', { sincePrevious: 0 }), confirmsDiscard: true }),
      ),
    ).toBe(true);
  });
});
