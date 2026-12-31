// Room "under repair" screen e2e (T-045; spec AC-3, AC-17; plan "AC traceability" rows AC-3, AC-17).
// Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start (`__rehabTest.reset()`).
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import { expect, type GameId, openSim, resetSim, state, test } from './fixtures';

const BACK = 'Назад';
const TO_STATION = 'До станції';
const MESSAGE =
  'Цей відсік ще ремонтують. Гра тут з’явиться згодом, а поки можна зазирнути до інших відсіків.';

/** The five rooms in station order (AC-2); in this feature none has a game, so each shows the room screen (AC-3). */
const ROOMS: ReadonlyArray<{ id: GameId; name: string }> = [
  { id: 'plata', name: 'Плата' },
  { id: 'pult', name: 'Пульт керування' },
  { id: 'energokontakty', name: 'Енергоконтакти' },
  { id: 'manipuliator', name: 'Маніпулятор' },
  { id: 'vantazhnyi', name: 'Вантажний відсік' },
];

/** Every interactive control on the page (same target query as plan AC-13). */
const CONTROLS = 'button, a[href], [role=button], [role=switch], input, select, summary';

async function openFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

function roomControl(page: Page, name: string): Locator {
  return page.locator('main').locator('button, a[href]').filter({ hasText: name });
}

async function enterRoom(page: Page, room: { id: GameId; name: string }): Promise<void> {
  await openFreshStation(page);
  await roomControl(page, room.name).click();
  await expect
    .poll(async () => (await state(page)).screen, { message: `room «${room.name}» opens` })
    .toEqual({ name: 'room', gameId: room.id });
}

/** Accessible-name text of the focused element as the player's browser sees it. */
async function focusedText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (el === null || el === document.body) return null;
    return (el.getAttribute('aria-label') ?? el.textContent).trim();
  });
}

test.describe('room "under repair" screen', () => {
  for (const room of ROOMS) {
    test(`AC-3: room «${room.name}» shows its name, the encouraging message and only «${BACK}» / «${TO_STATION}»`, async ({
      page,
    }) => {
      await enterRoom(page, room);

      const h1 = page.locator('h1');
      await expect(h1, 'AC-3: exactly one h1').toHaveCount(1);
      await expect(h1, `AC-3: heading is the room name «${room.name}»`).toHaveText(room.name);
      await expect(page.locator('main'), 'AC-3: encouraging "under repair" message').toContainText(MESSAGE);

      const back = page.getByRole('button', { name: BACK, exact: true });
      const toStation = page.getByRole('button', { name: TO_STATION, exact: true });
      await expect(back, `AC-3: one «${BACK}»`).toHaveCount(1);
      await expect(toStation, `AC-3: one «${TO_STATION}»`).toHaveCount(1);
      await expect(back, `AC-3: «${BACK}» visible`).toBeVisible();
      await expect(toStation, `AC-3: «${TO_STATION}» visible`).toBeVisible();

      // «Назад» at the top, «До станції» at the bottom.
      const backBox = await back.boundingBox();
      const stationBox = await toStation.boundingBox();
      expect(backBox, `AC-3: «${BACK}» has a layout box`).not.toBeNull();
      expect(stationBox, `AC-3: «${TO_STATION}» has a layout box`).not.toBeNull();
      if (backBox !== null && stationBox !== null) {
        expect(backBox.y, `AC-3: «${BACK}» is above «${TO_STATION}»`).toBeLessThan(stationBox.y);
      }
      const h1Box = await h1.boundingBox();
      if (h1Box !== null && stationBox !== null) {
        expect(stationBox.y, `AC-3: «${TO_STATION}» is below the heading`).toBeGreaterThan(h1Box.y);
      }

      // No game controls that do nothing: the only interactive controls are the two navigation buttons.
      const names = await page
        .locator(CONTROLS)
        .evaluateAll((els) => els.map((el) => (el.getAttribute('aria-label') ?? el.textContent).trim()));
      expect(names.sort(), 'AC-3: no other controls on the room screen').toEqual([BACK, TO_STATION].sort());
    });

    test(`AC-17: entering room «${room.name}» puts keyboard focus on «${BACK}»`, async ({ page }) => {
      await enterRoom(page, room);
      await expect(page.locator('h1'), 'AC-3: room screen is rendered').toHaveText(room.name);

      const back = page.getByRole('button', { name: BACK, exact: true });
      await expect(back, `AC-3/AC-17: focus is on «${BACK}»`).toBeFocused();
      await expect.poll(() => focusedText(page)).toBe(BACK);
      const s = await state(page);
      expect(s.focus, `AC-17: test API reports focus on «${BACK}»`).toEqual({
        role: 'button',
        name: BACK,
      });
    });

    test(`AC-3: «${BACK}» and «${TO_STATION}» in room «${room.name}» both return to the station`, async ({
      page,
    }) => {
      for (const label of [BACK, TO_STATION]) {
        await enterRoom(page, room);
        await expect(page.locator('h1'), 'AC-3: room screen is rendered').toHaveText(room.name);
        await page.getByRole('button', { name: label, exact: true }).click();
        await expect
          .poll(async () => (await state(page)).screen.name, {
            message: `AC-3: «${label}» returns to the station`,
          })
          .toBe('station');
        await expect(page.locator('h1'), `AC-3: «${label}» shows the station`).toHaveText(
          'Космічна майстерня',
        );
        expect((await state(page)).nav.depth, `AC-3: «${label}» leaves no extra history depth`).toBe(0);
      }
    });
  }
});
