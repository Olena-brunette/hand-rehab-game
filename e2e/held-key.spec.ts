// Held keys e2e (T-922; spec AC-3, AC-5, AC-13, AC-16, AC-17; contracts/game-module.md "Which presses count"; WCAG 2.2 SC 2.3.1).
// One key press activates one control once, however long it is held. A slow release is likely for a player with a weak or stiff hand:
// key repeat must not run on through the controls that take focus next, nor make a dialog flash.
// The repeats are trusted: Playwright sends `keyboard.down` for a key that is already down as an auto-repeat (`event.repeat`). The state
// is read after every one of them, so a dialog that opens and closes, or a room that opens and goes back, shows up in the trace even if
// the end state looks right. The tests wait for a number of repeats, not for a moment in time.
import type { Locator, Page } from '@playwright/test';

import { enterState, expect, ROOM_NAMES, state, test, UI } from './fixtures';

/** The usual delay before the first repeat and the usual gap between repeats; together about 1.5 s of holding. */
const REPEAT_DELAY_MS = 500;
const REPEAT_GAP_MS = 33;
const REPEATS = 30;

const REPAIR = 'Почати ремонт';

type Key = 'Enter' | 'Space' | 'Tab';

function button(page: Page, name: string): Locator {
  return page.locator('main').getByRole('button', { name, exact: true });
}

function roomCard(page: Page): Locator {
  return page.locator('main').locator('button, a[href]').filter({ hasText: ROOM_NAMES.pult });
}

/** What the player sees, in one line; `run` tells a restarted task from the one before it. */
interface Seen {
  screen: string;
  run: string | null;
  task: string | null;
  reminder: boolean;
  dialog: string | null;
  history: number;
}

async function seen(page: Page): Promise<Seen> {
  const s = await state(page);
  return {
    screen: s.screen.gameId === null ? s.screen.name : `${s.screen.name}:${s.screen.gameId}`,
    run: s.task?.taskId ?? null,
    task:
      s.task && `${s.task.lifecycle}, level ${String(s.task.level)}, steps ${String(s.task.progress.done)}`,
    reminder: s.reminderOpen,
    dialog: s.dialog?.kind ?? null,
    history: s.games.plata.historyCount,
  };
}

/** The states one after another, without those equal to the one before. */
class Trace {
  readonly changes: Seen[] = [];
  async read(page: Page): Promise<void> {
    const now = await seen(page);
    if (JSON.stringify(now) !== JSON.stringify(this.changes.at(-1))) this.changes.push(now);
  }
}

/** Counts the trusted auto-repeats that reach the page: a hold that sent none would prove nothing. */
async function countRepeats(page: Page): Promise<() => Promise<number>> {
  const counter = await page.evaluateHandle(() => {
    const c = { repeats: 0 };
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.isTrusted && e.repeat) c.repeats += 1;
      },
      true,
    );
    return c;
  });
  return () => counter.evaluate((c) => c.repeats);
}

/** Presses `key` on the focused control and holds it for `REPEATS` repeats; the key is still down on return. */
async function holdDown(page: Page, key: Key, afterEach: () => Promise<void>): Promise<void> {
  const repeats = await countRepeats(page);
  await page.keyboard.down(key);
  await afterEach();
  await page.waitForTimeout(REPEAT_DELAY_MS);
  for (let i = 0; i < REPEATS; i += 1) {
    await page.keyboard.down(key);
    await afterEach();
    await page.waitForTimeout(REPEAT_GAP_MS);
  }
  expect(await repeats(), `the browser got ${String(REPEATS)} trusted repeats of ${key}`).toBe(REPEATS);
}

interface Control {
  readonly label: string;
  readonly ac: string;
  /** Brings the page to the control. */
  readonly arrive: (page: Page) => Promise<void>;
  readonly target: (page: Page) => Locator;
  /** What exactly one activation changes. */
  readonly once: Partial<Omit<Seen, 'run'>>;
  /** The activation starts another task. */
  readonly newRun?: true;
}

const inState = (id: string) => (page: Page) => enterState(page, id);

const CONTROLS: readonly Control[] = [
  {
    label: UI.start,
    ac: 'AC-5, AC-13',
    arrive: inState('game-ready'),
    target: (page) => button(page, UI.start),
    once: { task: 'active, level 1, steps 0', reminder: true },
  },
  {
    label: UI.pause,
    ac: 'AC-5, AC-16',
    arrive: inState('game-active'),
    target: (page) => button(page, UI.pause),
    once: { task: 'paused, level 1, steps 0', reminder: true },
  },
  {
    label: UI.reset,
    ac: 'AC-13, AC-17',
    arrive: inState('game-active'),
    target: (page) => button(page, UI.reset),
    once: { dialog: 'reset-confirm' },
  },
  {
    label: UI.repeat,
    ac: 'AC-13, AC-17',
    arrive: async (page) => {
      await enterState(page, 'game-active');
      // «Повторити» asks for confirmation only once there is progress.
      await button(page, UI.step).click();
      await expect.poll(async () => (await seen(page)).task).toBe('active, level 1, steps 1');
    },
    target: (page) => button(page, UI.repeat),
    once: { dialog: 'repeat-confirm' },
  },
  {
    label: UI.nextLevel,
    ac: 'AC-13',
    arrive: inState('game-completed'),
    target: (page) => button(page, UI.nextLevel),
    once: { task: 'ready, level 2, steps 0' },
    newRun: true,
  },
  {
    label: `room card «${ROOM_NAMES.pult}»`,
    ac: 'AC-3, AC-13',
    arrive: inState('station'),
    target: roomCard,
    once: { screen: 'room:pult' },
  },
  {
    label: REPAIR,
    ac: 'AC-3, AC-13',
    arrive: inState('station'),
    target: (page) => button(page, REPAIR),
    once: { screen: 'room:plata' },
  },
];

