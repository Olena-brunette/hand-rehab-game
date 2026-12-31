// What the player sees first when the text is large (T-919; spec AC-5, AC-6, AC-12, AC-13, AC-17; WCAG 2.2 AA 1.4.4, 2.4.11;
// contracts/game-module.md "Reminder", "Focus restore", "Frame controls by state"). The scrolling middle can be lower than the
// reminder card or the praise, so both states are entered again at each size and measured before anything scrolls:
// the safety text is seen from its beginning together with its button, the praise is seen without searching.
// Everything is still reachable by scrolling: e2e/layout.spec.ts. Text size is the root font size; WebKit and touch are emulation.
import type { Page } from '@playwright/test';

import {
  arriveInFrameState,
  arriveInHintState,
  enterFrameWithNotices,
  enterState,
  expect,
  focusScrollSettled,
  FRAME_NOTICE_SETS,
  measureTargets,
  SAFARI_TOOLBAR_VIEWPORTS,
  setTextSize,
  setViewport,
  SMALL_PHONE_VIEWPORTS,
  state,
  test,
  type TextSize,
  UI,
} from './fixtures';

/** Strings of src/i18n/uk.ts, copied so the test checks what the player reads. */
const REMINDER_TITLE = 'Бережи руку';
const REMINDER_TEXT =
  'Якщо з’явився біль або втома, зупинись і відпочинь. Ця гра лише доповнює програму вправ, узгоджену з твоїм фахівцем.';
const COMPLETED = 'Чудова робота! Завдання виконано.';
const GAME_NAME = 'Перевірочне завдання';

const PHONE_PORTRAIT = { width: 390, height: 844 } as const;
const SAFARI_PORTRAIT = { width: 390, height: 664 } as const;
const SIZES = [PHONE_PORTRAIT, ...SAFARI_TOOLBAR_VIEWPORTS].flatMap((v) =>
  ([100, 150, 200] as const).map((text) => ({ v, text })),
);
/** Smaller phones with Safari's toolbars, only at 200% text: 667×331 and 375×553. */
const SMALL_SIZES = SMALL_PHONE_VIEWPORTS.filter((v) => v.name.endsWith('-toolbars')).map((v) => ({
  v,
  text: 200 as const,
}));
interface Size {
  readonly v: { readonly width: number; readonly height: number };
  readonly text: TextSize;
}
/** No notice, and the longest one. */
const NOTICE_SETS = FRAME_NOTICE_SETS.slice(0, 2);
const withNotices = (set: readonly string[]): string =>
  set.length === 0 ? 'without a notice' : 'with a notice';

/** Share of the focused button that has to be seen when the card does not fit: enough to notice it, its focus ring and its label. */
const BUTTON_PART = 1 / 3;
const TOLERANCE = 1;
/** Least distance between «Зрозуміло» and «Продовжити», in CSS px at any text size: a mis-tap would resume the exercise. */
const MIN_GAP = 8;

const OPENINGS = ['start', 'pause'] as const;
type Opening = (typeof OPENINGS)[number];

const where = ({ v, text }: Size): string => `${String(v.width)}×${String(v.height)} ${String(text)}%`;

async function resizeTo(page: Page, { v, text }: Size): Promise<void> {
  await setViewport(page, v);
  await setTextSize(page, text);
}

/** Activates a control without scrolling to it, so the walk does not change what is measured. */
async function press(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name, exact: true }).dispatchEvent('click');
}

async function pollReminder(page: Page, open: boolean): Promise<void> {
  await expect
    .poll(async () => (await state(page)).reminderOpen, {
      message: `the reminder is ${open ? 'open' : 'closed'}`,
    })
    .toBe(open);
}

/** From the active task: opens the reminder by «Почати» on a fresh task, or by «Пауза». */
async function openReminder(page: Page, opening: Opening): Promise<void> {
  if (opening === 'pause') {
    await arriveInFrameState(page, 'pause-reminder');
    return;
  }
  await arriveInHintState(page, 'game-ready');
  await press(page, UI.start);
  await pollReminder(page, true);
  await focusScrollSettled(page);
}

