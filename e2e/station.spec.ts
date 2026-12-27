// Station screen e2e (T-043; spec AC-1, AC-2, A-6; plan "AC traceability" rows AC-1, AC-2).
// Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start (`__rehabTest.reset()`).
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import { expect, type GameId, openSim, resetSim, state, test } from './fixtures';

const TITLE = 'Космічна майстерня';
const REPAIR_FRESH = 'Станцію ще не відремонтовано';
const START = 'Почати ремонт';
const HISTORY = 'Історія';
const SETTINGS = 'Налаштування';
const BACK = 'Назад';
const LEVEL_1 = 'Рівень 1';
const UNDER_REPAIR = 'Ремонтується';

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
});
