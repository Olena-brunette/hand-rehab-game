// A real tap is never silently lost, and a leftover press never activates a new button (T-918, keeps T-903; spec AC-4, AC-6, AC-8,
// AC-13). Browser facts behind the cases, recorded with this file's event log:
// - Chromium counts quick touch taps near each other as one burst (`detail` 2, 3, …), also when they are on different buttons.
// - WebKit gives touch taps `detail` 1. A tap just beside a button puts `pointerdown` on the element under the finger and hands only
//   the click to the button. Playwright's WebKit does this; iOS is expected to, but only a device can show it.
// Real taps: CDP touch events in Chromium, `touchscreen.tap` in the WebKit touch project. Desktop WebKit has no touch input here, so
// the tap tests skip it; the event-sequence and mouse tests run in every desktop project. Emulation, never a device.
import type { CDPSession, Page } from '@playwright/test';

import {
  expect,
  openSim,
  resetSim,
  ROOM_NAMES,
  setTextSize,
  setViewport,
  state,
  test,
  type TextSize,
  UI,
} from './fixtures';

interface Size {
  readonly width: number;
  readonly height: number;
}
interface Point {
  readonly x: number;
  readonly y: number;
}
interface Rect extends Point {
  readonly width: number;
  readonly height: number;
}

const GAPS_MS = [100, 200, 300, 500] as const;
const at = (size: Size, text: TextSize): string =>
  `${String(size.width)}×${String(size.height)}, ${String(text)}% text`;

// ---------------------------------------------------------------------------------------------------------------------
// Page helpers

/** Logs the presses and clicks the page receives, with the button they land on, for the failure messages. */
async function logEvents(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: string[] = [];
    const times: number[] = [];
    Object.assign(window, { tapLog: log, pressTimes: times });
    for (const type of ['pointerdown', 'click'])
      document.addEventListener(
        type,
        (e) => {
          if (type === 'pointerdown') times.push(e.timeStamp);
          const target = e.target instanceof Element ? e.target : null;
          const name = target?.closest('button')?.textContent ?? target?.tagName ?? '?';
          log.push(
            `${type === 'click' ? `click(detail ${String((e as MouseEvent).detail)})` : 'press'} «${name}»`,
          );
        },
        true,
      );
  });
}

async function takeLog(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { tapLog: string[] }).tapLog.splice(0).join(', '));
}

/** The longest pause between two presses since the last call, by event time. */
async function longestGap(page: Page): Promise<number> {
  return page.evaluate(() => {
    const times = (window as unknown as { pressTimes: number[] }).pressTimes.splice(0);
    return Math.max(0, ...times.slice(1).map((time, i) => time - (times[i] ?? time)));
  });
}

/** Scrolls the named button into view and returns its box; throws if the button is not shown. */
async function boxOf(page: Page, name: string): Promise<Rect> {
  const handle = await page.waitForFunction(
    (n) => {
      const el = [...document.querySelectorAll('button')].find((b) => b.textContent === n);
      if (el === undefined) return null;
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    },
    name,
    { polling: 10, timeout: 5_000 },
  );
  const box = await handle.jsonValue();
  if (box === null) throw new Error(`«${name}» is not shown`);
  return box;
}

const centre = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function intersection(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y,
  };
}

/** Setup only: activates a button without a pointer (`detail` 0), so no press is left behind for the code under test. */
async function activate(page: Page, name: string): Promise<void> {
  await boxOf(page, name);
  await page.evaluate((n) => {
    [...document.querySelectorAll('button')].find((b) => b.textContent === n)?.click();
  }, name);
}

type Start = 'room' | 'ready' | 'reminder' | 'active' | 'completed';

/** From clean test data: a room under repair, or the check task of «Плата» at level 1 in the given state. */
async function arrive(page: Page, start: Start): Promise<void> {
  await resetSim(page);
  if (start === 'room') {
    await page.evaluate((name) => {
      [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(name))?.click();
    }, ROOM_NAMES.vantazhnyi);
    await boxOf(page, UI.toStation);
    return;
  }
  await page.evaluate(() => window.__rehabTest?.openCheckTask('plata'));
  await boxOf(page, UI.start);
  if (start === 'ready') return;
  await activate(page, UI.start);
  await boxOf(page, UI.reminderClose);
  if (start === 'reminder') return;
  await activate(page, UI.reminderClose);
  await boxOf(page, UI.step);
  if (start === 'active') return;
  await page.evaluate(() => window.__rehabTest?.completeTask());
  await boxOf(page, UI.nextLevel);
}