function control(label: string): Control {
  const found = CONTROLS.find((c) => c.label === label);
  if (found === undefined) throw new Error(`[rehab] e2e: no control ${label}`);
  return found;
}

async function arriveFocused(page: Page, c: Control): Promise<Trace> {
  await c.arrive(page);
  await c.target(page).focus();
  await expect(c.target(page)).toBeFocused();
  const trace = new Trace();
  await trace.read(page);
  return trace;
}

/** The trace holds the state before the press and the state one activation leads to, and nothing else. */
function expectOnce({ changes }: Trace, c: Control, press: string): void {
  const [before, after] = changes;
  if (before === undefined) throw new Error('[rehab] e2e: empty trace');
  const run = c.newRun === true && after !== undefined ? after.run : before.run;
  if (c.newRun === true) expect(run, `${press} starts another task`).not.toBe(before.run);
  expect(changes.slice(1), `${press} activates one control exactly once`).toEqual([
    { ...before, ...c.once, run },
  ]);
}

test.describe('T-922: a held key', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard scenario: covered by the desktop projects');

  for (const c of CONTROLS) {
    test(`${c.ac}: Enter held on ${c.label} for about 1.5 s activates it exactly once`, async ({ page }) => {
      const trace = await arriveFocused(page, c);
      const read = () => trace.read(page);
      await holdDown(page, 'Enter', read);
      await page.keyboard.up('Enter');
      await read();
      expectOnce(trace, c, `Enter held on ${c.label}`);
    });

    test(`AC-13: one normal Enter on ${c.label} activates it once`, async ({ page }) => {
      const trace = await arriveFocused(page, c);
      await page.keyboard.press('Enter');
      await trace.read(page);
      expectOnce(trace, c, `Enter on ${c.label}`);
    });

    test(`AC-13: Space held on ${c.label} activates it once, on release`, async ({ page }) => {
      const trace = await arriveFocused(page, c);
      const read = () => trace.read(page);
      await holdDown(page, 'Space', read);
      expect(trace.changes, 'nothing happens while Space is held').toHaveLength(1);
      await page.keyboard.up('Space');
      await read();
      expectOnce(trace, c, `Space held on ${c.label}`);
    });
  }

  /** After the hold, each further Enter goes to the control that has focus by then (AC-17). */
  const NEXT_PRESSES: ReadonlyArray<{
    on: string;
    then: readonly { what: string; change: Partial<Seen> }[];
  }> = [
    {
      on: UI.pause,
      then: [
        { what: `«${UI.reminderClose}» closes the reminder`, change: { reminder: false } },
        { what: `«${UI.resume}» resumes the task`, change: { task: 'active, level 1, steps 0' } },
      ],
    },
    {
      on: UI.reset,
      then: [
        { what: 'the safe choice closes the dialog', change: { dialog: null } },
        { what: `«${UI.reset}» opens it again`, change: { dialog: 'reset-confirm' } },
      ],
    },
    {
      on: `room card «${ROOM_NAMES.pult}»`,
      then: [{ what: `«${UI.back}» returns to the station`, change: { screen: 'station' } }],
    },
  ];

  for (const { on, then } of NEXT_PRESSES)
    test(`AC-13: after Enter held on ${on} is released, the next Enter works at once`, async ({ page }) => {
      const c = control(on);
      const trace = await arriveFocused(page, c);
      await holdDown(page, 'Enter', () => trace.read(page));
      await page.keyboard.up('Enter');
      await trace.read(page);
      expectOnce(trace, c, `Enter held on ${on}`);
      for (const { what, change } of then) {
        const before = await seen(page);
        await page.keyboard.press('Enter');
        expect(await seen(page), `the next Enter: ${what}`).toEqual({ ...before, ...change });
      }
    });

  test('AC-13: a held Tab keeps moving focus', async ({ page }) => {
    await enterState(page, 'station');
    await button(page, REPAIR).focus();
    const repeats = await countRepeats(page);
    const names = [(await state(page)).focus.name];
    // The station has more controls after «Почати ремонт» than this, so focus stays on the page.
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.down('Tab');
      names.push((await state(page)).focus.name);
    }
    await page.keyboard.up('Tab');
    expect(await repeats(), 'the browser got trusted repeats of Tab').toBe(4);
    expect(names[0]).toBe(REPAIR);
    expect(new Set(names).size, `every repeat moves focus on: ${names.join(' → ')}`).toBe(names.length);
  });
});
