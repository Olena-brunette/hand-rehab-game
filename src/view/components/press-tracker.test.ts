// The press tracker driven through its real listeners with fake events, no DOM (T-921; AC-4, AC-6, AC-8, AC-13).
// General rule: after a pause of FAST_SERIES_MS, one tap that the browser delivers to a button always acts, whatever happened before.
// Browser facts the fake pages follow, recorded in Playwright (emulation, not a device):
// - Chromium touch: every contact has its own `pointerId` and its click carries the same one. Clicks keep the order of the presses, but
//   on a busy page they arrive after later presses. `detail` counts quick taps, also on different buttons.
// - WebKit touch: the click comes before the next press, with an id of no press, `pointerType` mouse and `detail` 1.
// - Mouse, both: always `pointerId` 1, the click comes before the next press, `detail` counts within the system's double-click time.
//   That time can be longer than FAST_SERIES_MS.
// - Several contacts at once, a scroll and a right button press get no click.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { PressTracker } from './presses';
import { FAST_SERIES_MS } from './presses';

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

class FakeElement {
  isConnected = true;
  constructor(
    readonly name: string,
    readonly box: Box | null,
  ) {}
  closest(): this | null {
    return this.box === null ? null : this;
  }
  getBoundingClientRect(): Box | null {
    return this.box;
  }
}

class FakeButton extends FakeElement {
  /** What Button.tsx remembers when it is rendered. */
  readonly shownAt: number;
  constructor(
    tracker: PressTracker,
    name: string,
    box: Box,
    readonly confirmsDiscard = false,
  ) {
    super(name, box);
    this.shownAt = tracker.lastPress();
  }
}

type Engine = 'chromium' | 'webkit';
type Pointer = 'touch' | 'mouse';
interface PressOptions {
  readonly x?: number;
  readonly pointer?: Pointer;
  readonly mouseButton?: number;
}
interface FakePress {
  readonly pointerId: number;
  readonly pointer: Pointer;
  readonly at: number;
  readonly x: number;
}

/** A document that only passes events to the tracker's listeners, as `engine` numbers them. */
class FakePage {
  private readonly listeners = new Map<string, (event: unknown) => void>();
  private contacts = 1;
  now = 1000;

  constructor(
    readonly tracker: PressTracker,
    readonly engine: Engine,
  ) {
    const target = {
      addEventListener: (type: string, listener: (event: unknown) => void) => {
        this.listeners.set(type, listener);
      },
      removeEventListener: () => undefined,
    };
    tracker.listen(target as unknown as Document);
  }

  wait(ms: number): void {
    this.now += ms;
  }

  press(target: FakeElement, { x = 50, pointer = 'touch', mouseButton = 0 }: PressOptions = {}): FakePress {
    if (pointer === 'touch') this.contacts += 1;
    const pointerId = pointer === 'mouse' ? 1 : this.engine === 'chromium' ? this.contacts : 0;
    const press = { pointerId, pointer, at: this.now, x };
    this.send('pointerdown', target, { ...press, detail: 0, button: mouseButton });
    return press;
  }

  cancel(press: FakePress, target: FakeElement): void {
    this.send('pointercancel', target, { ...press, detail: 0, button: 0 });
  }

  /** The browser delivers the click of `press` to `target`; true if the target is a button and accepts it. */
  click(press: FakePress, target: FakeElement, detail = 1): boolean {
    const foreign = this.engine === 'webkit' && press.pointer === 'touch';
    const event = this.send('click', target, {
      ...press,
      ...(foreign ? { pointerId: 1, pointer: 'mouse' as const } : {}),
      detail,
      button: 0,
    });
    if (!(target instanceof FakeButton)) return false;
    const { shownAt, confirmsDiscard } = target;
    return this.tracker.accept(event as unknown as MouseEvent, target as unknown as HTMLButtonElement, {
      shownAt,
      confirmsDiscard,
    });
  }

  private send(
    type: string,
    target: FakeElement,
    { pointer, at, x, ...rest }: FakePress & { readonly detail: number; readonly button: number },
  ): object {
    const event = { ...rest, type, target, pointerType: pointer, timeStamp: at, clientX: x, clientY: 30 };
    this.listeners.get(type)?.(event);
    return event;
  }
}

/** A tracker without history: the module keeps one per page. */
async function newPage(engine: Engine): Promise<FakePage> {
  vi.resetModules();
  const { pressTracker } = await import('./presses');
  return new FakePage(pressTracker, engine);
}

const WIDE: Box = { left: 0, right: 168, top: 0, bottom: 60 };
const NARROW: Box = { left: 0, right: 83, top: 0, bottom: 60 };
/** Beside NARROW, inside WIDE. */
const BESIDE_X = 90;
const text = new FakeElement('text', null);