async function prepare(page: Page, size: Size, text: TextSize): Promise<void> {
  await openSim(page);
  await setViewport(page, size);
  await setTextSize(page, text);
  await logEvents(page);
}

/** What the player has after the presses; compared as a whole, so a failure shows every difference. */
async function outcome(page: Page) {
  const s = await state(page);
  return {
    screen: s.screen.name,
    level: s.games.plata.level,
    history: s.games.plata.historyCount,
    lifecycle: s.task?.lifecycle ?? null,
    done: s.task?.progress.done ?? null,
    reminder: s.reminderOpen,
    dialog: s.dialog?.kind ?? null,
  };
}

/** Lets a click that the browser still holds back arrive before the outcome is read (longer than any double-tap wait). */
async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(400);
}

// ---------------------------------------------------------------------------------------------------------------------
// Real taps

const sessions = new WeakMap<Page, CDPSession>();

async function tap(page: Page, { x, y }: Point): Promise<void> {
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    await page.touchscreen.tap(x, y);
    return;
  }
  const cdp = sessions.get(page) ?? (await page.context().newCDPSession(page));
  sessions.set(page, cdp);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function waitUntil(page: Page, time: number): Promise<void> {
  const left = time - Date.now();
  if (left > 0) await page.waitForTimeout(left);
}

/** `count` taps on one spot, `gap` ms from start to start. */
async function tapSpot(page: Page, spot: Point, count: number, gap: number): Promise<void> {
  const start = Date.now();
  for (let i = 0; i < count; i++) {
    await waitUntil(page, start + i * gap);
    await tap(page, spot);
  }
}

interface Pair {
  readonly first: string;
  readonly second: string;
  readonly start: Start;
  /** Both taps go to one spot that belongs to both buttons; without it, each tap goes to the centre of its own button. */
  readonly sameSpot: boolean;
  readonly expected: Awaited<ReturnType<typeof outcome>>;
  readonly sizes: readonly (readonly [Size, TextSize])[];
}

const ON_HISTORY: Pair['expected'] = {
  screen: 'history',
  level: 1,
  history: 0,
  lifecycle: null,
  done: null,
  reminder: false,
  dialog: null,
};

const PAIRS: readonly Pair[] = [
  {
    first: UI.reminderClose,
    second: UI.step,
    start: 'reminder',
    sameSpot: true,
    expected: {
      screen: 'game',
      level: 1,
      history: 0,
      lifecycle: 'active',
      done: 1,
      reminder: false,
      dialog: null,
    },
    sizes: [
      [{ width: 640, height: 280 }, 100],
      [{ width: 667, height: 331 }, 200],
      [{ width: 360, height: 560 }, 200],
    ],
  },
  {
    first: UI.toStation,
    second: UI.history,
    start: 'room',
    sameSpot: true,
    expected: ON_HISTORY,
    sizes: [
      [{ width: 640, height: 280 }, 100],
      [{ width: 863, height: 360 }, 100],
      [{ width: 360, height: 560 }, 200],
    ],
  },
  {
    // «Назад» is at the top and does not share a usable spot with «Історія» at any phone size tried.
    first: UI.back,
    second: UI.history,
    start: 'ready',
    sameSpot: false,
    expected: ON_HISTORY,
    sizes: [
      [{ width: 640, height: 280 }, 100],
      [{ width: 640, height: 280 }, 200],
    ],
  },
  {
    first: UI.nextLevel,
    second: UI.start,
    start: 'completed',
    sameSpot: true,
    expected: {
      screen: 'game',
      level: 2,
      history: 1,
      lifecycle: 'active',
      done: 0,
      reminder: true,
      dialog: null,
    },
    sizes: [
      [{ width: 863, height: 360 }, 100],
      [{ width: 390, height: 664 }, 100],
      [{ width: 667, height: 331 }, 200],
    ],
  },
];

