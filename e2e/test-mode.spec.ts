// Test mode e2e on the dev server (T-080; spec AC-14, A-1; contracts/rehab-test-api.md "Activation" (marker placement),
// contracts/game-module.md "Pinned frame metrics" (marker 24 px, first item of the control column); ADR 0008; plan v3 row AC-14).
// The production side (`vite preview`: no marker, no check entry, no `__rehabTest`, CSP) is in e2e/prod-build.spec.ts.
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
// Geometry is measured at 100% text (16 px root) with a ±1 px tolerance.
import type { Locator, Page } from '@playwright/test';

import {
  DEV_URL,
  expect,
  type GameId,
  type LifecycleState,
  openSim,
  resetSim,
  state,
  test,
  VIEWPORTS,
  whenIdle,
} from './fixtures';

const PLAYER_DB = 'kosmichna-maisternia';
const SIM_DB = 'kosmichna-maisternia-sim';

const MARKER = 'ТЕСТОВИЙ РЕЖИМ';
const CHECK_ENTRY = 'Перевірочне завдання (тестовий режим)';
const APP_TITLE = 'Космічна майстерня';
const REPAIR_NONE = 'Станцію ще не відремонтовано';
const HISTORY = 'Історія';
const SETTINGS = 'Налаштування';
const BACK = 'Назад';
const START = 'Почати';
const PAUSE = 'Пауза';
const REPEAT = 'Повторити';
const RESET = 'Почати з першого рівня';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';
const ROOM_PULT = 'Пульт керування';

const STACKED = { width: 390, height: 844 } as const;
const TWO_COLUMNS = { width: 844, height: 390 } as const;
const MARKER_HEIGHT = 24;
/** Shell padding at 100% text with no safe-area insets: max(0.75rem, inset) = 12 px (contracts/game-module.md). */
const SHELL_PADDING = 12;
const TOLERANCE = 1;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Locators and player-path helpers.

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

/** The visible test-mode marker: a `role="status"` element whose whole text is «ТЕСТОВИЙ РЕЖИМ». */
function markers(page: Page): Locator {
  return page.getByRole('status').filter({ hasText: new RegExp(`^\\s*${MARKER}\\s*$`) });
}

function openDialog(page: Page): Locator {
  return page.locator('dialog[open]');
}

async function boxOf(locator: Locator, what: string): Promise<Box> {
  const box = await locator.boundingBox();
  expect(box, `AC-14: ${what} has a layout box`).not.toBeNull();
  return box as Box;
}

function expectPx(actual: number, expected: number, message: string): void {
  expect(
    Math.abs(actual - expected),
    `${message}: ${String(actual)} px, expected ${String(expected)} px`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState): Promise<void> {
  await expect
    .poll(async () => (await state(page)).task?.lifecycle ?? null, {
      message: `check task reaches ${lifecycle}`,
    })
    .toBe(lifecycle);
}

async function openFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

async function openCheckTask(page: Page, gameId: GameId = 'plata'): Promise<void> {
  await page.evaluate((id) => {
    window.__rehabTest?.openCheckTask(id);
  }, gameId);
  await expect.poll(async () => (await state(page)).screen).toEqual({ name: 'game', gameId });
  await waitLifecycle(page, 'ready');
}

async function startTask(page: Page): Promise<void> {
  await button(page, START).click();
  await waitLifecycle(page, 'active');
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

async function completeTask(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__rehabTest?.completeTask();
  });
  await waitLifecycle(page, 'completed');
}

// ---------------------------------------------------------------------------------------------------------------------
// Marker placement checks (contracts/rehab-test-api.md "Activation").

/** Exactly one visible marker, `role="status"`, one 24 px line at 100% text, fully inside the viewport. */
async function expectOneMarker(page: Page, where: string): Promise<Box> {
  const marker = markers(page);
  await expect(marker, `AC-14: exactly one visible «${MARKER}» status marker on ${where}`).toHaveCount(1);
  await expect(marker, `AC-14: the marker is visible on ${where}`).toBeVisible();
  const box = await boxOf(marker, `the marker on ${where}`);
  expectPx(box.height, MARKER_HEIGHT, `AC-14: the marker on ${where} is one 24 px line`);
  const vp = page.viewportSize();
  expect(vp).not.toBeNull();
  if (vp !== null) {
    expect(box.x, `AC-14: the marker on ${where} starts inside the viewport`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `AC-14: the marker on ${where} ends inside the viewport`).toBeLessThanOrEqual(
      vp.width + TOLERANCE,
    );
  }
  return box;
}

/** The marker is an in-flow first row of the app shell: not fixed/absolute, at the shell's top padding, above the screen. */
async function expectShellRow(page: Page, where: string): Promise<void> {
  const box = await expectOneMarker(page, where);
  const position = await markers(page).evaluate((el) => getComputedStyle(el).position);
  expect(['static', 'relative'], `AC-14: the marker on ${where} is in flow (position ${position})`).toContain(
    position,
  );
  expectPx(box.y, SHELL_PADDING, `AC-14: the marker on ${where} is the first shell row (top edge)`);
  const screens = page.locator('main');
  const count = await screens.count();
  expect(count, `AC-14: ${where} renders a <main>`).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const main = await boxOf(screens.nth(i), `<main> on ${where}`);
    expect(main.y, `AC-14: the screen on ${where} starts below the marker row`).toBeGreaterThanOrEqual(
      box.y + box.height - TOLERANCE,
    );
  }
}

