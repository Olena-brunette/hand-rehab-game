// Station screen e2e (T-043; spec AC-1, AC-2, A-6; plan "AC traceability" rows AC-1, AC-2).
// Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start (`__rehabTest.reset()`).
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import {
  expect,
  type GameId,
  openSim,
  pauseBeforeConfirm,
  resetSim,
  state,
  test,
  whenIdle,
} from './fixtures';

const TITLE = 'Космічна майстерня';
const REPAIR_FRESH = 'Станцію ще не відремонтовано';
const START = 'Почати ремонт';
const HISTORY = 'Історія';
const SETTINGS = 'Налаштування';
const BACK = 'Назад';
const LEVEL_1 = 'Рівень 1';
const UNDER_REPAIR = 'Ремонтується';
const CONTINUE = 'Продовжити ремонт';
const REPAIR_ONE = 'Відновлено 1 рівень станції';
// Frame and dialog strings (T-062: station after frame use).
const FRAME_START = 'Почати';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';
const TO_STATION = 'До станції';
const NEXT_LEVEL = 'Наступний рівень';
const RESET = 'Почати з першого рівня';
const RESET_CONFIRM = 'Скинути рівень';

/** The five rooms in station order (AC-2). */
const ROOMS: ReadonlyArray<{ id: GameId; name: string }> = [
  { id: 'plata', name: 'Плата' },
  { id: 'pult', name: 'Пульт керування' },
  { id: 'energokontakty', name: 'Енергоконтакти' },
  { id: 'manipuliator', name: 'Маніпулятор' },
  { id: 'vantazhnyi', name: 'Вантажний відсік' },
];

async function openFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

/** The interactive control that enters a room: a button or link whose text contains the room name. */
function roomControl(page: Page, name: string): Locator {
  return page.locator('main').locator('button, a[href]').filter({ hasText: name });
}