test.describe('T-918: real touch taps', () => {
  test.use({ hasTouch: true });
  test.skip(
    ({ browserName, isMobile }) => browserName === 'webkit' && !isMobile,
    'touch in WebKit is covered by the webkit-touch project',
  );

  for (const { first, second, start, sameSpot, expected, sizes } of PAIRS)
    for (const [size, text] of sizes)
      test(`AC-13 AC-4: quick taps «${first}» then «${second}» each act once (${at(size, text)})`, async ({
        page,
      }) => {
        await prepare(page, size, text);

        // Where the buttons are, found without a pointer.
        await arrive(page, start);
        const firstBox = await boxOf(page, first);
        await activate(page, first);
        const shared = intersection(firstBox, await boxOf(page, second));
        if (sameSpot) {
          expect(shared.width, `«${second}» overlaps the place of «${first}»`).toBeGreaterThanOrEqual(20);
          expect(shared.height, `«${second}» overlaps the place of «${first}»`).toBeGreaterThanOrEqual(20);
        }

        for (const gap of GAPS_MS) {
          await arrive(page, start);
          const box = await boxOf(page, first);
          await takeLog(page);
          const begun = Date.now();
          await tap(page, centre(sameSpot ? shared : box));
          // A person scrolls to the second button if needed; the first pass above measured it after the same scroll.
          const secondBox = await boxOf(page, second);
          const next = centre(sameSpot ? shared : secondBox);
          await waitUntil(page, begun + gap);
          await tap(page, next);
          await settle(page);
          expect
            .soft(
              await outcome(page),
              `AC-13: both taps act, ${String(gap)} ms apart. Events: ${await takeLog(page)}`,
            )
            .toEqual(expected);
        }
      });

  for (const [size, text] of [
    [{ width: 640, height: 280 }, 100],
    [{ width: 667, height: 331 }, 200],
  ] as const)
    test(`AC-13 AC-4: five steady quick taps on one spot: «${UI.reminderClose}» closes, then every tap on «${UI.step}» counts (${at(size, text)})`, async ({
      page,
    }) => {
      await prepare(page, size, text);
      await arrive(page, 'reminder');
      const closeBox = await boxOf(page, UI.reminderClose);
      await activate(page, UI.reminderClose);
      const spot = centre(intersection(closeBox, await boxOf(page, UI.step)));

      for (const gap of [100, 200] as const) {
        await arrive(page, 'reminder');
        await boxOf(page, UI.reminderClose);
        await takeLog(page);
        await tapSpot(page, spot, 5, gap);
        await settle(page);
        // Tap 1 closes the reminder, taps 2 to 4 are the task's three steps, tap 5 finds no button: the step button is gone.
        expect
          .soft(
            await outcome(page),
            `AC-13: every tap counts, ${String(gap)} ms apart. Events: ${await takeLog(page)}`,
          )
          .toEqual({
            screen: 'game',
            level: 1,
            history: 1,
            lifecycle: 'completed',
            done: 3,
            reminder: false,
            dialog: null,
          });
      }
    });

  test('AC-13 AC-4: taps a few pixels beside a button, which the browser gives to the button, act', async ({
    page,
  }) => {
    await prepare(page, { width: 390, height: 664 }, 100);
    const beside = async (name: string): Promise<Point> => {
      const box = await boxOf(page, name);
      return { x: box.x + box.width + 4, y: box.y + box.height / 2 };
    };
    // Whether a browser hands such a tap to the button is its own choice; when it does, the tap must count.
    const given = (log: string, name: string): number => log.split(`) «${name}»`).length - 1;

    await arrive(page, 'ready');
    await takeLog(page);
    await tap(page, await beside(UI.start));
    await settle(page);
    const startLog = await takeLog(page);
    expect
      .soft((await outcome(page)).lifecycle, `AC-13: «${UI.start}». Events: ${startLog}`)
      .toBe(given(startLog, UI.start) > 0 ? 'active' : 'ready');

    await arrive(page, 'active');
    const spot = await beside(UI.step);
    await takeLog(page);
    await tapSpot(page, spot, 2, 500);
    await settle(page);
    const stepLog = await takeLog(page);
    expect
      .soft((await outcome(page)).done, `AC-13: «${UI.step}». Events: ${stepLog}`)
      .toBe(given(stepLog, UI.step));
  });

  // Separate touch taps may go on to the buttons that replace «Наступний рівень» (start the task, open a dialog). They must never
  // take the level away: at 200% text the third tap lands on «Скинути рівень», the confirm button of the reset dialog.
  for (const [size, text] of [
    [{ width: 360, height: 560 }, 200],
    [{ width: 390, height: 664 }, 200],
    [{ width: 667, height: 331 }, 200],
    [{ width: 863, height: 360 }, 100],
  ] as const)
    test(`AC-6 AC-8: a fast triple tap anywhere on «${UI.nextLevel}» leaves level 2 and one history entry (${at(size, text)})`, async ({
      page,
    }) => {
      await prepare(page, size, text);
      for (const fx of [0.1, 0.5, 0.9])
        for (const fy of [0.2, 0.5, 0.8]) {
          await arrive(page, 'completed');
          const box = await boxOf(page, UI.nextLevel);
          await takeLog(page);
          await tapSpot(page, { x: box.x + box.width * fx, y: box.y + box.height * fy }, 3, 100);
          await settle(page);
          const { level, history } = await outcome(page);
          expect
            .soft({ level, history }, `AC-6: exactly one level up. Events: ${await takeLog(page)}`)
            .toEqual({ level: 2, history: 1 });
        }
    });

  for (const [size, text] of [
    [{ width: 390, height: 664 }, 200],
    [{ width: 667, height: 331 }, 200],
  ] as const)
    test(`AC-8: a fast double tap on «${UI.reset}» does not confirm the reset (${at(size, text)})`, async ({
      page,
    }) => {
      await prepare(page, size, text);
      for (const fy of [0.2, 0.5, 0.8]) {
        await arrive(page, 'completed');
        await activate(page, UI.nextLevel);
        const box = await boxOf(page, UI.reset);
        await takeLog(page);
        await tapSpot(page, { x: box.x + box.width / 2, y: box.y + box.height * fy }, 2, 100);
        await settle(page);
        expect
          .soft((await outcome(page)).level, `AC-8: the level is kept. Events: ${await takeLog(page)}`)
          .toBe(2);
      }
    });
});

