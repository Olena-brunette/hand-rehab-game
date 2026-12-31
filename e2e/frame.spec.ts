// Common game frame e2e (T-050; spec AC-4, AC-6; contracts/game-module.md "Frame controls by state", "Frame layout",
// "Pinned frame metrics"; plan v3 "AC traceability" rows AC-4, AC-6).
// Runs in test mode (`/?input=sim` on the dev server) with the test-only check module (`__rehabTest.openCheckTask()`),
// from a fresh sim start. Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the
// player sees. Metrics are measured at 100% text (16 px root) with a ±1 px tolerance.
import type { Page } from '@playwright/test';

import {
  expect,
  type LifecycleState,
  openSim,
  pauseBeforeConfirm,
  resetSim,
  state,
  type RehabTestState,
  test,
  UI,
  whenIdle,
} from './fixtures';

const BACK = 'Назад';
const TO_STATION = 'До станції';
const START = 'Почати';
const PAUSE = 'Пауза';
const REPEAT = 'Повторити';
const NEXT_LEVEL = 'Наступний рівень';
const RESET = 'Почати з першого рівня';
const RESUME = 'Продовжити';
const PAUSE_HEADING = 'Пауза';
const PAUSE_REST = 'Відпочинь скільки потрібно.';
const REMINDER_TITLE = 'Бережи руку';
const REMINDER_CLOSE = 'Зрозуміло';
const MODE_NAME = 'Перевірочне завдання';
const TASK_TEXT = 'Тестове завдання: зроби 3 кроки';
const STEP = 'Зробити крок';
const COMPLETED = 'Чудова робота! Завдання виконано.';
const MARKER = 'ТЕСТОВИЙ РЕЖИМ';
const levelText = (level: number): string => `Рівень ${String(level)}`;
const progressText = (done: number, total = 3): string => `Готово: ${String(done)} з ${String(total)}`;

const STACKED = { width: 390, height: 844 } as const;
const TWO_COLUMNS = { width: 844, height: 390 } as const;
const TOLERANCE = 1;

type FrameState = 'ready' | 'active' | 'completed';
const FRAME_STATES: readonly FrameState[] = ['ready', 'active', 'completed'];

/** The state's primary controls in contract order (footer row 1 / control column), contracts/game-module.md. */
const PRIMARY: Record<FrameState, readonly string[]> = {
  ready: [START],
  active: [REPEAT],
  completed: [NEXT_LEVEL, REPEAT],
};

// ---------------------------------------------------------------------------------------------------------------------
// Reaching a frame state through the player's path.

async function waitLifecycle(page: Page, lifecycle: LifecycleState, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

async function openReady(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
  await page.evaluate(() => {
    window.__rehabTest?.openCheckTask('plata');
  });
  await expect
    .poll(async () => (await state(page)).screen, { message: 'AC-4: the check task opens in the frame' })
    .toEqual({ name: 'game', gameId: 'plata' });
  await waitLifecycle(page, 'ready', 'AC-4: a freshly opened task is ready');
  await expect(page.locator('h1'), 'AC-4: the frame shows the mode name as its heading').toHaveText(
    MODE_NAME,
  );
}

async function toActive(page: Page): Promise<void> {
  await button(page, START).click();
  await waitLifecycle(page, 'active', `AC-4: «${START}» starts the task`);
  // START opens the pain/fatigue reminder (AC-5); close it with its single button to reach the playable field.
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

async function toCompleted(page: Page): Promise<void> {
  for (let i = 1; i <= 3; i++) {
    await button(page, STEP).click();
    if (i < 3)
      await expect(
        frameText(page, progressText(i)),
        `AC-4: progress text after ${String(i)} step(s)`,
      ).toBeVisible();
  }
  await waitLifecycle(page, 'completed', 'AC-6: three steps complete the check task');
}

async function openIn(page: Page, frameState: FrameState): Promise<void> {
  await openReady(page);
  if (frameState === 'ready') return;
  await toActive(page);
  if (frameState === 'active') return;
  await toCompleted(page);
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

function frameText(page: Page, text: string) {
  return page.locator('main').getByText(text, { exact: true });
}

/** Accessible names of all visible, enabled buttons on the page. */
async function enabledButtonNames(page: Page): Promise<string[]> {
  return page.locator('button').evaluateAll((els) =>
    els
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          !(el as HTMLButtonElement).disabled &&
          getComputedStyle(el).visibility !== 'hidden'
        );
      })
      .map((el) => (el.getAttribute('aria-label') ?? el.textContent).trim()),
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// In-page measurement of the frame (one snapshot per state and viewport).

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

interface FrameMetrics {
  buttons: Record<string, Box | null>;
  header: (Box & { contains: string[] }) | null;
  footer:
    (Box & { clientHeight: number; contentLeft: number; contentRight: number; contains: string[] }) | null;
  resetGroup: (Box & { outlined: boolean; buttonCount: number; isRowContainer: boolean }) | null;
  progress: Box | null;
  titleRow: (Box & { contentRight: number; lastIsProgress: boolean }) | null;
  taskText: Box | null;
  lastTextBeforeField: Box | null;
  fieldSlot: Box | null;
  marker: Box | null;
  controlColumn:
    | (Box & { scrollHeight: number; clientHeight: number; contentBottom: number; containsHeading: boolean })
    | null;
  fieldColumn: Box | null;
}

const LABELS = [BACK, TO_STATION, START, PAUSE, REPEAT, NEXT_LEVEL, RESET, STEP, RESUME];

async function measure(page: Page): Promise<FrameMetrics> {
  return page.evaluate(
    ({ labels, back, toStation, reset, step, taskText, marker }) => {
      const box = (el: Element | null) => {
        if (el === null) return null;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return null;
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
        };
      };
      const rect = (el: Element) => {
        const r = el.getBoundingClientRect();
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
        };
      };
      const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent).trim();
      const visibleButtons = [...document.querySelectorAll('button')].filter((b) => box(b) !== null);
      const btn = (label: string) => visibleButtons.find((b) => nameOf(b) === label) ?? null;
      /** Deepest visible element whose own text content is exactly `text`. */
      const byText = (test: (s: string) => boolean): Element | null => {
        const all = [...document.querySelectorAll('body *')].filter((el) => test(el.textContent.trim()));
        const deepest = all.filter((el) => ![...el.children].some((c) => test(c.textContent.trim())));
        return deepest.find((el) => box(el) !== null) ?? null;
      };
      const commonAncestor = (a: Element, b: Element): Element | null => {
        let cur: Element | null = a;
        while (cur !== null && !cur.contains(b)) cur = cur.parentElement;
        return cur;
      };
      const px = (v: string) => Number.parseFloat(v) || 0;
      const namesIn = (root: Element) =>
        labels.filter((l) => {
          const b = btn(l);
          return b !== null && root.contains(b);
        });

      const buttons: Record<string, ReturnType<typeof box>> = {};
      for (const l of labels) buttons[l] = box(btn(l));

      const backEl = btn(back);
      const toStationEl = btn(toStation);
      const resetEl = btn(reset);
      const h1 = document.querySelector('h1');

      const headerEl = backEl?.closest('header') ?? null;
      const footerEl = toStationEl?.closest('footer') ?? null;
      const header = headerEl === null ? null : { ...rect(headerEl), contains: namesIn(headerEl) };
      let footer = null;
      if (footerEl !== null) {
        const cs = getComputedStyle(footerEl);
        const b = rect(footerEl);
        footer = {
          ...b,
          clientHeight: footerEl.clientHeight,
          contentLeft: b.left + px(cs.borderLeftWidth) + px(cs.paddingLeft),
          contentRight: b.right - px(cs.borderRightWidth) - px(cs.paddingRight),
          contains: namesIn(footerEl),
        };
      }

      let resetGroup = null;
      const groupEl = resetEl?.parentElement ?? null;
      if (groupEl !== null) {
        const cs = getComputedStyle(groupEl);
        const bordered = cs.borderTopStyle !== 'none' && px(cs.borderTopWidth) > 0;
        const outlined = cs.outlineStyle !== 'none' && px(cs.outlineWidth) > 0;
        resetGroup = {
          ...rect(groupEl),
          outlined: bordered || outlined,
          buttonCount: groupEl.querySelectorAll('button, a[href], [role=button]').length,
          isRowContainer: groupEl === footerEl || (toStationEl !== null && groupEl.contains(toStationEl)),
        };
      }

      const progressEl = byText((s) => /^Готово: \d+ з \d+$/.test(s));
      const progress = box(progressEl);

      // Title row: nearest ancestor of the h1 that also holds the level text.
      let titleRow = null;
      if (h1 !== null) {
        let row: Element | null = h1.parentElement;
        while (row !== null && !/Рівень \d+/.test(row.textContent.replace(h1.textContent, '')))
          row = row.parentElement;
        if (row !== null) {
          const cs = getComputedStyle(row);
          const b = rect(row);
          const last = [...row.children].filter((c) => box(c) !== null).at(-1) ?? null;
          titleRow = {
            ...b,
            contentRight: b.right - px(cs.borderRightWidth) - px(cs.paddingRight),
            lastIsProgress:
              last !== null && progressEl !== null && (last === progressEl || last.contains(progressEl)),
          };
        }
      }

      const taskEl = byText((s) => s === taskText);
      // Field slot: the ancestor of the field control that is a sibling of the task text block; without a field control (T-917)
      // the slot is the last block of the middle, empty or holding the start line.
      let fieldSlotEl: Element | null = null;
      const stepEl = btn(step);
      if (taskEl !== null && stepEl !== null) {
        let cur: Element = stepEl;
        while (cur.parentElement !== null && !cur.parentElement.contains(taskEl)) cur = cur.parentElement;
        fieldSlotEl = cur;
      } else if (taskEl !== null) {
        const last = taskEl.parentElement?.lastElementChild ?? null;
        fieldSlotEl = last === taskEl ? null : last;
      }
      const lastTextEl = fieldSlotEl?.previousElementSibling ?? null;

      const markerEl = byText((s) => s === marker);

      let controlColumn = null;
      let fieldColumn = null;
      if (backEl !== null && toStationEl !== null) {
        const col = commonAncestor(backEl, toStationEl);
        if (col !== null) {
          const cs = getComputedStyle(col);
          const b = rect(col);
          controlColumn = {
            ...b,
            scrollHeight: col.scrollHeight,
            clientHeight: col.clientHeight,
            contentBottom: b.bottom - px(cs.borderBottomWidth) - px(cs.paddingBottom),
            containsHeading: h1 !== null && col.contains(h1),
          };
          if (h1 !== null && !col.contains(h1)) {
            const shared = commonAncestor(col, h1);
            const fc = shared === null ? null : ([...shared.children].find((c) => c.contains(h1)) ?? null);
            fieldColumn = box(fc);
          }
        }
      }

      return {
        buttons,
        header,
        footer,
        resetGroup,
        progress,
        titleRow,
        taskText: box(taskEl),
        lastTextBeforeField: box(lastTextEl),
        fieldSlot: box(fieldSlotEl),
        marker: box(markerEl),
        controlColumn,
        fieldColumn,
      };
    },
    {
      labels: LABELS,
      back: BACK,
      toStation: TO_STATION,
      reset: RESET,
      step: STEP,
      taskText: TASK_TEXT,
      marker: MARKER,
    },
  );
}

