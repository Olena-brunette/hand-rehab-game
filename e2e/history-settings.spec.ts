// History and settings screens e2e (T-092; spec AC-11, A-5, A-6; plan v3 "AC traceability" row AC-11).
// Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start (`__rehabTest.reset()`).
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import { expect, openSim, resetSim, state, test } from './fixtures';

const TITLE = 'Космічна майстерня';
const HISTORY = 'Історія';
const SETTINGS = 'Налаштування';
const BACK = 'Назад';
const HISTORY_EMPTY = 'Тут з’являтимуться завершені завдання. Почни ремонт, коли захочеш.';
const STATEMENT = 'Ця гра доповнює, але не замінює програму вправ, узгоджену з твоїм фахівцем.';
const REDUCED_MOTION = 'Зменшити анімацію';

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

/** The reduced-motion control: a switch or a native checkbox, named by its visible text label. */
function reducedMotionControl(page: Page): Locator {
  const main = page.locator('main');
  return main
    .getByRole('switch', { name: REDUCED_MOTION, exact: true })
    .or(main.getByRole('checkbox', { name: REDUCED_MOTION, exact: true }));
}

async function openFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
  await expect(page.locator('h1')).toHaveText(TITLE);
}

async function openScreen(page: Page, entry: string, screen: 'history' | 'settings'): Promise<void> {
  await openFreshStation(page);
  await page.locator('main').getByRole('button', { name: entry, exact: true }).click();
  await expect.poll(async () => (await state(page)).screen.name).toBe(screen);
  await expect(page.locator('h1'), `AC-11: ${screen} heading`).toHaveText(entry);
}

test.describe('history screen', () => {
  test('AC-11: fresh history shows a calm empty-state message without numbers, norms or targets', async ({
    page,
  }) => {
    await openScreen(page, HISTORY, 'history');

    const main = page.locator('main');
    await expect(main.getByText(HISTORY_EMPTY, { exact: true }), 'AC-11: empty-state message').toBeVisible();

    const text = await main.innerText();
    expect(text, 'AC-11: no digits on the fresh history screen').not.toMatch(/\d/);
    expect(text, 'AC-11: no percentages or norms').not.toMatch(/%|норм|ціль|мета/i);
  });

  test('AC-11: «Назад» on history returns to the station', async ({ page }) => {
    await openScreen(page, HISTORY, 'history');
    await button(page, BACK).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    await expect(page.locator('h1'), 'AC-11: back on the station').toHaveText(TITLE);
  });
});

test.describe('settings screen', () => {
  test('AC-11 / A-5: settings shows the "complements, does not replace the specialist\'s programme" statement', async ({
    page,
  }) => {
    await openScreen(page, SETTINGS, 'settings');
    await expect(
      page.locator('main').getByText(STATEMENT, { exact: true }),
      'AC-11: specialist statement',
    ).toBeVisible();
  });

  test('AC-11: the reduced-motion option has a visible text label', async ({ page }) => {
    await openScreen(page, SETTINGS, 'settings');
    const control = reducedMotionControl(page);
    await expect(control, 'AC-11: one reduced-motion control').toHaveCount(1);
    // The accessible name comes from text the player can read, not from an aria-label only.
    await expect(
      page.locator('main').getByText(REDUCED_MOTION, { exact: true }),
      'AC-11: reduced-motion label is visible text',
    ).toBeVisible();
  });

  for (const [media, expected] of [
    ['reduce', true],
    ['no-preference', false],
  ] as const) {
    test(`AC-11: reduced-motion option defaults to the device preference (${media} → ${expected ? 'on' : 'off'})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: media });
      await openScreen(page, SETTINGS, 'settings');

      const control = reducedMotionControl(page);
      await expect(control, 'AC-11: one reduced-motion control').toHaveCount(1);
      if (expected) await expect(control, `AC-11: default with ${media}`).toBeChecked();
      else await expect(control, `AC-11: default with ${media}`).not.toBeChecked();
      expect((await state(page)).reducedMotion, 'AC-11: no override on a fresh start').toEqual({
        effective: expected,
        override: null,
      });

      // The option works: switching it sets the override and the effective value.
      await control.click();
      if (expected) await expect(control, 'AC-11: switched off').not.toBeChecked();
      else await expect(control, 'AC-11: switched on').toBeChecked();
      await expect
        .poll(async () => (await state(page)).reducedMotion, 'AC-11: override follows the option')
        .toEqual({ effective: !expected, override: !expected });
    });
  }

  test('AC-11: «Назад» on settings returns to the station', async ({ page }) => {
    await openScreen(page, SETTINGS, 'settings');
    await button(page, BACK).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    await expect(page.locator('h1'), 'AC-11: back on the station').toHaveText(TITLE);
  });
});