// ---------------------------------------------------------------------------------------------------------------------
// The confirm buttons that discard something: «Скинути рівень» and «Почати знову». They ignore a pointer press that follows the
// previous press anywhere on the page too quickly (one named interval, 500 ms at the time of writing), and an ignored press counts
// as the previous one. So a fast series of any length discards nothing, and after a pause the whole button works. The keyboard
// never waits.

const RESET_CONFIRM = 'Скинути рівень';
const REPEAT_CONFIRM = 'Почати знову';
const SERIES_GAPS_MS = [100, 300] as const;
/** A slower series is not the case under test: the machine was busy, so the round is repeated. */
const MAX_SERIES_GAP_MS = 450;
const PAUSE_MS = 700;

interface Discard {
  /** Buttons pressed in turn, one of them at a time under the same spot; the last one opens the dialog. */
  readonly path: readonly string[];
  readonly confirm: string;
  readonly sizes: readonly Size[];
}

const PHONE_200: Size = { width: 390, height: 664 };
const SMALL_LANDSCAPE_200: Size = { width: 568, height: 320 };
const NEXT_THEN_RESET: Discard = {
  path: [UI.nextLevel, UI.reset],
  confirm: RESET_CONFIRM,
  sizes: [{ width: 360, height: 560 }, PHONE_200, SMALL_LANDSCAPE_200],
};
const RESET: Discard = {
  path: [UI.reset],
  confirm: RESET_CONFIRM,
  sizes: [PHONE_200, SMALL_LANDSCAPE_200, { width: 667, height: 331 }],
};
const REPEAT: Discard = {
  path: [UI.repeat],
  confirm: REPEAT_CONFIRM,
  sizes: [PHONE_200, SMALL_LANDSCAPE_200, { width: 640, height: 280 }],
};

/** `path[0]` is shown and there is something to lose: level 2, or level 1 with one step done. */
async function arriveWithProgress(page: Page, { path }: Discard): Promise<void> {
  if (path[0] === UI.repeat) {
    await arrive(page, 'active');
    await activate(page, UI.step);
  } else {
    await arrive(page, 'completed');
    if (path[0] === UI.reset) await activate(page, UI.nextLevel);
  }
  await boxOf(page, path[0] ?? '');
}