/** Back to the active task from the open reminder. */
async function backToActive(page: Page, opening: Opening): Promise<void> {
  await press(page, UI.reminderClose);
  await pollReminder(page, false);
  if (opening === 'pause') await press(page, UI.resume);
  await expect.poll(async () => (await state(page)).task?.lifecycle).toBe('active');
}

interface TextView {
  height: number;
  /** Per text line, top to bottom: wholly in view and uncovered at the current scroll position. */
  lines: boolean[];
}

/** The paragraph or heading of the frame whose whole text is `text`, as the player sees it now; null = not shown. */
async function textView(page: Page, text: string): Promise<TextView | null> {
  return page.evaluate((wanted) => {
    const el = Array.from(document.querySelectorAll('main p, main h1, main h2')).find(
      (e) => e.textContent.trim() === wanted,
    );
    const node = el?.firstChild;
    if (el === undefined || !(node instanceof Text)) return null;
    // The box of a line is a little higher than its letters, and may reach under the next line: 12% at the top and bottom is blank.
    const seen = (): boolean[] => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return Array.from(range.getClientRects())
        .filter((r) => r.width > 1)
        .map((r) =>
          [r.left + 2, (r.left + r.right) / 2, r.right - 2].every((x) =>
            [r.top + r.height * 0.12, r.bottom - r.height * 0.12].every((y) => {
              const hit = document.elementFromPoint(x, y);
              return hit !== null && el.contains(hit);
            }),
          ),
        );
    };
    return {
      height: el.getBoundingClientRect().height,
      lines: seen(),
    };
  }, text);
}

interface MiddleView {
  /** Height of the region that scrolls the content, without a title row stuck to its top. */
  height: number;
  scrollTop: number;
  scrollBehavior: string;
}

/** The region that scrolls the frame's title and content. With `scrollTo` the player scrolls it first (no wheel on touch WebKit). */
async function middleView(page: Page, scrollTo?: number): Promise<MiddleView> {
  return page.evaluate((to) => {
    let el: Element | null = document.querySelector('main h1');
    while (el !== null && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    if (el === null) throw new Error('[rehab] e2e: the frame has no scrolling middle');
    if (to !== undefined) el.scrollTop = to;
    const row = document.querySelector('main h1')?.parentElement ?? null;
    const stuck =
      row !== null && getComputedStyle(row).position === 'sticky' ? row.getBoundingClientRect().height : 0;
    return {
      height: el.clientHeight - stuck,
      scrollTop: el.scrollTop,
      scrollBehavior: getComputedStyle(el).scrollBehavior,
    };
  }, scrollTo);
}

/** Share (0 to 1) of the reminder's button that is in view and uncovered, and the height the whole card needs. */
async function cardView(page: Page): Promise<{ button: number; needs: number }> {
  return page.evaluate(() => {
    const card = document.querySelector('main [role=region]');
    const button = card?.querySelector('button');
    if (card === null || button === null || button === undefined)
      throw new Error('[rehab] e2e: the reminder card or its button is missing');
    const r = button.getBoundingClientRect();
    const rows = 48;
    let seen = 0;
    for (let i = 0; i < rows; i++) {
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + ((i + 0.5) * r.height) / rows);
      if (hit !== null && button.contains(hit)) seen++;
    }
    const parts = Array.from(card.querySelectorAll('h2, p, button'), (e) => e.getBoundingClientRect().height);
    return {
      button: seen / rows,
      // The larger one, in case the text scrolls inside the card.
      needs: Math.max(
        card.getBoundingClientRect().height,
        parts.reduce((a, b) => a + b, 0),
      ),
    };
  });
}

const count = (lines: readonly boolean[]): string =>
  `${String(lines.filter(Boolean).length)} of ${String(lines.length)} lines in view`;