/** Two-column game frame: the marker is the first item of the control column, above «Назад» (and pause when shown). */
async function expectControlColumnItem(page: Page, where: string): Promise<void> {
  const box = await expectOneMarker(page, where);
  expectPx(box.y, SHELL_PADDING, `AC-14: the marker on ${where} is at the top of the control column`);
  const back = await boxOf(button(page, BACK), `«${BACK}» on ${where}`);
  expect(box.y + box.height, `AC-14: the marker on ${where} is above «${BACK}»`).toBeLessThanOrEqual(
    back.y + TOLERANCE,
  );
  expectPx(
    box.x,
    back.x,
    `AC-14: the marker on ${where} is in the control column (left edge with «${BACK}»)`,
  );
  if ((await button(page, PAUSE).count()) > 0) {
    const pause = await boxOf(button(page, PAUSE), `«${PAUSE}» on ${where}`);
    expect(box.y + box.height, `AC-14: the marker on ${where} is above «${PAUSE}»`).toBeLessThanOrEqual(
      pause.y + TOLERANCE,
    );
  }
  const heading = await boxOf(page.locator('main h1'), `the frame heading on ${where}`);
  expect(
    box.x + box.width,
    `AC-14: the marker on ${where} stays out of the field column`,
  ).toBeLessThanOrEqual(heading.x + TOLERANCE);
}

/** While a modal dialog is open, the dialog itself repeats the marker line inside its own box. */
async function expectDialogMarker(page: Page, where: string): Promise<void> {
  const dialog = openDialog(page);
  await expect(dialog, `AC-14: a modal dialog is open on ${where}`).toHaveCount(1);
  const line = dialog.getByText(MARKER, { exact: true });
  await expect(line, `AC-14: the open dialog on ${where} shows «${MARKER}»`).toBeVisible();
  const d = await boxOf(dialog, `the dialog on ${where}`);
  const m = await boxOf(line, `the dialog marker on ${where}`);
  expect(
    m.x >= d.x - TOLERANCE &&
      m.y >= d.y - TOLERANCE &&
      m.x + m.width <= d.x + d.width + TOLERANCE &&
      m.y + m.height <= d.y + d.height + TOLERANCE,
    `AC-14: the dialog marker on ${where} is inside the dialog box`,
  ).toBe(true);
}