/** Presses the path without a pointer: the part of the confirm button that lies on every button of the path. */
async function measureConfirm(page: Page, discard: Discard): Promise<Rect> {
  await arriveWithProgress(page, discard);
  let shared: Rect | null = null;
  for (const name of discard.path) {
    const box = await boxOf(page, name);
    shared = shared === null ? box : intersection(shared, box);
    await activate(page, name);
  }
  // WebKit scrolls the focused cancel button into view a moment after the dialog opens; an earlier scroll would replace that one.
  await settle(page);
  const confirm = await boxOf(page, discard.confirm);
  shared = shared === null ? confirm : intersection(shared, confirm);
  expect(shared.width, `«${discard.confirm}» overlaps ${discard.path.join(', ')}`).toBeGreaterThanOrEqual(20);
  expect(shared.height, `«${discard.confirm}» overlaps ${discard.path.join(', ')}`).toBeGreaterThanOrEqual(
    20,
  );
  return shared;
}

/** Level, history and in-task progress: what a fast series must not take away. */
async function kept(page: Page): Promise<{ level: number; history: number; done: number | null }> {
  const { level, history, done } = await outcome(page);
  return { level, history, done };
}

test.describe('T-918: a fast series never confirms a discard', () => {
  test.use({ hasTouch: true });
  test.skip(
    ({ browserName, isMobile }) => browserName === 'webkit' && !isMobile,
    'touch in WebKit is covered by the webkit-touch project',
  );

  for (const discard of [NEXT_THEN_RESET, RESET, REPEAT])
    for (const size of discard.sizes)
      test(`AC-4 AC-6 AC-8: 3, 5 and 8 fast taps on «${discard.path[0] ?? ''}» over «${discard.confirm}» discard nothing (${at(size, 200)})`, async ({
        page,
      }) => {
        await prepare(page, size, 200);
        const spot = centre(await measureConfirm(page, discard));
        const expected =
          discard === REPEAT ? { level: 1, history: 0, done: 1 } : { level: 2, history: 1, done: 0 };

        for (const count of [3, 5, 8])
          for (const gap of SERIES_GAPS_MS) {
            let slowest = Infinity;
            for (let round = 0; round < 3 && slowest > MAX_SERIES_GAP_MS; round++) {
              await arriveWithProgress(page, discard);
              await takeLog(page);
              await longestGap(page);
              await tapSpot(page, spot, count, gap);
              await settle(page);
              slowest = await longestGap(page);
            }
            expect(slowest, 'the taps really were a fast series').toBeLessThanOrEqual(MAX_SERIES_GAP_MS);
            expect
              .soft(
                await kept(page),
                `${String(count)} taps ${String(gap)} ms apart discard nothing. Events: ${await takeLog(page)}`,
              )
              .toEqual(expected);
          }
      });

  for (const discard of [RESET, REPEAT])
    for (const size of [PHONE_200, SMALL_LANDSCAPE_200])
      test(`AC-13 AC-4 AC-8: «${discard.confirm}» works after a pause on its whole area, and at once from the keyboard (${at(size, 200)})`, async ({
        page,
      }) => {
        await prepare(page, size, 200);
        const shared = await measureConfirm(page, discard);
        const opener = discard.path[0] ?? '';
        const discarded =
          discard === REPEAT ? { level: 1, history: 0, done: 0 } : { level: 1, history: 1, done: 0 };
        const check = async (message: string): Promise<void> => {
          await settle(page);
          const { dialog } = await outcome(page);
          expect
            .soft({ ...(await kept(page)), dialog }, `${message}. Events: ${await takeLog(page)}`)
            .toEqual({ ...discarded, dialog: null });
        };
        const spots: Record<string, (box: Rect) => Point> = {
          'the part over the opener': () => centre(shared),
          'the top left corner': (box) => ({ x: box.x + 12, y: box.y + 8 }),
          'the bottom right corner': (box) => ({ x: box.x + box.width - 12, y: box.y + box.height - 8 }),
        };

        for (const [where, spot] of Object.entries(spots)) {
          await arriveWithProgress(page, discard);
          await takeLog(page);
          const begun = Date.now();
          await tap(page, centre(shared));
          await settle(page);
          const box = await boxOf(page, discard.confirm);
          await waitUntil(page, begun + PAUSE_MS);
          await tap(page, spot(box));
          await check(`AC-13: two slow taps, the second on ${where}`);
        }

        await arriveWithProgress(page, discard);
        await takeLog(page);
        await tapSpot(page, centre(shared), 3, 100);
        await page.waitForTimeout(PAUSE_MS);
        await tap(page, centre(shared));
        await check('AC-13: a tap after a fast series and a pause');

        await arriveWithProgress(page, discard);
        await takeLog(page);
        await tap(page, centre(shared));
        await page.getByRole('button', { name: discard.confirm, exact: true }).focus();
        await page.keyboard.press('Enter');
        await check(`AC-13: Enter right after a tap on «${opener}»`);
      });
});