/** Scrolls the scroll container of the h1 (the middle / field column) to its end. */
async function scrollMiddleToEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    let el: HTMLElement | null = document.querySelector('h1');
    while (el !== null) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        el.scrollTop = el.scrollHeight;
        return;
      }
      el = el.parentElement;
    }
  });
}

function expectPx(actual: number | undefined, expected: number, message: string): void {
  expect(actual, message).toBeDefined();
  expect(
    Math.abs((actual ?? Number.NaN) - expected),
    `${message}: ${String(actual)} px, expected ${String(expected)} ±1 px`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

function present<T>(value: T | null | undefined, message: string): T {
  expect(value, message).not.toBeNull();
  expect(value, message).toBeDefined();
  return value as T;
}

function inside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left - TOLERANCE &&
    inner.right <= outer.right + TOLERANCE &&
    inner.top >= outer.top - TOLERANCE &&
    inner.bottom <= outer.bottom + TOLERANCE
  );
}

function intersects(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('common game frame (check task)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  for (const frameState of FRAME_STATES) {
    test(`AC-4: in «${frameState}» the frame shows «${BACK}» on top, «${TO_STATION}» at the bottom, mode name, level, task text, field and progress as text`, async ({
      page,
    }) => {
      await openIn(page, frameState);
      const s = await state(page);
      const done = s.task?.progress.done ?? -1;

      await expect(page.locator('h1'), 'AC-4: mode name is the heading').toHaveText(MODE_NAME);
      await expect(frameText(page, levelText(1)), 'AC-4: current level is shown').toBeVisible();
      await expect(frameText(page, TASK_TEXT), 'AC-4: short task text is shown').toBeVisible();
      if (frameState === 'active') {
        await expect(button(page, STEP), 'AC-4: the field area (check field) is shown').toBeVisible();
        await expect(button(page, STEP), 'AC-4: the field control can act').toBeEnabled();
      } else {
        await expect(
          button(page, STEP),
          `AC-4: no field control in «${frameState}», it could not act`,
        ).toHaveCount(0);
      }
      await expect(
        frameText(page, UI.startHint),
        `AC-4: the start line is shown in ready only (now «${frameState}»)`,
      ).toHaveCount(frameState === 'ready' ? 1 : 0);
      await expect(frameText(page, progressText(done)), 'AC-4: task progress is shown as text').toBeVisible();

      const back = button(page, BACK);
      const toStation = button(page, TO_STATION);
      await expect(back, `AC-4: one «${BACK}»`).toHaveCount(1);
      await expect(toStation, `AC-4: one «${TO_STATION}»`).toHaveCount(1);
      await expect(back).toBeVisible();
      await expect(toStation).toBeVisible();
      const backBox = present(await back.boundingBox(), `AC-4: «${BACK}» has a box`);
      const stationBox = present(await toStation.boundingBox(), `AC-4: «${TO_STATION}» has a box`);
      const h1Box = present(await page.locator('h1').boundingBox(), 'AC-4: heading has a box');
      expect(backBox.y, `AC-4: «${BACK}» is above the heading`).toBeLessThan(h1Box.y);
      expect(stationBox.y, `AC-4: «${TO_STATION}» is below the heading`).toBeGreaterThan(h1Box.y);

      if (frameState === 'ready') {
        await expect(button(page, START), `AC-4: «${START}» in ready`).toBeVisible();
        await expect(button(page, RESET), `AC-4: «${RESET}» in ready`).toBeVisible();
      }
      if (frameState === 'active') {
        await expect(button(page, PAUSE), 'AC-4: pause while the task is in progress').toBeVisible();
        await expect(button(page, REPEAT), `AC-4: «${REPEAT}» while the task is in progress`).toBeVisible();
        await expect(button(page, RESET), `AC-4: «${RESET}» while the task is in progress`).toBeVisible();
      }
      if (frameState === 'completed') {
        await expect(button(page, NEXT_LEVEL), `AC-4: «${NEXT_LEVEL}» once completed`).toBeVisible();
        await expect(button(page, REPEAT), `AC-4: «${REPEAT}» once completed`).toBeVisible();
        await expect(frameText(page, COMPLETED), 'AC-6: completion feedback as text').toBeVisible();
        await expect(button(page, PAUSE), 'AC-4: no pause once completed').toHaveCount(0);
      }

      // «Почати з першого рівня» is visually set apart: its own outlined container, not shared with other controls.
      if (frameState !== 'completed' || (await button(page, RESET).count()) > 0) {
        const m = await measure(page);
        const group = present(m.resetGroup, `AC-4: «${RESET}» sits in a container`);
        expect(group.isRowContainer, `AC-4: «${RESET}» has its own container, not the footer row`).toBe(
          false,
        );
        expect(group.buttonCount, `AC-4: the reset container holds only «${RESET}»`).toBe(1);
        expect(group.outlined, 'AC-4: the reset container is outlined (border or outline)').toBe(true);
        for (const other of [PAUSE, REPEAT, START, NEXT_LEVEL]) {
          const b = m.buttons[other];
          if (b) expect(intersects(group, b), `AC-4: reset group does not overlap «${other}»`).toBe(false);
        }
        const st = present(m.buttons[TO_STATION], `AC-4: «${TO_STATION}» box`);
        const gap = Math.max(
          st.left - group.right,
          group.left - st.right,
          st.top - group.bottom,
          group.top - st.bottom,
        );
        expect(gap, `AC-4: reset group is ≥ 16 px from «${TO_STATION}»`).toBeGreaterThanOrEqual(
          16 - TOLERANCE,
        );
      }
    });
  }

  // Every shown control performs its action (AC-4). Each control is activated once, from a fresh task in that state.
  type Check = (before: RehabTestState, after: RehabTestState) => void;
  const toStationCheck =
    (lifecycle: LifecycleState): Check =>
    (_b, a) => {
      expect(a.screen.name, 'AC-4: returns to the station').toBe('station');
      expect(a.games.plata.lifecycle, `AC-4: task is ${lifecycle} after leaving`).toBe(lifecycle);
    };
  const ACTIONS: Record<FrameState, Record<string, Check>> = {
    ready: {
      [BACK]: toStationCheck('ready'),
      [TO_STATION]: toStationCheck('ready'),
      [START]: (_b, a) => {
        expect(a.task?.lifecycle, `AC-4: «${START}» starts the task`).toBe('active');
      },
      [RESET]: (_b, a) => {
        expect(a.dialog, `AC-4: «${RESET}» asks for confirmation`).toEqual({
          kind: 'reset-confirm',
          gameId: 'plata',
        });
      },
    },
    active: {
      [BACK]: toStationCheck('interrupted'),
      [TO_STATION]: toStationCheck('interrupted'),
      [PAUSE]: (_b, a) => {
        expect(a.task?.lifecycle, 'AC-4: pause pauses the task').toBe('paused');
      },
      [REPEAT]: (b, a) => {
        expect(a.dialog, `AC-4: mid-task «${REPEAT}» asks for confirmation`).toEqual({
          kind: 'repeat-confirm',
          gameId: 'plata',
        });
        expect(a.task?.progress, 'AC-4: nothing is discarded before confirming').toEqual(b.task?.progress);
      },
      [RESET]: (_b, a) => {
        expect(a.dialog, `AC-4: «${RESET}» asks for confirmation`).toEqual({
          kind: 'reset-confirm',
          gameId: 'plata',
        });
      },
      [STEP]: (b, a) => {
        expect(a.task?.progress.done, 'AC-4: the field control advances the task').toBe(
          (b.task?.progress.done ?? 0) + 1,
        );
      },
    },
    completed: {
      [BACK]: toStationCheck('completed'),
      [TO_STATION]: toStationCheck('completed'),
      [NEXT_LEVEL]: (_b, a) => {
        expect(a.task?.lifecycle, `AC-6: «${NEXT_LEVEL}» opens a new task`).toBe('ready');
        expect(a.task?.level, `AC-6: «${NEXT_LEVEL}» raises the level`).toBe(2);
      },
      [REPEAT]: (b, a) => {
        expect(a.task?.lifecycle, `AC-4: «${REPEAT}» after completion → ready`).toBe('ready');
        expect(a.task?.level, 'AC-4: same level').toBe(b.task?.level);
      },
      [RESET]: (_b, a) => {
        expect(a.dialog, `AC-4: «${RESET}» asks for confirmation`).toEqual({
          kind: 'reset-confirm',
          gameId: 'plata',
        });
      },
    },
  };

  for (const frameState of FRAME_STATES) {
    test(`AC-4: in «${frameState}» every visible button performs its action`, async ({ page }) => {
      await openIn(page, frameState);
      await expect(
        page.locator('button:disabled:visible'),
        `AC-4: no shown button is disabled in «${frameState}»`,
      ).toHaveCount(0);
      const names = await enabledButtonNames(page);
      const known = Object.keys(ACTIONS[frameState]);
      const unknown = names.filter((n) => !known.includes(n));
      expect(unknown, `AC-4: no shown control without an action in «${frameState}»`).toEqual([]);
      const required = known.filter((n) => !(frameState === 'completed' && n === RESET));
      for (const n of required.filter((r) => r !== STEP || frameState === 'active')) {
        expect(names, `AC-4: «${n}» is shown and enabled in «${frameState}»`).toContain(n);
      }

      for (const name of names) {
        await openIn(page, frameState);
        const before = await state(page);
        await button(page, name).click();
        await whenIdle(page);
        const check = ACTIONS[frameState][name];
        if (check === undefined) throw new Error(`[rehab] e2e: no expected action for «${name}»`);
        await expect
          .poll(
            async () => {
              try {
                check(before, await state(page));
                return true;
              } catch {
                return false;
              }
            },
            { message: `AC-4: «${name}» in «${frameState}» performs its action` },
          )
          .toBe(true);
        check(before, await state(page));
      }
    });
  }

  test('AC-6: completion feedback is visible as text with reduced motion, and exactly one history entry is recorded', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openIn(page, 'completed');
    expect((await state(page)).reducedMotion.effective, 'AC-6: reduced motion is in effect').toBe(true);
    await expect(frameText(page, COMPLETED), 'AC-6: warm feedback is shown as text').toBeVisible();
    await expect(frameText(page, progressText(3)), 'AC-4: progress shows the finished task').toBeVisible();
    await whenIdle(page);
    expect((await state(page)).games.plata.historyCount, 'AC-6: exactly one history entry').toBe(1);
  });

  test(`AC-6: five rapid «${NEXT_LEVEL}» activations raise the level by exactly one`, async ({ page }) => {
    await openIn(page, 'completed');
    await whenIdle(page);
    const before = await state(page);
    expect(before.games.plata.historyCount, 'AC-6: one history entry after completion').toBe(1);

    const clicked = await page.evaluate((label) => {
      const el = [...document.querySelectorAll('button')].find(
        (b) => (b.getAttribute('aria-label') ?? b.textContent).trim() === label,
      );
      if (el === undefined) return false;
      for (let i = 0; i < 5; i++) el.click();
      return true;
    }, NEXT_LEVEL);
    expect(clicked, `AC-6: «${NEXT_LEVEL}» is on screen`).toBe(true);
    await whenIdle(page);

    await expect
      .poll(async () => (await state(page)).games.plata.level, { message: 'AC-6: level is exactly +1' })
      .toBe(2);
    const after = await state(page);
    expect(after.task?.level, 'AC-6: the new task is at level 2').toBe(2);
    expect(after.task?.lifecycle, 'AC-6: the new task is ready').toBe('ready');
    expect(after.task?.taskId, 'AC-6: a new task').not.toBe(before.task?.taskId);
    expect(after.games.plata.historyCount, 'AC-6: still exactly one history entry').toBe(1);
    await expect(frameText(page, levelText(2)), 'AC-6: the player sees level 2').toBeVisible();
    await expect(frameText(page, progressText(0)), 'AC-6: the new task starts at zero').toBeVisible();
  });

  // T-903 (verification a2, O-2): the later presses of a fast burst must not activate the controls that replace the button.
  test(`AC-6 AC-8: a fast triple press on «${NEXT_LEVEL}» raises the level once and activates nothing else`, async ({
    page,
  }, testInfo) => {
    await openIn(page, 'completed');
    await whenIdle(page);
    const before = await state(page);
    const box = present(await button(page, NEXT_LEVEL).boundingBox(), `«${NEXT_LEVEL}» has a box`);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    // One burst at the button's centre: a real triple click (mouse), or three taps sent together (touch).
    if (testInfo.project.use.hasTouch === true) {
      await Promise.all([0, 1, 2].map(() => page.touchscreen.tap(x, y)));
    } else {
      await page.mouse.click(x, y, { clickCount: 3 });
    }
    await whenIdle(page);

    await expect
      .poll(async () => (await state(page)).games.plata.level, { message: 'AC-6: level is exactly +1' })
      .toBe(2);
    const after = await state(page);
    expect(after.task?.taskId, 'AC-6: a new task').not.toBe(before.task?.taskId);
    expect(after.task?.lifecycle, 'AC-8: the extra presses did not start the new task').toBe('ready');
    expect(after.reminderOpen, 'AC-8: no reminder opened').toBe(false);
    await expect(page.getByRole('dialog'), 'AC-8: no dialog opened').toHaveCount(0);
    expect(after.games.plata.historyCount, 'AC-6: still exactly one history entry').toBe(1);
    await expect(frameText(page, levelText(2)), 'AC-6: the player sees level 2').toBeVisible();
  });

  test(`AC-4: «${REPEAT}» after completion starts the same level again`, async ({ page }) => {
    await openIn(page, 'completed');
    const before = await state(page);
    await button(page, REPEAT).click();
    await waitLifecycle(page, 'ready', `AC-4: «${REPEAT}» → ready`);
    const after = await state(page);
    expect(after.task?.level, 'AC-4: same level').toBe(before.task?.level);
    expect(after.task?.seed, 'AC-4: same task variant (seed)').toBe(before.task?.seed);
    expect(after.task?.taskId, 'AC-4: a new task id').not.toBe(before.task?.taskId);
    expect(after.task?.progress.done, 'AC-4: in-task progress starts again').toBe(0);
    await expect(button(page, START), `AC-4: «${START}» is offered again`).toBeVisible();
    await expect(frameText(page, levelText(1)), 'AC-4: the player sees the same level').toBeVisible();
    await expect(frameText(page, progressText(0)), 'AC-4: progress text starts again').toBeVisible();
  });

  // Pinned frame metrics, stacked layout (contracts/game-module.md, 390×844, 100% text).
  for (const frameState of FRAME_STATES) {
    test(`AC-4: pinned frame metrics at 390×844 (stacked) in «${frameState}»`, async ({ page }) => {
      await openIn(page, frameState);
      const m = await measure(page);
      const primary = PRIMARY[frameState];

      const header = present(m.header, `AC-4: «${BACK}» is in a header row`);
      expectPx(header.height, 60, 'AC-4: header height');
      const headerExpected = frameState === 'active' ? [BACK, PAUSE] : [BACK];
      expect(header.contains.sort(), 'AC-4: header holds «Назад» (and pause in active) only').toEqual(
        headerExpected.sort(),
      );
      const progress = present(m.progress, 'AC-4: progress text is shown');
      expect(inside(progress, header), 'AC-4: progress text is inside the header box').toBe(true);
      const back = present(m.buttons[BACK], `AC-4: «${BACK}» box`);
      expect(back.right, `AC-4: «${BACK}» is before progress`).toBeLessThanOrEqual(progress.left + TOLERANCE);
      if (frameState === 'active') {
        const pause = present(m.buttons[PAUSE], 'AC-4: pause box');
        expect(progress.right, 'AC-4: pause is after progress').toBeLessThanOrEqual(pause.left + TOLERANCE);
      }

      const footer = present(m.footer, `AC-4: «${TO_STATION}» is in a footer`);
      expect(footer.clientHeight, 'AC-4: footer clientHeight ≤ 112 px (max 2 rows)').toBeLessThanOrEqual(112);
      for (const p of primary) expect(footer.contains, `AC-4: «${p}» is in the footer`).toContain(p);

      // Row 1: the state's primary controls, in order, on one row above row 2.
      const row1 = primary.map((p) => present(m.buttons[p], `AC-4: «${p}» box`));
      const st = present(m.buttons[TO_STATION], `AC-4: «${TO_STATION}» box`);
      row1.forEach((b, i) => {
        expectPx(b.top, row1[0]?.top ?? Number.NaN, `AC-4: «${primary[i] ?? ''}» is on footer row 1`);
        expect(b.bottom, `AC-4: «${primary[i] ?? ''}» is above row 2`).toBeLessThanOrEqual(
          st.top + TOLERANCE,
        );
        const prev = row1[i - 1];
        if (prev)
          expect(prev.right, `AC-4: footer row 1 order ${primary.join(' · ')}`).toBeLessThanOrEqual(
            b.left + TOLERANCE,
          );
      });
      // Row 2: reset group at the start, «До станції» at the end.
      expectPx(st.right, footer.contentRight, `AC-4: «${TO_STATION}» is at the end of footer row 2`);
      if (frameState !== 'completed' || m.resetGroup !== null) {
        const group = present(m.resetGroup, `AC-4: reset group in «${frameState}»`);
        expectPx(group.left, footer.contentLeft, 'AC-4: reset group is at the start of footer row 2');
        expectPx(
          (group.top + group.bottom) / 2,
          (st.top + st.bottom) / 2,
          `AC-4: reset group shares row 2 with «${TO_STATION}»`,
        );
        expect(
          st.left - group.right,
          `AC-4: reset group ≥ 16 px from «${TO_STATION}»`,
        ).toBeGreaterThanOrEqual(16 - TOLERANCE);
      }

      for (const label of [BACK, TO_STATION, PAUSE, RESET, ...primary]) {
        const b = m.buttons[label];
        if (b) expectPx(b.height, 44, `AC-4: service button «${label}» height`);
      }

      const title = present(m.titleRow, 'AC-4: title row with mode name and level');
      expectPx(title.height, 28, 'AC-4: title row height');
      const task = present(m.taskText, 'AC-4: task text');
      expectPx(task.height, 22, 'AC-4: task text line height (one line)');
      const field = present(m.fieldSlot, 'AC-4: field slot next to the task text');
      const lastText = present(m.lastTextBeforeField, 'AC-4: a text line right before the field slot');
      expectPx(field.top - lastText.bottom, 8, 'AC-4: gap between the last text line and the field slot');

      await scrollMiddleToEnd(page);
      const progressText_ = frameText(page, progressText((await state(page)).task?.progress.done ?? -1));
      await expect(progressText_, 'AC-4: progress stays visible after scrolling the middle').toBeInViewport();
      const after = present(await progressText_.boundingBox(), 'AC-4: progress box after scrolling');
      expectPx(after.y, progress.top, 'AC-4: progress does not move when the middle scrolls');
    });
  }

  // Pinned frame metrics, two columns (contracts/game-module.md, 844×390, 100% text).
  for (const frameState of FRAME_STATES) {
    test(`AC-4: pinned frame metrics at 844×390 (two columns) in «${frameState}»`, async ({ page }) => {
      await page.setViewportSize(TWO_COLUMNS);
      await openIn(page, frameState);
      const m = await measure(page);
      const primary = PRIMARY[frameState];

      const col = present(m.controlColumn, `AC-4: control column holding «${BACK}» and «${TO_STATION}»`);
      expect(
        col.containsHeading,
        'AC-4: no header/footer rows: the control column does not hold the heading',
      ).toBe(false);
      expectPx(col.width, 240, 'AC-4: control column width');
      expect(col.scrollHeight, 'AC-4: the control column never scrolls (scrollHeight === clientHeight)').toBe(
        col.clientHeight,
      );
      const fieldCol = present(m.fieldColumn, 'AC-4: field column next to the control column');
      const gap = Math.max(fieldCol.left - col.right, col.left - fieldCol.right);
      expectPx(gap, 12, 'AC-4: gap between the control column and the field column');

      // Items top to bottom: marker, «Назад» · pause, state controls, reset group, «До станції» (last, at the bottom).
      const marker = present(m.marker, `AC-4: test-mode marker «${MARKER}» is shown`);
      expect(inside(marker, col), 'AC-4: the marker is the first item of the control column').toBe(true);
      expectPx(marker.top, col.top, 'AC-4: the marker is at the top of the control column');
      expectPx(marker.height, 24, 'AC-4: marker height');

      const back = present(m.buttons[BACK], `AC-4: «${BACK}» box`);
      const rows: Array<{ label: string; box: Box }> = [
        { label: 'marker', box: marker },
        { label: BACK, box: back },
      ];
      if (frameState === 'active') {
        const pause = present(m.buttons[PAUSE], 'AC-4: pause box');
        expectPx(pause.top, back.top, `AC-4: pause shares the first button row with «${BACK}»`);
        expect(back.right, `AC-4: «${BACK}» comes before pause`).toBeLessThanOrEqual(pause.left + TOLERANCE);
      } else {
        expect(m.buttons[PAUSE] ?? null, `AC-4: no pause in «${frameState}»`).toBeNull();
      }
      for (const p of primary) rows.push({ label: p, box: present(m.buttons[p], `AC-4: «${p}» box`) });
      const group = m.resetGroup;
      if (frameState !== 'completed') present(group, `AC-4: reset group in «${frameState}»`);
      if (group !== null) rows.push({ label: 'reset group', box: group });

      for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1];
        const cur = rows[i];
        if (prev === undefined || cur === undefined) continue;
        expect(inside(cur.box, col), `AC-4: «${cur.label}» is inside the control column`).toBe(true);
        const expectedGap = cur.label === 'reset group' ? 16 : 8;
        expectPx(cur.box.top - prev.box.bottom, expectedGap, `AC-4: gap «${prev.label}» → «${cur.label}»`);
      }
      const st = present(m.buttons[TO_STATION], `AC-4: «${TO_STATION}» box`);
      const lastRow = rows.at(-1);
      if (lastRow)
        expect(st.top, `AC-4: «${TO_STATION}» is the last item`).toBeGreaterThanOrEqual(
          lastRow.box.bottom + 8 - TOLERANCE,
        );
      expectPx(
        st.bottom,
        col.contentBottom,
        `AC-4: «${TO_STATION}» is pushed to the bottom of the control column`,
      );

      for (const label of [BACK, TO_STATION, PAUSE, RESET, ...primary]) {
        const b = m.buttons[label];
        if (b) expectPx(b.height, 44, `AC-4: service button «${label}» height`);
      }

      const title = present(m.titleRow, 'AC-4: title row with mode name and level');
      expectPx(title.height, 28, 'AC-4: title row height');
      const progress = present(m.progress, 'AC-4: progress text is shown');
      expect(inside(progress, title), 'AC-4: progress is in the title row').toBe(true);
      expect(title.lastIsProgress, 'AC-4: progress is the last item of the title row').toBe(true);
      expectPx(progress.right, title.contentRight, 'AC-4: progress ends the title row');
      expect(inside(title, fieldCol), 'AC-4: title row is in the field column').toBe(true);
      const task = present(m.taskText, 'AC-4: task text');
      expectPx(task.height, 22, 'AC-4: task text line height (one line)');
      const field = present(m.fieldSlot, 'AC-4: field slot next to the task text');
      const lastText = present(m.lastTextBeforeField, 'AC-4: a text line right before the field slot');
      expectPx(field.top - lastText.bottom, 8, 'AC-4: gap between the last text line and the field slot');

      await scrollMiddleToEnd(page);
      const progressText_ = frameText(page, progressText((await state(page)).task?.progress.done ?? -1));
      await expect(
        progressText_,
        'AC-4: progress stays visible (sticky) after scrolling the field column',
      ).toBeInViewport();
      const after = present(await progressText_.boundingBox(), 'AC-4: progress box after scrolling');
      expect(after.y, 'AC-4: progress stays inside the field column top area').toBeGreaterThanOrEqual(
        fieldCol.top - TOLERANCE,
      );
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Pause screen (T-052; spec AC-16, AC-4; contracts/game-module.md "Frame controls by state" row `paused`, "Frame layout",
// "Pinned frame metrics" pause-screen composition; plan v3 "AC traceability" row AC-16).

type Activation = 'click' | 'Enter' | 'Space';
const ACTIVATIONS: readonly Activation[] = ['click', 'Enter', 'Space'];

/** One activation of a control: a pointer click, or keyboard focus on it plus one key press. */
async function activate(page: Page, name: string, how: Activation): Promise<void> {
  const target = button(page, name);
  if (how === 'click') {
    await target.click();
    return;
  }
  await target.focus();
  await page.keyboard.press(how);
}

function pauseHeading(page: Page) {
  return page.getByRole('heading', { name: PAUSE_HEADING, exact: true });
}

/** From a fresh `active` task, one activation of pause → the pause screen. */
async function toPauseScreen(page: Page, how: Activation = 'click'): Promise<void> {
  await openIn(page, 'active');
  await activate(page, PAUSE, how);
  await waitLifecycle(page, 'paused', `AC-16: one «${PAUSE}» activation (${how}) pauses the task`);
  await expect(
    pauseHeading(page),
    `AC-16: the pause screen shows the heading «${PAUSE_HEADING}»`,
  ).toBeVisible();
}

test.describe('pause screen (check task)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  for (const how of ACTIVATIONS) {
    test(`AC-16: one «${PAUSE}» activation (${how}) from an active task opens the pause screen with resume, «${BACK}» and «${RESET}»`, async ({
      page,
    }) => {
      await toPauseScreen(page, how);
      const s = await state(page);
      expect(s.screen, 'AC-16: the pause screen is part of the game frame').toEqual({
        name: 'game',
        gameId: 'plata',
      });
      expect(s.reminderOpen, 'AC-5: the reminder is shown on pause').toBe(true);

      for (const name of [RESUME, BACK, RESET, TO_STATION]) {
        const b = button(page, name);
        await expect(b, `AC-16: one «${name}» on the pause screen`).toHaveCount(1);
        await expect(b, `AC-16: «${name}» is enabled`).toBeEnabled();
        await expect(b, `AC-16: «${name}» is in view without scrolling`).toBeInViewport();
      }
      await expect(button(page, PAUSE), 'AC-16: no pause button on the pause screen').toHaveCount(0);

      // Pause-screen composition (contract row `paused`): only these controls plus the reminder close button are actionable.
      const names = await enabledButtonNames(page);
      expect([...names].sort(), 'AC-4: the pause screen shows exactly its contract controls').toEqual(
        [BACK, RESUME, RESET, TO_STATION, REMINDER_CLOSE].sort(),
      );
    });
  }

  test(`AC-16: «${PAUSE_REST}» is shown under the heading «${PAUSE_HEADING}» while paused and only then`, async ({
    page,
  }) => {
    const rest = page.getByText(PAUSE_REST, { exact: true });
    await openIn(page, 'active');
    await expect(rest, 'AC-16: no rest line while the task is active').toHaveCount(0);

    await activate(page, PAUSE, 'click');
    await waitLifecycle(page, 'paused', 'AC-16: the task is paused');
    await expect(rest, 'AC-16: the pause screen shows the rest line').toBeVisible();
    const heading = present(await pauseHeading(page).boundingBox(), 'AC-16: pause heading box');
    const line = present(await rest.boundingBox(), 'AC-16: rest line box');
    const reminder = present(
      await page.getByText(REMINDER_TITLE, { exact: true }).boundingBox(),
      'AC-5: reminder title box',
    );
    expect(line.y, 'AC-16: the rest line is below the pause heading').toBeGreaterThanOrEqual(
      heading.y + heading.height - TOLERANCE,
    );
    expect(line.y + line.height, 'AC-16: the rest line is above the reminder').toBeLessThanOrEqual(
      reminder.y + TOLERANCE,
    );

    await button(page, REMINDER_CLOSE).click();
    await expect(rest, 'AC-16: the rest line stays after the reminder closes').toBeVisible();
    await button(page, RESUME).click();
    await waitLifecycle(page, 'active', 'AC-16: the task resumes');
    await expect(rest, 'AC-16: no rest line after resume').toHaveCount(0);
  });

  type PauseCheck = (before: RehabTestState, after: RehabTestState) => void;
  const PAUSE_ACTIONS: Record<string, PauseCheck> = {
    [RESUME]: (b, a) => {
      expect(a.screen.name, `AC-16: «${RESUME}» stays in the game`).toBe('game');
      expect(a.task?.lifecycle, `AC-16: «${RESUME}» resumes the task`).toBe('active');
      expect(a.task?.taskId, 'AC-16: the same task resumes').toBe(b.task?.taskId);
      expect(a.task?.progress, 'AC-16: in-task progress is kept on resume').toEqual(b.task?.progress);
    },
    [BACK]: (b, a) => {
      expect(a.screen.name, `AC-16: «${BACK}» returns to the station`).toBe('station');
      expect(a.games.plata.lifecycle, `AC-16: the task is interrupted after «${BACK}»`).toBe('interrupted');
      expect(a.games.plata.historyCount, 'AC-16: leaving records no history').toBe(
        b.games.plata.historyCount,
      );
    },
    [RESET]: (_b, a) => {
      expect(a.dialog, `AC-16: «${RESET}» asks for confirmation`).toEqual({
        kind: 'reset-confirm',
        gameId: 'plata',
      });
    },
  };

  for (const [name, check] of Object.entries(PAUSE_ACTIONS)) {
    for (const how of ACTIVATIONS) {
      test(`AC-16: on the pause screen «${name}» acts in one activation (${how}) with the reminder open`, async ({
        page,
      }) => {
        await toPauseScreen(page);
        const before = await state(page);
        expect(before.reminderOpen, 'AC-16: the reminder is open while acting').toBe(true);
        await activate(page, name, how);
        await whenIdle(page);
        await expect
          .poll(
            async () => {
              try {
                check(before, await state(page));
                return true;
              } catch {
                return false;
              }
            },
            { message: `AC-16: «${name}» (${how}) performs its action in one activation` },
          )
          .toBe(true);
        check(before, await state(page));
      });
    }
  }

  test('AC-4: pinned pause-screen metrics at 390×844 (stacked)', async ({ page }) => {
    await toPauseScreen(page);
    const m = await measure(page);

    const header = present(m.header, `AC-4: «${BACK}» is in a header row`);
    expectPx(header.height, 60, 'AC-4: pause-screen header height');
    expect(header.contains, `AC-4: the pause-screen header holds «${BACK}» only`).toEqual([BACK]);
    const progress = present(m.progress, 'AC-4: progress text is shown on the pause screen');
    expect(inside(progress, header), 'AC-4: progress text is inside the header box').toBe(true);

    const footer = present(m.footer, `AC-4: «${TO_STATION}» is in a footer`);
    expect(footer.clientHeight, 'AC-4: footer clientHeight ≤ 112 px (max 2 rows)').toBeLessThanOrEqual(112);
    expect(
      [...footer.contains].sort(),
      'AC-4: pause-screen footer holds «Продовжити», reset and «До станції»',
    ).toEqual([RESUME, RESET, TO_STATION].sort());

    const resume = present(m.buttons[RESUME], `AC-4: «${RESUME}» box`);
    const st = present(m.buttons[TO_STATION], `AC-4: «${TO_STATION}» box`);
    expect(resume.bottom, `AC-4: «${RESUME}» is on footer row 1, above row 2`).toBeLessThanOrEqual(
      st.top + TOLERANCE,
    );
    expectPx(st.right, footer.contentRight, `AC-4: «${TO_STATION}» is at the end of footer row 2`);
    const group = present(m.resetGroup, 'AC-4: reset group on the pause screen');
    expect(group.isRowContainer, `AC-4: «${RESET}» has its own container`).toBe(false);
    expect(group.buttonCount, `AC-4: the reset container holds only «${RESET}»`).toBe(1);
    expect(group.outlined, 'AC-4: the reset container is outlined').toBe(true);
    expectPx(group.left, footer.contentLeft, 'AC-4: reset group is at the start of footer row 2');
    expectPx(
      (group.top + group.bottom) / 2,
      (st.top + st.bottom) / 2,
      `AC-4: reset group shares row 2 with «${TO_STATION}»`,
    );
    expect(st.left - group.right, `AC-4: reset group ≥ 16 px from «${TO_STATION}»`).toBeGreaterThanOrEqual(
      16 - TOLERANCE,
    );

    for (const label of [BACK, RESUME, RESET, TO_STATION]) {
      expectPx(m.buttons[label]?.height, 44, `AC-4: service button «${label}» height`);
    }
    const headingBox = present(await pauseHeading(page).boundingBox(), 'AC-16: pause heading box');
    expect(headingBox.y, 'AC-4: the pause heading is in the middle, below the header').toBeGreaterThanOrEqual(
      header.bottom - TOLERANCE,
    );
    expect(
      headingBox.y + headingBox.height,
      'AC-4: the pause heading is above the footer',
    ).toBeLessThanOrEqual(footer.top + TOLERANCE);
  });

  test('AC-4: pinned pause-screen metrics at 844×390 (two columns)', async ({ page }) => {
    await page.setViewportSize(TWO_COLUMNS);
    await toPauseScreen(page);
    const m = await measure(page);

    const col = present(m.controlColumn, `AC-4: control column holding «${BACK}» and «${TO_STATION}»`);
    expectPx(col.width, 240, 'AC-4: control column width');
    expect(col.scrollHeight, 'AC-4: the control column never scrolls').toBe(col.clientHeight);
    const headingBox = present(await pauseHeading(page).boundingBox(), 'AC-16: pause heading box');
    const headingInColumn = inside(
      {
        top: headingBox.y,
        bottom: headingBox.y + headingBox.height,
        left: headingBox.x,
        right: headingBox.x + headingBox.width,
        width: headingBox.width,
        height: headingBox.height,
      },
      col,
    );
    expect(headingInColumn, 'AC-4: the pause heading is in the field column, not the control column').toBe(
      false,
    );
    expect(m.buttons[PAUSE] ?? null, 'AC-4: no pause button on the pause screen').toBeNull();

    // Items top to bottom: marker, «Назад», «Продовжити», reset group (16 px before), «До станції» at the bottom.
    const marker = present(m.marker, `AC-4: test-mode marker «${MARKER}» is shown`);
    expectPx(marker.top, col.top, 'AC-4: the marker is at the top of the control column');
    const rows: Array<{ label: string; box: Box }> = [
      { label: 'marker', box: marker },
      { label: BACK, box: present(m.buttons[BACK], `AC-4: «${BACK}» box`) },
      { label: RESUME, box: present(m.buttons[RESUME], `AC-4: «${RESUME}» box`) },
      { label: 'reset group', box: present(m.resetGroup, 'AC-4: reset group on the pause screen') },
    ];
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i - 1];
      const cur = rows[i];
      if (prev === undefined || cur === undefined) continue;
      expect(inside(cur.box, col), `AC-4: «${cur.label}» is inside the control column`).toBe(true);
      const expectedGap = cur.label === 'reset group' ? 16 : 8;
      expectPx(cur.box.top - prev.box.bottom, expectedGap, `AC-4: gap «${prev.label}» → «${cur.label}»`);
    }
    const st = present(m.buttons[TO_STATION], `AC-4: «${TO_STATION}» box`);
    const lastRow = rows.at(-1);
    if (lastRow)
      expect(st.top, `AC-4: «${TO_STATION}» is the last item`).toBeGreaterThanOrEqual(
        lastRow.box.bottom + 8 - TOLERANCE,
      );
    expectPx(
      st.bottom,
      col.contentBottom,
      `AC-4: «${TO_STATION}» is pushed to the bottom of the control column`,
    );

    for (const label of [BACK, RESUME, RESET, TO_STATION]) {
      expectPx(m.buttons[label]?.height, 44, `AC-4: service button «${label}» height`);
      await expect(button(page, label), `AC-16: «${label}» is in view without scrolling`).toBeInViewport();
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Mid-task «Повторити» confirmation (T-056; spec AC-4, AC-17; contracts/game-module.md rows REPEAT_REQUEST / REPEAT_CONFIRMED /
// DIALOG_CANCEL, "Focus restore"; plan v3 "AC traceability" row AC-4: mid-task «Повторити» → dialog, cancel → progress unchanged,
// confirm → progress 0).

const REPEAT_TITLE = 'Почати завдання знову?';
const REPEAT_TEXT = 'Поступ у цьому завданні буде скинуто, рівень не зміниться.';
const REPEAT_CONFIRM = 'Почати знову';
const REPEAT_CANCEL = 'Продовжити завдання';

function repeatDialog(page: Page) {
  return page.getByRole('dialog', { name: REPEAT_TITLE, exact: true });
}

/** From a fresh `active` task: one «Зробити крок» (progress 1 of 3), then one click on «Повторити» → the repeat dialog. */
async function openRepeatDialogMidTask(page: Page): Promise<RehabTestState> {
  await openIn(page, 'active');
  await button(page, STEP).click();
  await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
  await whenIdle(page);
  const before = await state(page);
  await button(page, REPEAT).click();
  await expect
    .poll(async () => (await state(page)).dialog, {
      message: `AC-4: mid-task «${REPEAT}» asks for confirmation`,
    })
    .toEqual({ kind: 'repeat-confirm', gameId: 'plata' });
  await expect(repeatDialog(page), `AC-4: a dialog named «${REPEAT_TITLE}» is shown`).toBeVisible();
  return before;
}

test.describe('mid-task «Повторити» confirmation (check task)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  test(`AC-4: mid-task «${REPEAT}» opens a modal confirmation with verb labels and focus on «${REPEAT_CANCEL}»`, async ({
    page,
  }) => {
    await openRepeatDialogMidTask(page);
    const dialog = repeatDialog(page);
    await expect(page.locator('dialog[open]'), 'AC-4: an open native <dialog>').toHaveCount(1);
    await expect(dialog, 'AC-4: the dialog says in-task progress is discarded').toContainText(REPEAT_TEXT);
    await expect(dialog.getByRole('button'), 'AC-4: only confirm and cancel').toHaveCount(2);
    await expect(dialog.getByRole('button', { name: REPEAT_CONFIRM, exact: true })).toBeVisible();
    const cancel = dialog.getByRole('button', { name: REPEAT_CANCEL, exact: true });
    await expect(cancel, `AC-17: initial focus on «${REPEAT_CANCEL}»`).toBeFocused();
    expect((await state(page)).focus.name, 'AC-17: getState().focus names the cancel button').toBe(
      REPEAT_CANCEL,
    );
  });

  test(`AC-4: cancelling mid-task «${REPEAT}» keeps the task and its progress; focus returns to «${REPEAT}»`, async ({
    page,
  }) => {
    const before = await openRepeatDialogMidTask(page);
    await repeatDialog(page).getByRole('button', { name: REPEAT_CANCEL, exact: true }).click();
    await expect
      .poll(async () => (await state(page)).dialog, { message: 'AC-4: cancel closes the dialog' })
      .toBeNull();
    await expect(page.locator('dialog[open]'), 'AC-4: no dialog is open after cancel').toHaveCount(0);
    await whenIdle(page);
    const after = await state(page);
    expect(after.task, 'AC-4: cancel changes nothing (same task, lifecycle, progress)').toEqual(before.task);
    expect(after.games, 'AC-4: cancel changes no game record').toEqual(before.games);
    await expect(frameText(page, progressText(1)), 'AC-4: the player still sees the progress').toBeVisible();
    await expect(button(page, REPEAT), `AC-17: focus returns to the opener «${REPEAT}»`).toBeFocused();
  });

  test(`AC-4: Escape on the mid-task «${REPEAT}» dialog cancels with the progress kept`, async ({ page }) => {
    const before = await openRepeatDialogMidTask(page);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).dialog).toBeNull();
    await whenIdle(page);
    expect((await state(page)).task, 'AC-4: Escape changes nothing').toEqual(before.task);
  });

  test(`AC-4: confirming mid-task «${REPEAT}» restarts the same level with progress 0`, async ({ page }) => {
    const before = await openRepeatDialogMidTask(page);
    await pauseBeforeConfirm(page);
    await repeatDialog(page).getByRole('button', { name: REPEAT_CONFIRM, exact: true }).click();
    await waitLifecycle(page, 'ready', `AC-4: «${REPEAT_CONFIRM}» → ready`);
    await whenIdle(page);
    const after = await state(page);
    expect(after.dialog, 'AC-4: the dialog closes on confirm').toBeNull();
    await expect(page.locator('dialog[open]'), 'AC-4: no dialog is open after confirm').toHaveCount(0);
    expect(after.task?.level, 'AC-4: same level').toBe(before.task?.level);
    expect(after.task?.progress.done, 'AC-4: in-task progress is discarded').toBe(0);
    expect(after.games.plata.historyCount, 'AC-4: repeat records no history').toBe(
      before.games.plata.historyCount,
    );
    await expect(frameText(page, progressText(0)), 'AC-4: the player sees progress 0').toBeVisible();
    await expect(button(page, START), `AC-4: «${START}» is offered again`).toBeVisible();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Leaving the frame and hiding the app (T-060; spec AC-7, AC-6; contracts/game-module.md rows LEAVE and PAUSE('hidden');
// docs/adr/0009-browser-back-history-entries.md; plan v3 "AC traceability" row AC-7). Browser Back is the real `page.goBack()`.

type LeavePath = 'Назад' | 'До станції' | 'browser Back';
const LEAVE_PATHS: readonly LeavePath[] = [BACK, TO_STATION, 'browser Back'];
/** Words of failure, loss or penalty that must never be shown after leaving a task (constitution I, AC-7). */
const FAILURE_WORDS = /помилк|невдач|провал|програ|штраф|втрачено|не вдалося/i;

async function leaveVia(page: Page, path: LeavePath): Promise<void> {
  if (path === 'browser Back') await page.goBack();
  else await button(page, path).click();
  await expect
    .poll(async () => (await state(page)).screen.name, {
      message: `AC-7: «${path}» leaves the frame to the station`,
    })
    .toBe('station');
}

async function reopenPlata(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__rehabTest?.openCheckTask('plata');
  });
  await expect
    .poll(async () => (await state(page)).screen, { message: 'AC-7: the player returns to the frame' })
    .toEqual({ name: 'game', gameId: 'plata' });
  await expect(page.locator('h1')).toHaveText(MODE_NAME);
}

test.describe('leaving the frame and hiding the app (check task)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  for (const path of LEAVE_PATHS) {
    test(`AC-7: leaving mid-task via «${path}» interrupts without penalty; return offers the same task, level and progress`, async ({
      page,
    }) => {
      await openIn(page, 'active');
      await button(page, STEP).click();
      await expect(frameText(page, progressText(1))).toBeVisible();
      await whenIdle(page);
      const before = await state(page);
      const url = page.url();

      await leaveVia(page, path);
      await whenIdle(page);
      const left = await state(page);
      expect(left.games.plata.lifecycle, 'AC-7: the task is interrupted').toBe('interrupted');
      expect(left.games.plata.historyCount, 'AC-7: no credit (no history entry)').toBe(
        before.games.plata.historyCount,
      );
      expect(left.games.plata.level, 'AC-7: no penalty (same level)').toBe(before.games.plata.level);
      expect(left.repair, 'AC-7: station repair progress unchanged').toEqual(before.repair);
      expect(page.url(), 'AC-7: URL incl. «?input=sim» unchanged').toBe(url);
      expect(await page.locator('body').innerText(), 'AC-7: no failure text on the station').not.toMatch(
        FAILURE_WORDS,
      );

      await reopenPlata(page);
      const back = await state(page);
      expect(back.task?.taskId, 'AC-7: the same task is offered').toBe(before.task?.taskId);
      expect(back.task?.level, 'AC-7: at the same level').toBe(before.task?.level);
      expect(back.task?.seed, 'AC-7: the same task variant').toBe(before.task?.seed);
      expect(back.task?.progress, 'AC-7: in-task progress kept').toEqual({ done: 1, total: 3 });
      await expect(frameText(page, progressText(1)), 'AC-7: the player sees the kept progress').toBeVisible();
      expect(await page.locator('body').innerText(), 'AC-7: no failure text in the frame').not.toMatch(
        FAILURE_WORDS,
      );
      expect(back.games.plata.historyCount, 'AC-7: still no history entry').toBe(0);
    });

    test(`AC-7 AC-6: leaving a completed task via «${path}» and returning shows it completed; «${NEXT_LEVEL}» raises the level once`, async ({
      page,
    }) => {
      await openIn(page, 'completed');
      await whenIdle(page);
      const before = await state(page);
      expect(before.games.plata.historyCount, 'AC-6: one history entry after completion').toBe(1);

      await leaveVia(page, path);
      await whenIdle(page);
      const left = await state(page);
      expect(left.games.plata.lifecycle, 'AC-7: leaving keeps the task completed').toBe('completed');
      expect(left.games.plata.historyCount, 'AC-7: leaving adds no history entry').toBe(1);
      expect(left.games.plata.level, 'AC-7: leaving changes no level').toBe(1);

      await reopenPlata(page);
      await waitLifecycle(page, 'completed', 'AC-7: the completed view is shown again');
      const back = await state(page);
      expect(back.task?.taskId, 'AC-7: the same completed task').toBe(before.task?.taskId);
      expect(back.games.plata.historyCount, 'AC-6: still exactly one history entry').toBe(1);
      await expect(frameText(page, COMPLETED), 'AC-6: completion feedback is shown again').toBeVisible();

      await button(page, NEXT_LEVEL).click();
      await expect
        .poll(async () => (await state(page)).games.plata.level, { message: 'AC-6: level +1' })
        .toBe(2);
      await whenIdle(page);
      const after = await state(page);
      expect(after.games.plata.level, 'AC-6: exactly +1').toBe(2);
      expect(after.games.plata.historyCount, 'AC-6: still exactly one history entry').toBe(1);
      await expect(frameText(page, levelText(2))).toBeVisible();
    });
  }

  test('AC-7: the app hidden during an active task pauses it with progress kept and shows the pause screen on return', async ({
    page,
  }) => {
    await openIn(page, 'active');
    await button(page, STEP).click();
    await expect(frameText(page, progressText(1))).toBeVisible();
    await whenIdle(page);
    const before = await state(page);

    // Emulated hide (plan "AC traceability" AC-7): override document.visibilityState and dispatch visibilitychange.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitLifecycle(page, 'paused', 'AC-7: hiding the app pauses the active task');
    await whenIdle(page);
    const hidden = await state(page);
    expect(hidden.task?.taskId, 'AC-7: the same task').toBe(before.task?.taskId);
    expect(hidden.task?.progress, 'AC-7: in-task progress kept').toEqual(before.task?.progress);
    expect(hidden.games.plata.historyCount, 'AC-7: nothing credited while hidden').toBe(
      before.games.plata.historyCount,
    );

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(pauseHeading(page), 'AC-7: the pause screen is shown on return').toBeVisible();
    await whenIdle(page);
    const shown = await state(page);
    expect(shown.task?.lifecycle, 'AC-7: still paused on return (no auto-resume)').toBe('paused');
    expect(shown.task?.progress, 'AC-7: progress still kept').toEqual(before.task?.progress);
    expect(shown.games.plata.historyCount, 'AC-7: nothing credited').toBe(before.games.plata.historyCount);
  });

  test('AC-7: hiding the app on a ready task changes nothing', async ({ page }) => {
    await openIn(page, 'ready');
    await whenIdle(page);
    const before = await state(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await whenIdle(page);
    const after = await state(page);
    expect(after.task, 'AC-7: only an active task is paused').toEqual(before.task);
    expect(after.games, 'AC-7: no game record changes').toEqual(before.games);
  });
});