beforeEach(() => {
  vi.stubGlobal('Element', FakeElement);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(['chromium', 'webkit'] as const)('T-921: calm taps, %s events', (engine) => {
  test('AC-13 AC-4: a near miss in the place of a button that has gone acts after a pause', async () => {
    const page = await newPage(engine);
    const next = new FakeButton(page.tracker, 'next', WIDE);
    expect(page.click(page.press(next), next), 'the first tap').toBe(true);
    next.isConnected = false;
    const start = new FakeButton(page.tracker, 'start', NARROW);

    page.wait(FAST_SERIES_MS - 1);
    expect(page.click(page.press(text, { x: BESIDE_X }), start), 'AC-8: part of a fast series').toBe(false);
    page.wait(FAST_SERIES_MS);
    expect(page.click(page.press(text, { x: BESIDE_X }), start), 'AC-13: after a pause').toBe(true);
  });

  test.each([1, 2, 3])(
    'AC-13 AC-4: one calm tap confirms after %i touches with palm and finger together',
    async (count) => {
      const page = await newPage(engine);
      const confirm = new FakeButton(page.tracker, 'confirm', WIDE, true);
      for (let i = 0; i < count; i++) {
        page.press(text);
        page.wait(120);
        page.press(confirm);
        page.wait(FAST_SERIES_MS);
      }
      expect(page.click(page.press(confirm), confirm)).toBe(true);
    },
  );

  test('AC-8: a fast press does not confirm in place of a calm one that got no click', async () => {
    const page = await newPage(engine);
    const confirm = new FakeButton(page.tracker, 'confirm', WIDE, true);
    page.press(confirm);
    page.wait(FAST_SERIES_MS - 1);
    expect(page.click(page.press(confirm), confirm)).toBe(false);
  });
});

test('T-921 AC-13: a calm mouse click acts although the system counts it as a double click', async () => {
  const page = await newPage('chromium');
  const next = new FakeButton(page.tracker, 'next', WIDE);
  page.click(page.press(next, { pointer: 'mouse' }), next);
  next.isConnected = false;
  const start = new FakeButton(page.tracker, 'start', NARROW);
  page.wait(FAST_SERIES_MS);
  expect(page.click(page.press(start, { pointer: 'mouse' }), start, 2)).toBe(true);
});

test('T-922 AC-13: only the repeats of a held Enter on a button are cancelled', async () => {
  vi.resetModules();
  const { pressTracker } = await import('./presses');
  let onKeyDown: ((event: unknown) => void) | undefined;
  pressTracker.listen({
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (type === 'keydown') onKeyDown = listener;
    },
  } as unknown as Document);
  const cancelled = (key: string, repeat: boolean, target: FakeElement): boolean => {
    const preventDefault = vi.fn();
    onKeyDown?.({ key, repeat, target, preventDefault });
    return preventDefault.mock.calls.length > 0;
  };
  const button = new FakeElement('button', WIDE);

  expect(cancelled('Enter', false, button), 'the press itself').toBe(false);
  expect(cancelled('Enter', true, button), 'a repeat').toBe(true);
  expect(cancelled('Enter', false, button), 'the next press').toBe(false);
  expect(cancelled('Enter', true, text), 'a repeat outside a button').toBe(false);
  expect(cancelled(' ', true, button), 'Space').toBe(false);
  expect(cancelled('Tab', true, button), 'Tab').toBe(false);
});

// ---------------------------------------------------------------------------------------------------------------------
// The same rules over random histories. Every history follows from its seed, which the failure message names.

const HISTORIES = 400;
const PRESSES = 60;

/** mulberry32: small, seeded, the same on every machine. */
function randomFrom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What must happen to a click, by the texts of T-903, T-918 and T-921 only. */
type Rule =
  /** The press began before the button was rendered. */
  | 'leftover'
  /** A press on a discard-confirming button less than FAST_SERIES_MS after the previous one. */
  | 'fast discard'
  /** A press at least FAST_SERIES_MS after the previous one. */
  | 'calm'
  /** Anything else, a quick tap or near miss: decided by the tests of T-903 and T-918, not here. */
  | 'other';
interface Verdict {
  readonly rule: Rule;
  readonly accepted: boolean;
  /** Seed and the last events. */
  readonly story: string;
}

async function playHistory(seed: number): Promise<Verdict[]> {
  const random = randomFrom(seed);
  const chance = (p: number): boolean => random() < p;
  const pick = <T>(first: T, ...others: T[]): T =>
    [first, ...others][Math.floor(random() * (others.length + 1))] ?? first;

  const page = await newPage(chance(0.5) ? 'chromium' : 'webkit');
  const { tracker, engine } = page;
  const doubleClickMs = pick(300, 500, 900);
  const verdicts: Verdict[] = [];
  const story: string[] = [];
  let presses = 0;
  let lastPressAt = -Infinity;
  let burst = 0;
  let lastClickPress = { at: -Infinity, pointer: 'touch' as Pointer };

  // Two places on the page, each with one button at a time.
  const renderedAfter = new Map<FakeButton, number>();
  const render = (place: number): FakeButton => {
    const old = places[place];
    if (old !== undefined) old.isConnected = false;
    const box = pick(WIDE, NARROW);
    const button = new FakeButton(tracker, `b${String(renderedAfter.size)}`, box, chance(0.4));
    renderedAfter.set(button, presses);
    places[place] = button;
    story.push(`render ${button.name}${button.confirmsDiscard ? ' (discard)' : ''}`);
    return button;
  };
  const places: FakeButton[] = [];
  render(0);
  render(1);

  interface Pending {
    readonly press: FakePress;
    readonly number: number;
    readonly since: number;
    /** Where the click goes: whatever button is in this place by then; null: the text. */
    readonly place: number | null;
  }
  const pending: Pending[] = [];

  const press = (place: number | null, options: PressOptions, beside: boolean): Pending => {
    const target = place === null || beside ? text : (places[place] ?? text);
    const since = page.now - lastPressAt;
    lastPressAt = page.now;
    presses += 1;
    story.push(
      `${options.pointer ?? 'touch'} press ${String(presses)} on ${target.name}${options.mouseButton === 2 ? ' (right)' : ''}, +${String(since)} ms`,
    );
    return { press: page.press(target, options), number: presses, since, place };
  };

  const deliver = ({ press: cause, number, since, place }: Pending): void => {
    const target = place === null ? text : (places[place] ?? text);
    const counts = engine === 'chromium' || cause.pointer === 'mouse';
    const inBurst =
      counts &&
      cause.pointer === lastClickPress.pointer &&
      cause.at - lastClickPress.at < (cause.pointer === 'mouse' ? doubleClickMs : 300);
    burst = inBurst ? burst + 1 : 1;
    lastClickPress = cause;
    const accepted = page.click(cause, target, burst);
    story.push(
      `click of press ${String(number)} on ${target.name}, detail ${String(burst)}: ${String(accepted)}`,
    );
    if (!(target instanceof FakeButton)) return;
    const rule: Rule =
      number <= (renderedAfter.get(target) ?? 0)
        ? 'leftover'
        : since >= FAST_SERIES_MS
          ? 'calm'
          : target.confirmsDiscard
            ? 'fast discard'
            : 'other';
    verdicts.push({
      rule,
      accepted,
      story: `seed ${String(seed)}, ${engine}, press ${String(number)}: …${story.slice(-14).join('; ')}`,
    });
    if (accepted && place !== null && chance(0.6)) render(place);
  };
  const deliverAll = (): void => {
    for (const p of pending.splice(0)) deliver(p);
  };

  while (presses < PRESSES) {
    page.wait(pick(20, 100, 300, FAST_SERIES_MS - 1, FAST_SERIES_MS, 700, 3000));
    const place = pick(0, 1, null);
    const pointer: Pointer = chance(0.3) ? 'mouse' : 'touch';
    // Only Chromium's touch clicks can be late.
    if (pointer === 'mouse') deliverAll();

    const kind = random();
    if (kind < 0.2) {
      // Several contacts at once: no click for any of them.
      deliverAll();
      press(chance(0.5) ? null : place, {}, false);
      page.wait(pick(0, 80, 200));
      press(place, {}, false);
    } else if (kind < 0.3) {
      // A long press or another gesture that ends without a click.
      press(place, { pointer }, chance(0.3));
    } else if (kind < 0.4) {
      const scroll = press(place, {}, false);
      page.cancel(scroll.press, text);
      story.push('scroll');
    } else if (kind < 0.47) {
      deliverAll();
      press(place, { pointer: 'mouse', mouseButton: 2 }, false);
    } else {
      // The browser gives a touch just beside a button to the button.
      const beside = pointer === 'touch' && place !== null && chance(0.35);
      pending.push(press(place, { pointer, x: beside ? BESIDE_X : 50 }, beside));
      // Something else changes the page between the press and its click.
      if (chance(0.15)) render(pick(0, 1));
      if (engine === 'webkit' || pointer === 'mouse' || chance(0.75)) deliverAll();
    }
  }
  deliverAll();
  return verdicts;
}

describe('T-921: any history of presses, with and without clicks', () => {
  const played = async (rule: Rule): Promise<Verdict[]> => {
    const all: Verdict[] = [];
    for (let seed = 1; seed <= HISTORIES; seed++) all.push(...(await playHistory(seed)));
    return all.filter((v) => v.rule === rule);
  };
  /** The count of wrong decisions and the first few of them; enough cases, so the test cannot pass empty. */
  const wrong = (cases: readonly Verdict[], expected: boolean): { count: number; first: string[] } => {
    expect(cases.length, 'the histories contain the case').toBeGreaterThan(200);
    const failures = cases.filter((v) => v.accepted !== expected);
    return { count: failures.length, first: failures.slice(0, 2).map((v) => v.story) };
  };
  const NONE = { count: 0, first: [] };

  test('AC-13 AC-4: a press after a pause, whose click the browser delivers to a button, is accepted', async () => {
    expect(wrong(await played('calm'), true)).toEqual(NONE);
  });
  test('AC-8 AC-6: a click whose press began before the button was rendered is rejected', async () => {
    expect(wrong(await played('leftover'), false)).toEqual(NONE);
  });
  test('AC-4 AC-8: a press soon after the previous one never confirms a discard', async () => {
    expect(wrong(await played('fast discard'), false)).toEqual(NONE);
  });
});