// ---------------------------------------------------------------------------------------------------------------------
// Event sequences a test cannot produce with real input in every engine. Dispatched events: they check the rule, not a browser.

type SequenceStep =
  | { readonly press: string }
  | { readonly click: string; readonly detail: number }
  /** A re-render that no pointer caused. */
  | { readonly activate: string };

async function play(page: Page, steps: readonly SequenceStep[]): Promise<void> {
  for (const step of steps) {
    if ('activate' in step) {
      await activate(page, step.activate);
      continue;
    }
    const name = 'press' in step ? step.press : step.click;
    await boxOf(page, name);
    await page.evaluate(
      ({ n, detail }) => {
        const el = [...document.querySelectorAll('button')].find((b) => b.textContent === n);
        if (el === undefined) throw new Error(`no button ${n}`);
        const r = el.getBoundingClientRect();
        const init = {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerType: 'touch',
          pointerId: 5,
          isPrimary: true,
          clientX: r.x + r.width / 2,
          clientY: r.y + r.height / 2,
        };
        if (detail === null) {
          el.dispatchEvent(new PointerEvent('pointerdown', init));
          el.dispatchEvent(new PointerEvent('pointerup', init));
        } else el.dispatchEvent(new PointerEvent('click', { ...init, detail }));
      },
      { n: name, detail: 'click' in step ? step.detail : null },
    );
  }
}

test.describe('T-918: which clicks count', () => {
  test('AC-13 AC-4: a click without any press on the button acts when no earlier press explains it', async ({
    page,
  }) => {
    await prepare(page, { width: 390, height: 664 }, 100);
    await arrive(page, 'ready');
    await play(page, [{ click: UI.start, detail: 1 }]);
    expect.soft((await outcome(page)).lifecycle, `AC-13: «${UI.start}» acts`).toBe('active');

    await arrive(page, 'reminder');
    await play(page, [{ click: UI.reminderClose, detail: 1 }]);
    expect.soft((await outcome(page)).reminder, `AC-13: «${UI.reminderClose}» acts`).toBe(false);

    // The press before it has had its own click, so it explains nothing.
    await arrive(page, 'active');
    await play(page, [{ press: UI.step }, { click: UI.step, detail: 1 }, { click: UI.step, detail: 1 }]);
    expect.soft((await outcome(page)).done, `AC-13: «${UI.step}» acts both times`).toBe(2);
  });

  test('AC-8: a click left over from a press on the old button does not activate the new one', async ({
    page,
  }) => {
    await prepare(page, { width: 390, height: 664 }, 100);
    await arrive(page, 'reminder');
    await play(page, [
      { press: UI.reminderClose },
      { activate: UI.reminderClose },
      { click: UI.step, detail: 1 },
    ]);
    expect.soft((await outcome(page)).done, `AC-8: «${UI.step}» ignores the leftover click`).toBe(0);
    await play(page, [{ press: UI.step }, { click: UI.step, detail: 1 }]);
    expect.soft((await outcome(page)).done, 'AC-13: the next real press acts').toBe(1);

    // Three presses before the first click: Chromium sends this order when taps arrive faster than it handles them.
    await arrive(page, 'completed');
    await play(page, [
      { press: UI.nextLevel },
      { press: UI.nextLevel },
      { press: UI.nextLevel },
      { click: UI.nextLevel, detail: 1 },
      { click: UI.start, detail: 2 },
      { click: UI.start, detail: 3 },
    ]);
    const after = await outcome(page);
    expect.soft(after.level, 'AC-6: one level up').toBe(2);
    expect.soft(after.lifecycle, 'AC-8: the leftover clicks start nothing').toBe('ready');
  });

  for (const [size, text] of [
    [{ width: 863, height: 360 }, 100],
    [{ width: 360, height: 560 }, 200],
    [{ width: 667, height: 331 }, 200],
  ] as const)
    test(`AC-6 AC-8: a mouse triple click on «${UI.nextLevel}» raises the level once and activates nothing else (${at(size, text)})`, async ({
      page,
      hasTouch,
    }) => {
      test.skip(hasTouch, 'a mouse burst needs a desktop project');
      await prepare(page, size, text);
      await arrive(page, 'completed');
      const spot = centre(await boxOf(page, UI.nextLevel));
      await takeLog(page);
      await page.mouse.click(spot.x, spot.y, { clickCount: 3 });
      await settle(page);
      expect(await outcome(page), `Events: ${await takeLog(page)}`).toEqual({
        screen: 'game',
        level: 2,
        history: 1,
        lifecycle: 'ready',
        done: 0,
        reminder: false,
        dialog: null,
      });
    });
});