/** Call right after the reminder opened: what is wrong with the first sight of it. */
async function reminderProblems(page: Page, at: string): Promise<string[]> {
  const problems: string[] = [];
  const title = await textView(page, REMINDER_TITLE);
  const text = await textView(page, REMINDER_TEXT);
  if (title === null || text === null) return [`${at}: the reminder title or text is not shown`];
  const card = await cardView(page);
  const middle = await middleView(page);
  const fits = card.needs <= middle.height;
  const size = `card ${card.needs.toFixed(0)} px, middle ${middle.height.toFixed(0)} px`;
  if (!title.lines.every(Boolean)) problems.push(`${at}: title: ${count(title.lines)} (${size})`);
  if (fits ? !text.lines.every(Boolean) : text.lines[0] !== true)
    problems.push(`${at}: text: ${count(text.lines)}, ${fits ? 'all fit' : 'the first is not'} (${size})`);
  // WCAG 2.4.11: the focused button is never hidden entirely, even where the text comes first.
  if (card.button < (fits ? 0.95 : BUTTON_PART))
    problems.push(
      `${at}: focused «${UI.reminderClose}»: ${(card.button * 100).toFixed(0)}% in view (${size})`,
    );
  return problems;
}

async function focusedName(page: Page): Promise<string | null> {
  return (await state(page)).focus.name;
}

test.describe('T-919: the reminder opens at the beginning of its text', () => {
  for (const opening of OPENINGS)
    for (const set of NOTICE_SETS)
      test(`AC-5 AC-12 AC-13 AC-17: on ${opening} ${withNotices(set)}: title, start of the text and the focused button are seen; the button is reached by scrolling and by Tab`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await setViewport(page, PHONE_PORTRAIT);
        await enterFrameWithNotices(page, set);
        const problems: string[] = [];
        for (const size of SIZES) {
          const at = where(size);
          await resizeTo(page, size);
          await openReminder(page, opening);
          if ((await focusedName(page)) !== UI.reminderClose)
            problems.push(`${at}: focus is on «${String(await focusedName(page))}»`);
          problems.push(...(await reminderProblems(page, at)));

          await middleView(page, 100_000);
          const scrolled = await cardView(page);
          if (scrolled.button < 0.95)
            problems.push(
              `${at}: scrolled to the end, ${(scrolled.button * 100).toFixed(0)}% of the button in view`,
            );
          await middleView(page, 0);
          await page.keyboard.press('Shift+Tab');
          if ((await focusedName(page)) === UI.reminderClose)
            problems.push(`${at}: Shift+Tab stays on the button`);
          await page.keyboard.press('Tab');
          if ((await focusedName(page)) !== UI.reminderClose)
            problems.push(`${at}: Tab does not come back to the button`);
          // WebKit scrolls to the focused control a moment later.
          await expect
            .poll(async () => (await cardView(page)).button, {
              message: `${at}: the button reached by Tab is seen`,
            })
            .toBeGreaterThanOrEqual(BUTTON_PART);
          await backToActive(page, opening);
        }
        expect(problems, `the reminder on ${opening} ${withNotices(set)}`).toEqual([]);
      });

  for (const opening of OPENINGS)
    test(`AC-5 AC-17: on ${opening} «${UI.reminderClose}» is described by the reminder text`, async ({
      page,
    }) => {
      await enterState(page, opening === 'start' ? 'game-active-reminder' : 'pause-reminder');
      const close = page.getByRole('button', { name: UI.reminderClose, exact: true });
      await expect(close, 'AC-17: focus is on the button').toBeFocused();
      await expect(close, 'AC-5: a screen reader reads the text with the button').toHaveAccessibleDescription(
        REMINDER_TEXT,
      );
    });
});

/** Distance in px between the seen part of the reminder's button and the button `name` of the frame; 0 = they touch or overlap. */
async function gapToReminderButton(page: Page, name: string): Promise<number> {
  return page.evaluate((other) => {
    const close = document.querySelector('main [role=region] button');
    const target = Array.from(document.querySelectorAll('main button')).find(
      (b) => b.textContent.trim() === other,
    );
    let middle: Element | null = document.querySelector('main h1');
    while (middle !== null && !/(auto|scroll)/.test(getComputedStyle(middle).overflowY))
      middle = middle.parentElement;
    if (close === null || target === undefined || middle === null)
      throw new Error('[rehab] e2e: a button of the pause screen or its middle is missing');
    const a = close.getBoundingClientRect();
    const m = middle.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const dx = Math.max(b.left - a.right, a.left - b.right);
    const dy = Math.max(b.top - Math.min(a.bottom, m.bottom), Math.max(a.top, m.top) - b.bottom);
    return Math.max(0, dx, dy);
  }, name);
}