/** Walks the four frame states of the check task and runs `check` in each. */
async function walkFrame(page: Page, check: (where: string) => Promise<void>): Promise<void> {
  await openCheckTask(page);
  await check('the frame (ready)');
  await startTask(page);
  await check('the frame (active)');
  await button(page, PAUSE).click();
  await waitLifecycle(page, 'paused');
  await check('the pause screen');
  await button(page, 'Продовжити').click();
  await waitLifecycle(page, 'active');
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
  await completeTask(page);
  await check('the frame (completed)');
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('test mode (dev server, ?input=sim)', () => {
  for (const vp of VIEWPORTS) {
    test(`AC-14: at ${vp.name} ${String(vp.width)}×${String(vp.height)} the marker is the first shell row on station, room, history and settings`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openFreshStation(page);
      await expect(page.getByRole('heading', { level: 1, name: APP_TITLE })).toBeVisible();
      await expectShellRow(page, 'the station');

      await page.locator('main').locator('button').filter({ hasText: ROOM_PULT }).click();
      await expect.poll(async () => (await state(page)).screen).toEqual({ name: 'room', gameId: 'pult' });
      await expectShellRow(page, 'the room screen');
      await button(page, BACK).click();
      await expect.poll(async () => (await state(page)).screen.name).toBe('station');

      await button(page, HISTORY).click();
      await expect.poll(async () => (await state(page)).screen.name).toBe('history');
      await expectShellRow(page, 'the history screen');
      await button(page, BACK).click();
      await expect.poll(async () => (await state(page)).screen.name).toBe('station');

      await button(page, SETTINGS).click();
      await expect.poll(async () => (await state(page)).screen.name).toBe('settings');
      await expectShellRow(page, 'the settings screen');
    });
  }

  test('AC-14: on the stacked game frame (390×844) the marker is the first shell row in every frame state', async ({
    page,
  }) => {
    await page.setViewportSize(STACKED);
    await openFreshStation(page);
    await walkFrame(page, (where) => expectShellRow(page, `${where} at 390×844`));
  });

  test('AC-14: on the two-column game frame (844×390) the marker is the first item of the control column in every frame state', async ({
    page,
  }) => {
    await page.setViewportSize(TWO_COLUMNS);
    await openFreshStation(page);
    await walkFrame(page, (where) => expectControlColumnItem(page, `${where} at 844×390`));
  });

  for (const vp of [STACKED, TWO_COLUMNS]) {
    const size = `${String(vp.width)}×${String(vp.height)}`;
    test(`AC-14: at ${size} the reset and repeat dialogs show the marker inside the dialog`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await openFreshStation(page);
      await openCheckTask(page);
      await startTask(page);
      await button(page, STEP).click();
      await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);

      await button(page, RESET).click();
      await expect.poll(async () => (await state(page)).dialog?.kind ?? null).toBe('reset-confirm');
      await expectDialogMarker(page, `the reset dialog at ${size}`);
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).dialog).toBeNull();

      await button(page, REPEAT).click();
      await expect.poll(async () => (await state(page)).dialog?.kind ?? null).toBe('repeat-confirm');
      await expectDialogMarker(page, `the repeat dialog at ${size}`);
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).dialog).toBeNull();
    });
  }

  test(`AC-14: the test API is installed and the station shows the check entry «${CHECK_ENTRY}» that opens the check task`, async ({
    page,
  }) => {
    await openFreshStation(page);
    const api = await page.evaluate(() => typeof window.__rehabTest);
    expect(api, 'AC-14: window.__rehabTest is present in test mode').toBe('object');
    const s = await state(page);
    expect(s.mode, 'AC-14: getState() reports sim mode').toBe('sim');
    expect(s.storage.db, 'AC-14: test mode uses its own database').toBe(SIM_DB);

    const entry = button(page, CHECK_ENTRY);
    await expect(entry, `AC-14: the station shows «${CHECK_ENTRY}» in test mode`).toBeVisible();
    await entry.click();
    await expect
      .poll(async () => (await state(page)).screen.name, {
        message: 'AC-14: the check entry opens the game frame',
      })
      .toBe('game');
    await expect
      .poll(async () => (await state(page)).task?.moduleId ?? null, {
        message: 'AC-14: the frame hosts the check module',
      })
      .toBe('check');
  });

  test('AC-14: a check-task completion in test mode never reaches the player: opening / afterwards is normal use with no history', async ({
    page,
  }) => {
    // Player mode first: the player's station before any test-mode activity.
    await page.goto(DEV_URL + '/');
    await expect(page.getByRole('heading', { level: 1, name: APP_TITLE })).toBeVisible();
    await expect(
      page.getByText(REPAIR_NONE, { exact: true }),
      'precondition: fresh player station',
    ).toBeVisible();

    // Test mode: complete the check task through the station entry and the frame.
    await openFreshStation(page);
    await expect(
      button(page, CHECK_ENTRY),
      `AC-14: the station shows «${CHECK_ENTRY}» in test mode`,
    ).toBeVisible();
    await button(page, CHECK_ENTRY).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('game');
    await waitLifecycle(page, 'ready');
    await startTask(page);
    await completeTask(page);
    await whenIdle(page);
    const gameId = (await state(page)).task?.gameId ?? 'plata';
    expect(
      (await state(page)).games[gameId].historyCount,
      'precondition: the completion is recorded in the sim history',
    ).toBeGreaterThanOrEqual(1);

    // Normal opening without the switch.
    await page.goto(DEV_URL + '/');
    await expect(page.getByRole('heading', { level: 1, name: APP_TITLE })).toBeVisible();
    await expect(page.getByText(MARKER), 'AC-14: no test-mode marker without ?input=sim').toHaveCount(0);
    await expect(button(page, CHECK_ENTRY), 'AC-14: no check entry without ?input=sim').toHaveCount(0);
    expect(
      await page.evaluate(() => typeof window.__rehabTest),
      'AC-14: window.__rehabTest is undefined without ?input=sim',
    ).toBe('undefined');
    await expect(
      page.getByText(REPAIR_NONE, { exact: true }),
      'AC-14: the player station repair text is unchanged by the test-mode completion',
    ).toBeVisible();

    const remembered = await page.evaluate(() => {
      const values: string[] = [document.cookie];
      for (const store of [localStorage, sessionStorage]) {
        for (let i = 0; i < store.length; i++) {
          const key = store.key(i) ?? '';
          values.push(key, store.getItem(key) ?? '');
        }
      }
      return values.filter((v) => v.includes('sim'));
    });
    expect(remembered, 'AC-14: the test-mode switch is not remembered in cookies or web storage').toEqual([]);

    await expect
      .poll(
        async () =>
          page.evaluate(async (n) => (await indexedDB.databases()).some((d) => d.name === n), PLAYER_DB),
        { message: 'precondition: the player app opens its own database' },
      )
      .toBe(true);
    const playerHistory = await page.evaluate(
      (n) =>
        new Promise<number>((resolve, reject) => {
          const req = indexedDB.open(n);
          req.onerror = () => {
            reject(new Error(`[rehab] e2e: cannot open ${n}`));
          };
          req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('history')) {
              db.close();
              resolve(0);
              return;
            }
            const count = db.transaction('history', 'readonly').objectStore('history').count();
            count.onsuccess = () => {
              db.close();
              resolve(count.result);
            };
            count.onerror = () => {
              db.close();
              reject(new Error(`[rehab] e2e: cannot count history in ${n}`));
            };
          };
        }),
      PLAYER_DB,
    );
    expect(playerHistory, 'AC-14: the player database has no history entry from test mode').toBe(0);
  });
});