// ---------------------------------------------------------------------------------------------------------------------
// T-921: after a pause, one tap that the browser gives to a button always acts, whatever happened before it.

/** The presses and the clicks in a log of `logEvents` that landed on the named button. */
const landed = (log: string, name: string): { presses: number; clicks: number } => ({
  presses: log.split(`press «${name}»`).length - 1,
  clicks: log.split(`) «${name}»`).length - 1,
});

/**
 * Points 2 to 11 px outside the named button that lie on no button, nearest first. With `within`, only points in that box:
 * the place of a button that has gone.
 */
async function pointsBeside(page: Page, name: string, within: Rect | null): Promise<Point[]> {
  const box = await boxOf(page, name);
  const { x: cx, y: cy } = centre(box);
  const points = [2, 4, 8, 11].flatMap((d) => [
    { x: box.x + box.width + d, y: cy },
    { x: box.x - d, y: cy },
    { x: cx, y: box.y + box.height + d },
    { x: cx, y: box.y - d },
  ]);
  const inside = points.filter(
    ({ x, y }) =>
      within === null ||
      (x >= within.x && x <= within.x + within.width && y >= within.y && y <= within.y + within.height),
  );
  return page.evaluate(
    (list) =>
      list.filter(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return el !== null && el.closest('button') === null;
      }),
    inside,
  );
}

const PHONE_100: readonly [Size, TextSize] = [{ width: 390, height: 664 }, 100];

/**
 * The pairs and sizes with free space beside the second button that belonged to the first one (`inGonePlace`), and the pairs whose
 * second button covers or misses that place at every size tried: there the points are beside the second button only.
 */
const BESIDE: readonly {
  readonly pair: Pair | undefined;
  readonly inGonePlace: boolean;
  readonly sizes: Pair['sizes'];
}[] = [
  {
    pair: PAIRS.find((p) => p.first === UI.nextLevel),
    inGonePlace: true,
    sizes: [PHONE_100, [{ width: 667, height: 331 }, 200]],
  },
  {
    pair: PAIRS.find((p) => p.first === UI.toStation),
    inGonePlace: true,
    sizes: [PHONE_100, [{ width: 640, height: 280 }, 100], [{ width: 360, height: 560 }, 200]],
  },
  {
    pair: PAIRS.find((p) => p.first === UI.back),
    inGonePlace: true,
    sizes: [[{ width: 640, height: 280 }, 200]],
  },
  {
    pair: PAIRS.find((p) => p.first === UI.reminderClose),
    inGonePlace: false,
    sizes: [PHONE_100, [{ width: 667, height: 331 }, 200]],
  },
];

test.describe('T-921: a calm tap beside a button', () => {
  test.use({ hasTouch: true });
  // Only WebKit puts the press beside the button and the click on it; Chromium moves both to the button.
  test.skip(({ browserName, isMobile }) => browserName !== 'webkit' || !isMobile, 'webkit-touch only');

  for (const { pair, inGonePlace, sizes } of BESIDE) {
    if (pair === undefined) throw new Error('unknown pair');
    const { first, second, start, expected } = pair;
    for (const [size, text] of sizes)
      test(`AC-13 AC-4: after «${first}» and a pause, one tap just beside «${second}» acts (${at(size, text)})`, async ({
        page,
      }) => {
        await prepare(page, size, text);
        await arrive(page, start);
        const gone = await boxOf(page, first);
        await activate(page, first);
        const points = await pointsBeside(page, second, inGonePlace ? gone : null);
        expect(points.length, `free points beside «${second}»`).toBeGreaterThan(0);

        let given = 0;
        for (const point of points.slice(0, 4)) {
          await arrive(page, start);
          await tap(page, centre(await boxOf(page, first)));
          await boxOf(page, second);
          await page.waitForTimeout(PAUSE_MS);
          await takeLog(page);
          await tap(page, point);
          await settle(page);
          const log = await takeLog(page);
          const { presses, clicks } = landed(log, second);
          // The browser may give the tap to another control or to none; then it says nothing about this button.
          if (clicks === 0) continue;
          given += 1;
          expect
            .soft({ presses, clicks }, `one near miss. Events: ${log}`)
            .toEqual({ presses: 0, clicks: 1 });
          expect
            .soft(await outcome(page), `AC-13: the tap given to «${second}» acts. Events: ${log}`)
            .toEqual(expected);
        }
        expect(given, `the browser gave a tap beside «${second}» to it`).toBeGreaterThan(0);
      });
  }
});