test.describe('T-919: the button of the reminder has room around it and stays whole', () => {
  for (const set of NOTICE_SETS)
    test(`AC-5 AC-13 AC-16: ${withNotices(set)}: «${UI.reminderClose}» and «${UI.resume}» are at least ${String(MIN_GAP)} px apart`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterFrameWithNotices(page, set);
      const problems: string[] = [];
      for (const size of SIZES) {
        await resizeTo(page, size);
        await openReminder(page, 'pause');
        for (const scrolled of [false, true]) {
          if (scrolled) await middleView(page, 100_000);
          const gap = await gapToReminderButton(page, UI.resume);
          // Half a pixel for boxes on fractions of a pixel.
          if (gap < MIN_GAP - 0.5)
            problems.push(`${where(size)}${scrolled ? ', scrolled to the end' : ''}: ${gap.toFixed(1)} px`);
        }
        await backToActive(page, 'pause');
      }
      expect(problems, `the distance to «${UI.resume}» ${withNotices(set)}`).toEqual([]);
    });

  for (const set of NOTICE_SETS)
    test(`AC-5 AC-12 AC-13 AC-17: smaller phones ${withNotices(set)}: the title or the first text line is seen together with the whole button`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterFrameWithNotices(page, set);
      const problems: string[] = [];
      for (const size of SMALL_SIZES)
        for (const opening of OPENINGS) {
          const at = `${where(size)}, on ${opening}`;
          await resizeTo(page, size);
          await openReminder(page, opening);
          if ((await focusedName(page)) !== UI.reminderClose)
            problems.push(`${at}: focus is on «${String(await focusedName(page))}»`);
          const title = await textView(page, REMINDER_TITLE);
          const text = await textView(page, REMINDER_TEXT);
          const { button } = await cardView(page);
          const middle = `middle ${(await middleView(page)).height.toFixed(0)} px`;
          if (title?.lines.every(Boolean) !== true && text?.lines[0] !== true)
            problems.push(`${at}: neither the title nor the first text line is in view (${middle})`);
          if (button < 0.95)
            problems.push(`${at}: ${(button * 100).toFixed(0)}% of the button in view (${middle})`);
          await backToActive(page, opening);
        }
      expect(problems, `the reminder on smaller phones ${withNotices(set)}`).toEqual([]);
    });
});

test.describe('T-919: the praise is seen when the task is completed', () => {
  for (const set of NOTICE_SETS)
    test(`AC-6 AC-12 AC-13 AC-17: ${withNotices(set)}: praise in view, focus on the heading, «${UI.nextLevel}» reachable`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterFrameWithNotices(page, set);
      const problems: string[] = [];
      for (const size of SIZES) {
        const at = where(size);
        await resizeTo(page, size);
        await arriveInFrameState(page, 'game-completed');
        await expect
          .poll(() => focusedName(page), { message: `AC-17: ${at}: focus moves to the heading` })
          .toBe(GAME_NAME);
        const praise = await textView(page, COMPLETED);
        const middle = await middleView(page);
        if (praise === null) problems.push(`${at}: the praise is not shown`);
        else {
          const fits = praise.height <= middle.height + TOLERANCE;
          if (fits ? !praise.lines.every(Boolean) : praise.lines[0] !== true)
            problems.push(
              `${at}: praise: ${count(praise.lines)} (praise ${praise.height.toFixed(0)} px, middle ${middle.height.toFixed(0)} px)`,
            );
        }
        const next = (await measureTargets(page)).find((i) => i.label === `button «${UI.nextLevel}»`);
        if (next?.reachable !== true) problems.push(`${at}: «${UI.nextLevel}» cannot be reached`);
      }
      expect(problems, `the praise ${withNotices(set)}`).toEqual([]);
    });
});

/**
 * The next save hangs until `failHeldSave`, then aborts: the write-failed notice arrives when the test says so, while the reminder is
 * open. An IndexedDB transaction stays open as long as it has requests, so it is kept busy with counts.
 */