test.describe('station screen', () => {
  test('AC-1: station is titled «Космічна майстерня» and shows only Ukrainian text, no placeholders', async ({
    page,
  }) => {
    await openFreshStation(page);

    const h1 = page.locator('h1');
    await expect(h1, 'AC-1: exactly one h1').toHaveCount(1);
    await expect(h1, 'AC-1: station title').toHaveText(TITLE);

    // Wait until the station content is rendered, so the text check runs on the full screen, not the bare heading.
    await expect(roomControl(page, 'Плата'), 'AC-1: station content is rendered').toHaveCount(1);

    const text = await page.locator('body').innerText();
    expect(text.match(/[A-Za-z]+/g) ?? [], 'AC-1: no Latin words in the rendered text').toEqual([]);
    expect(text, 'AC-1: no unfilled {param} placeholders').not.toMatch(/[{}]/);
    expect(text, 'AC-1: no "undefined"').not.toContain('undefined');
    // T-901: the tab title is the dictionary value app.title, set at boot (index.html carries no text of its own).
    await expect(page, 'AC-1: the document title comes from the dictionary').toHaveTitle(TITLE);
    expect(text, 'AC-1: no "NaN"').not.toContain('NaN');
  });

  test('AC-2: five rooms, each with name, icon, «Рівень 1» and «Ремонтується», in station order', async ({
    page,
  }) => {
    await openFreshStation(page);

    const icons: string[] = [];
    for (const room of ROOMS) {
      const control = roomControl(page, room.name);
      await expect(control, `AC-2: one control for room «${room.name}»`).toHaveCount(1);
      await expect(control, `AC-2: room «${room.name}» is visible`).toBeVisible();
      await expect(control, `AC-2: room «${room.name}» shows its level`).toContainText(LEVEL_1);
      await expect(control, `AC-2: room «${room.name}» is labelled «${UNDER_REPAIR}»`).toContainText(
        UNDER_REPAIR,
      );
      const icon = control.locator('svg');
      await expect(icon, `AC-2: room «${room.name}» has an icon`).toHaveCount(1);
      await expect(icon, `AC-2: room «${room.name}» icon is visible`).toBeVisible();
      icons.push(await icon.innerHTML());
    }
    // Distinguishable by icon, not by colour alone: the five drawings differ.
    expect(new Set(icons).size, 'AC-2: each room has its own icon drawing').toBe(ROOMS.length);

    // Station order: Плата first … Вантажний відсік last.
    const domOrder = await page
      .locator('main')
      .locator('button, a[href]')
      .evaluateAll(
        (els, names) => {
          const order: number[] = [];
          for (const el of els) {
            const i = names.findIndex((n) => el.textContent.includes(n));
            if (i >= 0) order.push(i);
          }
          return order;
        },
        ROOMS.map((r) => r.name),
      );
    expect(domOrder, 'AC-2: rooms appear in station order').toEqual([0, 1, 2, 3, 4]);

    // The test API reports the same fresh state the screen shows.
    const s = await state(page);
    for (const room of ROOMS) {
      expect(s.games[room.id].level, `AC-2: ${room.id} level is 1 on a fresh start`).toBe(1);
      expect(s.games[room.id].underRepair, `AC-2: ${room.id} is under repair`).toBe(true);
    }
  });

  test('AC-2: repair progress on a fresh start is stated in words, never as a number or "0%"', async ({
    page,
  }) => {
    await openFreshStation(page);

    const main = page.locator('main');
    await expect(main, 'AC-2: fresh repair progress in words').toContainText(REPAIR_FRESH);
    const text = await main.innerText();
    expect(text, 'AC-2: no percentage on the station').not.toMatch(/%/);
    // On a fresh start the only digits on the station are the room levels («Рівень 1»).
    const withoutLevels = text.replaceAll(LEVEL_1, '');
    expect(withoutLevels.match(/\d+/g) ?? [], 'AC-2: no invented numbers on a fresh start').toEqual([]);

    const s = await state(page);
    expect(s.repair.text, 'AC-2: test API repair text equals what the station shows').toBe(REPAIR_FRESH);
  });

  test('AC-2: «Почати ремонт» on a fresh start opens the Плата room', async ({ page }) => {
    await openFreshStation(page);

    const start = page.getByRole('button', { name: START, exact: true });
    await expect(start, 'AC-2: start button is shown on a fresh start').toBeVisible();
    await start.click();
    await expect
      .poll(async () => (await state(page)).screen, { message: 'AC-2: «Почати ремонт» opens Плата' })
      .toEqual({ name: 'room', gameId: 'plata' });
  });

  test('AC-2: history and settings entries are present and lead to their screens', async ({ page }) => {
    for (const entry of [
      { name: HISTORY, screen: 'history' as const },
      { name: SETTINGS, screen: 'settings' as const },
    ]) {
      await openFreshStation(page);
      const control = page
        .locator('main')
        .getByRole('button', { name: entry.name, exact: true })
        .or(page.locator('main').getByRole('link', { name: entry.name, exact: true }));
      await expect(control, `AC-2: «${entry.name}» entry on the station`).toBeVisible();
      await control.click();
      await expect
        .poll(async () => (await state(page)).screen.name, {
          message: `AC-2: «${entry.name}» opens its screen`,
        })
        .toBe(entry.screen);
      await expect(page.locator('h1'), `AC-2: «${entry.name}» screen heading`).toHaveText(entry.name);

      // No dead button: the minimal screen's «Назад» returns to the station.
      await page.getByRole('button', { name: BACK, exact: true }).click();
      await expect
        .poll(async () => (await state(page)).screen.name, {
          message: `AC-2: «${BACK}» from «${entry.name}» returns to the station`,
        })
        .toBe('station');
    }
  });

  test('AC-2: every room is enterable and none is locked', async ({ page }) => {
    for (const room of ROOMS) {
      await openFreshStation(page);
      const control = roomControl(page, room.name);
      await expect(control, `AC-2: room «${room.name}» is enabled`).toBeEnabled();
      await expect(control, `AC-2: room «${room.name}» is not aria-disabled`).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
      await control.click();
      await expect
        .poll(async () => (await state(page)).screen, {
          message: `AC-2: room «${room.name}» opens`,
        })
        .toEqual({ name: 'room', gameId: room.id });
    }
  });

  // ---------------------------------------------------------------------------------------------------------------------
  // T-062: the station after the frame was used (AC-2 continue button and repair text; AC-8 reset keeps repair).

  test('AC-2: after completing the sim task in «Пульт керування» the CTA reads «Продовжити ремонт» and repair text changes, never "0%"', async ({
    page,
  }) => {
    await openFreshStation(page);
    await expect(page.locator('main'), 'AC-2: fresh repair text before playing').toContainText(REPAIR_FRESH);

    await openPultTask(page);
    await startTask(page);
    await completeTask(page);
    await whenIdle(page);
    await button(page, TO_STATION).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');

    const main = page.locator('main');
    await expect(button(page, CONTINUE), 'AC-2: CTA after a completed task').toBeVisible();
    await expect(button(page, START), 'AC-2: «Почати ремонт» is gone after real results').toHaveCount(0);
    await expect(main, 'AC-2: repair text reflects the completed level').toContainText(REPAIR_ONE);
    await expect(main, 'AC-2: fresh repair text is replaced').not.toContainText(REPAIR_FRESH);
    const text = await main.innerText();
    expect(text, 'AC-2: no percentage on the station').not.toMatch(/%/);
    expect(text, 'AC-2: never "0"-based repair wording').not.toMatch(/\b0\b/);

    const s = await state(page);
    expect(s.repair.points, 'AC-2: repair points derive from the saved result').toBe(1);
    expect(s.repair.text, 'AC-2: test API repair text equals what the station shows').toBe(REPAIR_ONE);
  });

  test('AC-2: an interrupted check task in «Пульт керування» → «Продовжити ремонт» resumes it', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openPultTask(page);
    await startTask(page);
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    const before = await state(page);
    const taskId = before.task?.taskId;

    await button(page, TO_STATION).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    await expect.poll(async () => (await state(page)).games.pult.lifecycle).toBe('interrupted');

    const cta = button(page, CONTINUE);
    await expect(cta, 'AC-2: CTA offers to continue the interrupted task').toBeVisible();
    await cta.click();
    await expect
      .poll(async () => (await state(page)).screen, { message: 'AC-2: CTA reopens the Пульт task' })
      .toEqual({ name: 'game', gameId: 'pult' });
    const after = await state(page);
    expect(after.task?.gameId, 'AC-2: resumed task belongs to Пульт').toBe('pult');
    expect(after.task?.taskId, 'AC-2: the same task is resumed, not a new one').toBe(taskId);
    expect(after.task?.progress.done, 'AC-2: progress of the interrupted task is kept').toBe(1);
  });

  test('AC-8: reset of «Пульт керування» to level 1 keeps the station repair text', async ({ page }) => {
    await openFreshStation(page);
    await openPultTask(page);
    await startTask(page);
    await completeTask(page);
    await button(page, NEXT_LEVEL).click();
    await expect.poll(async () => (await state(page)).task?.level).toBe(2);
    await whenIdle(page);
    const repairBefore = (await state(page)).repair;
    expect(repairBefore.text, 'AC-8: repair text before reset').toBe(REPAIR_ONE);

    await button(page, RESET).click();
    await expect.poll(async () => (await state(page)).dialog?.kind ?? null).toBe('reset-confirm');
    await pauseBeforeConfirm(page);
    await button(page, RESET_CONFIRM).click();
    await expect
      .poll(async () => (await state(page)).games.pult.level, { message: 'AC-8: Пульт returns to level 1' })
      .toBe(1);
    await whenIdle(page);

    await button(page, TO_STATION).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    const main = page.locator('main');
    await expect(main, 'AC-8: repair text unchanged after reset').toContainText(REPAIR_ONE);
    await expect(button(page, CONTINUE), 'AC-8: CTA still continues after reset').toBeVisible();
    expect((await state(page)).repair, 'AC-8: repair progress unchanged after reset').toEqual(repairBefore);
  });
});

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

async function openPultTask(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__rehabTest?.openCheckTask('pult');
  });
  await expect
    .poll(async () => (await state(page)).screen, { message: 'check task opens in Пульт' })
    .toEqual({ name: 'game', gameId: 'pult' });
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('ready');
}

async function startTask(page: Page): Promise<void> {
  await button(page, FRAME_START).click();
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('active');
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

async function completeTask(page: Page): Promise<void> {
  for (let i = 1; i <= 3; i++) {
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(i);
  }
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
}