/** Contacts on the glass, in Chromium: each list is what touches it from then on, held for `ms`. */
async function touches(
  page: Page,
  frames: readonly (readonly [points: readonly (Point & { readonly id: number })[], ms: number])[],
): Promise<void> {
  const cdp = sessions.get(page) ?? (await page.context().newCDPSession(page));
  sessions.set(page, cdp);
  let before = 0;
  for (const [points, ms] of frames) {
    const type = points.length === 0 ? 'touchEnd' : points.length > before ? 'touchStart' : 'touchMove';
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points] });
    before = points.length;
    await page.waitForTimeout(ms);
  }
}

interface Before {
  readonly name: string;
  /** `text` is a point on the dialog's title, where a palm may rest; `confirm` is the centre of the confirm button. */
  readonly run: (page: Page, text: Point, confirm: Point) => Promise<void>;
}
const palmAndFinger = async (page: Page, text: Point, confirm: Point): Promise<void> => {
  const palm = { ...text, id: 1 };
  await touches(page, [
    [[palm], 120],
    [[palm, { ...confirm, id: 2 }], 80],
    [[], PAUSE_MS],
  ]);
};
const BEFORE_CALM_TAP: readonly Before[] = [
  ...[1, 2, 3].map((count) => ({
    name: `${String(count)} × palm and finger together`,
    run: async (page: Page, text: Point, confirm: Point) => {
      for (let i = 0; i < count; i++) await palmAndFinger(page, text, confirm);
    },
  })),
  {
    name: 'a long press on the text',
    run: (page, text) =>
      touches(page, [
        [[{ ...text, id: 1 }], 900],
        [[], PAUSE_MS],
      ]),
  },
  {
    name: 'a press on the button that became a scroll',
    run: (page, _text, confirm) =>
      touches(page, [
        ...[0, 15, 30, 45, 60].map((dy) => [[{ x: confirm.x, y: confirm.y - dy, id: 1 }], 20] as const),
        [[], PAUSE_MS],
      ]),
  },
  {
    name: 'a right mouse button press on the button',
    run: async (page, _text, confirm) => {
      await page.mouse.click(confirm.x, confirm.y, { button: 'right' });
      await page.waitForTimeout(PAUSE_MS);
    },
  },
];

test.describe('T-921: a calm tap on a confirm button', () => {
  test.use({ hasTouch: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'several contacts at once need CDP (Chromium)');

  for (const discard of [RESET, REPEAT])
    for (const { name, run } of BEFORE_CALM_TAP)
      test(`AC-13 AC-4: «${discard.confirm}» confirms with one calm tap after ${name}`, async ({ page }) => {
        await prepare(page, ...PHONE_100);
        await arriveWithProgress(page, discard);
        await tap(page, centre(await boxOf(page, discard.path[0] ?? '')));
        await page.waitForTimeout(PAUSE_MS);
        const confirm = centre(await boxOf(page, discard.confirm));
        const title = await page.locator('dialog[open] h2').boundingBox();
        if (title === null) throw new Error('no dialog title');
        await takeLog(page);

        await run(page, centre(title), confirm);
        const history = await takeLog(page);
        expect(history, 'the browser reported the presses').toContain('press');
        expect(history, 'none of them got a click on the button').not.toContain(`) «${discard.confirm}»`);
        expect((await outcome(page)).dialog, `the dialog waits. Events: ${history}`).not.toBeNull();

        await tap(page, confirm);
        await settle(page);
        const log = await takeLog(page);
        expect(landed(log, discard.confirm), `one real tap. Events: ${log}`).toEqual({
          presses: 1,
          clicks: 1,
        });
        const { dialog } = await outcome(page);
        expect(
          { ...(await kept(page)), dialog },
          `AC-13: the calm tap confirms. Events: ${history}; then ${log}`,
        ).toEqual({ level: 1, history: discard === REPEAT ? 0 : 1, done: 0, dialog: null });
      });
});