async function holdNextSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    const hold = { release: false };
    Object.assign(window, { __heldSave: hold });
    const proto = IDBObjectStore.prototype;
    const put = Reflect.get(proto, 'put') as (...args: unknown[]) => IDBRequest<IDBValidKey>;
    proto.put = function (this: IDBObjectStore, ...args: unknown[]) {
      const request = put.apply(this, args);
      proto.put = put;
      const wait = (): void => {
        if (hold.release) this.transaction.abort();
        else this.count().onsuccess = wait;
      };
      wait();
      return request;
    };
  });
}

async function failHeldSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __heldSave: { release: boolean } }).__heldSave.release = true;
  });
  await expect
    .poll(async () => (await state(page)).notices.visible, { message: 'the write-failed notice arrives' })
    .toEqual(['write-failed']);
}

test.describe('T-919: nothing moves the page under a reading player', () => {
  /** Pause at 390×664 with 200% text; the save made by the pause is still running. */
  async function pauseWithHeldSave(page: Page): Promise<void> {
    await setViewport(page, PHONE_PORTRAIT);
    await enterState(page, 'game-active');
    await resizeTo(page, { v: SAFARI_PORTRAIT, text: 200 });
    await page.evaluate(() => window.__rehabTest?.whenIdle());
    await holdNextSave(page);
    await press(page, UI.pause);
    await pollReminder(page, true);
  }

  test('AC-5 AC-10 AC-13: a notice that arrives over the open reminder leaves the start of its text in view', async ({
    page,
  }) => {
    await pauseWithHeldSave(page);
    await failHeldSave(page);
    expect(await focusedName(page), 'AC-17: focus stays on the button').toBe(UI.reminderClose);
    expect(await reminderProblems(page, '390×664 200%, after the notice'), 'AC-5').toEqual([]);
  });

  test('AC-5 AC-10 AC-13: a notice that arrives after the player scrolled the reminder does not scroll it', async ({
    page,
  }) => {
    await pauseWithHeldSave(page);
    const end = await middleView(page, 100_000);
    // Mid-text: far from both the start and the button.
    const read = await middleView(page, end.scrollTop - 300);
    expect(read.scrollTop, 'the reminder is long enough to scroll').toBeGreaterThan(200);
    await failHeldSave(page);
    expect(await focusedName(page), 'AC-17: focus stays on the button').toBe(UI.reminderClose);
    const after = await middleView(page);
    expect(
      Math.abs(after.scrollTop - read.scrollTop),
      `the player read at ${read.scrollTop.toFixed(0)} px, the notice moved the text to ${after.scrollTop.toFixed(0)} px`,
    ).toBeLessThanOrEqual(TOLERANCE);
  });

  test('AC-13: with reduced motion nothing scrolls smoothly to the reminder or the praise', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // CSS cannot switch off a smooth scroll that a script asks for, so the calls are recorded.
    await page.addInitScript(() => {
      const smooth: string[] = [];
      Object.assign(window, { __smoothScrolls: smooth });
      const proto = Element.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const name of ['scrollIntoView', 'scrollTo', 'scrollBy', 'scroll']) {
        const original = proto[name];
        if (original === undefined) continue;
        proto[name] = function (this: Element, ...args: unknown[]) {
          if (args.some((a) => (a as { behavior?: string } | undefined)?.behavior === 'smooth'))
            smooth.push(name);
          return original.apply(this, args);
        };
      }
    });
    await setViewport(page, PHONE_PORTRAIT);
    await enterFrameWithNotices(page, []);
    expect((await state(page)).reducedMotion.effective, 'reduced motion is on').toBe(true);
    await resizeTo(page, { v: SAFARI_PORTRAIT, text: 200 });
    for (const go of [
      () => arriveInFrameState(page, 'pause-reminder'),
      () => arriveInFrameState(page, 'game-completed'),
      () => arriveInHintState(page, 'game-ready'),
    ]) {
      await go();
      expect((await middleView(page)).scrollBehavior, 'AC-13: no smooth scrolling by CSS').toBe('auto');
    }
    const calls = await page.evaluate(
      () => (window as unknown as { __smoothScrolls: string[] }).__smoothScrolls,
    );
    expect(calls, 'AC-13: no smooth scrolling by script').toEqual([]);
  });
});
