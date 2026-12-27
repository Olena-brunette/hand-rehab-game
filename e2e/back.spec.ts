// Browser/system Back e2e (T-060; spec AC-7, AC-8, AC-17 and Edge cases "The browser's or phone's back action";
// docs/adr/0009-browser-back-history-entries.md; plan v3 "AC traceability" rows AC-7, AC-8, AC-17).
// Back is driven by the real browser (`page.goBack()`), never through the test API (contracts/rehab-test-api.md "Guarantees").
// Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start. Strings are the real dictionary values of
// src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import {
  expect,
  type GameId,
  type LifecycleState,
  openSim,
  type RehabTestState,
  resetSim,
  type ScreenName,
  state,
  test,
  whenIdle,
} from './fixtures';

const TITLE = 'Космічна майстерня';
const HISTORY = 'Історія';
const SETTINGS = 'Налаштування';
const BACK = 'Назад';
const START = 'Почати';
const STEP = 'Зробити крок';
const REPEAT = 'Повторити';
const NEXT_LEVEL = 'Наступний рівень';
const RESET = 'Почати з першого рівня';
const REMINDER_CLOSE = 'Зрозуміло';
const MODE_NAME = 'Перевірочне завдання';
const ROOM_NAME = 'Плата';
const REPEAT_TITLE = 'Почати завдання знову?';
const RESET_TITLE = 'Почати з першого рівня?';
const progressText = (done: number, total = 3): string => `Готово: ${String(done)} з ${String(total)}`;

const STACKED = { width: 390, height: 844 } as const;

// ---------------------------------------------------------------------------------------------------------------------
// Helpers: reaching a screen through the player's path.

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

function mainControl(page: Page, name: string): Locator {
  return page
    .locator('main')
    .getByRole('button', { name, exact: true })
    .or(page.locator('main').getByRole('link', { name, exact: true }));
}

/** Opens a fresh sim start with `about:blank` as the previous page, so "Back on the station leaves the app" is observable. */
async function openFresh(page: Page): Promise<string> {
  await page.goto('about:blank');
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
  await expect(page.locator('h1')).toHaveText(TITLE);
  await expect
    .poll(async () => (await state(page)).nav.depth, { message: 'ADR 0009: station is depth 0' })
    .toBe(0);
  return page.url();
}

async function waitScreen(page: Page, name: ScreenName, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).screen.name, { message }).toBe(name);
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

type Target = 'room' | 'history' | 'settings' | 'game';
const TARGETS: readonly Target[] = ['room', 'history', 'settings', 'game'];

/** From the station, opens the target screen with one player action (the frame through the test-only check entry). */
async function enter(page: Page, target: Target): Promise<void> {
  switch (target) {
    case 'room':
      await page.locator('main').locator('button, a[href]').filter({ hasText: ROOM_NAME }).first().click();
      await waitScreen(page, 'room', `room «${ROOM_NAME}» opens`);
      await expect(page.locator('h1')).toHaveText(ROOM_NAME);
      return;
    case 'history':
      await mainControl(page, HISTORY).click();
      await waitScreen(page, 'history', `«${HISTORY}» opens`);
      await expect(page.locator('h1')).toHaveText(HISTORY);
      return;
    case 'settings':
      await mainControl(page, SETTINGS).click();
      await waitScreen(page, 'settings', `«${SETTINGS}» opens`);
      await expect(page.locator('h1')).toHaveText(SETTINGS);
      return;
    case 'game':
      await openCheck(page, 'plata');
      return;
  }
}

async function openCheck(page: Page, gameId: GameId): Promise<void> {
  await page.evaluate((id) => {
    window.__rehabTest?.openCheckTask(id);
  }, gameId);
  await expect.poll(async () => (await state(page)).screen).toEqual({ name: 'game', gameId });
  await expect(page.locator('h1')).toHaveText(MODE_NAME);
}

async function startAndCloseReminder(page: Page): Promise<void> {
  await button(page, START).click();
  await waitLifecycle(page, 'active', `«${START}» starts the task`);
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

/** Station heading is focused (AC-17: focus on the new screen's heading). */
async function expectStationFocused(page: Page, message: string): Promise<void> {
  await expect(page.locator('h1'), message).toHaveText(TITLE);
  await expect(page.locator('h1'), message).toBeFocused();
  expect((await state(page)).focus, `${message} (getState().focus)`).toEqual({
    role: 'heading',
    name: TITLE,
  });
}

/** The state without the focus field (focus legitimately moves into and out of a dialog). */
function withoutFocus(s: RehabTestState): Omit<RehabTestState, 'focus'> {
  const rest: Partial<RehabTestState> = { ...s };
  delete rest.focus;
  return rest as Omit<RehabTestState, 'focus'>;
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('browser Back (ADR 0009)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  for (const target of TARGETS) {
    test(`AC-7: Back from ${target} returns to the station with the URL and «?input=sim» unchanged; focus on the station heading`, async ({
      page,
    }) => {
      const url = await openFresh(page);
      await enter(page, target);
      expect(page.url(), `AC-7: entering ${target} does not change the URL`).toBe(url);
      expect((await state(page)).nav.depth, `ADR 0009: ${target} is depth 1`).toBe(1);

      await page.goBack();
      await waitScreen(page, 'station', `AC-7: Back from ${target} acts as «${BACK}» → station`);
      expect(page.url(), 'AC-7: URL unchanged after Back').toBe(url);
      expect(new URL(page.url()).searchParams.get('input'), 'AC-14: «?input=sim» kept').toBe('sim');
      expect((await state(page)).nav.depth, 'ADR 0009: back on the base entry').toBe(0);
      await expectStationFocused(page, `AC-17: after Back from ${target} focus is on the station heading`);
    });
  }

  test('AC-7: Back on the station leaves the app to the previous page', async ({ page }) => {
    await openFresh(page);
    await page.goBack();
    await expect(page, 'AC-7: station Back leaves the page (previous page about:blank)').toHaveURL(
      'about:blank',
    );
  });

  test('AC-7: room → Back → station → Back leaves the app (exactly one app history entry per screen)', async ({
    page,
  }) => {
    await openFresh(page);
    await enter(page, 'room');
    await page.goBack();
    await waitScreen(page, 'station', 'AC-7: first Back → station');
    await page.goBack();
    await expect(page, 'AC-7: second Back leaves the app').toHaveURL('about:blank');
  });

  test('AC-7: in-app «Назад» leaves no extra history entry: the next Back leaves the app', async ({
    page,
  }) => {
    const url = await openFresh(page);
    for (const target of ['history', 'settings', 'room'] as const) {
      await enter(page, target);
      await button(page, BACK).click();
      await waitScreen(page, 'station', `AC-7: «${BACK}» from ${target} → station`);
      expect(page.url(), `AC-7: URL unchanged after «${BACK}» from ${target}`).toBe(url);
      await expect.poll(async () => (await state(page)).nav.depth).toBe(0);
    }
    await page.goBack();
    await expect(page, 'AC-7: Back from the station still leaves the app').toHaveURL('about:blank');
  });

  test('AC-7: reload on a screen entry boots on the station at depth 0 with the URL unchanged', async ({
    page,
  }) => {
    const url = await openFresh(page);
    await enter(page, 'history');
    await page.reload();
    await page.waitForFunction(() => window.__rehabTest?.version === 1);
    await waitScreen(page, 'station', 'ADR 0009: after reload the station is shown');
    await expect
      .poll(async () => (await state(page)).nav.depth, { message: 'ADR 0009: nav.depth is 0 after reload' })
      .toBe(0);
    expect(page.url(), 'AC-7: URL unchanged after reload').toBe(url);
    // The station is the base entry: entering a screen and pressing Back returns to it, not to a stale entry.
    await enter(page, 'settings');
    await page.goBack();
    await waitScreen(page, 'station', 'AC-7: Back after reload → station');
    expect(page.url()).toBe(url);
  });

  test(`AC-7: Back mid-task leaves the frame like «${BACK}»: interrupted, progress kept, no history`, async ({
    page,
  }) => {
    const url = await openFresh(page);
    await enter(page, 'game');
    await startAndCloseReminder(page);
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    await whenIdle(page);
    const before = await state(page);

    await page.goBack();
    await waitScreen(page, 'station', 'AC-7: Back mid-task → station');
    await whenIdle(page);
    const after = await state(page);
    expect(after.games.plata.lifecycle, 'AC-7: the task is interrupted').toBe('interrupted');
    expect(after.games.plata.historyCount, 'AC-7: no credit').toBe(before.games.plata.historyCount);
    expect(after.games.plata.level, 'AC-7: no penalty').toBe(before.games.plata.level);
    expect(after.nav.depth).toBe(0);
    expect(page.url()).toBe(url);
    await expectStationFocused(page, 'AC-17: focus on the station heading after Back mid-task');

    await openCheck(page, 'plata');
    const back = await state(page);
    expect(back.task?.taskId, 'AC-7: same task offered again').toBe(before.task?.taskId);
    expect(back.task?.level, 'AC-7: same level').toBe(before.task?.level);
    expect(back.task?.progress, 'AC-7: in-task progress kept').toEqual(before.task?.progress);
    await expect(page.locator('main').getByText(progressText(1), { exact: true })).toBeVisible();
  });

  test(`AC-8 AC-7: Back with the reset dialog open cancels it (nothing changes); a second Back acts as «${BACK}»`, async ({
    page,
  }) => {
    const url = await openFresh(page);
    // Plata at level 2 (one completed task + «Наступний рівень»), so the reset has an effect it could wrongly apply.
    await enter(page, 'game');
    await startAndCloseReminder(page);
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await waitLifecycle(page, 'completed', 'the check task completes');
    await button(page, NEXT_LEVEL).click();
    await expect.poll(async () => (await state(page)).games.plata.level).toBe(2);
    await waitLifecycle(page, 'ready', 'the level-2 task is ready');
    await whenIdle(page);

    await button(page, RESET).click();
    await expect
      .poll(async () => (await state(page)).dialog)
      .toEqual({ kind: 'reset-confirm', gameId: 'plata' });
    await expect(page.getByRole('dialog', { name: RESET_TITLE, exact: true })).toBeVisible();
    await whenIdle(page);
    const before = await state(page);

    await page.goBack();
    await expect
      .poll(async () => (await state(page)).dialog, { message: 'AC-8: Back cancels the dialog' })
      .toBeNull();
    await expect(page.locator('dialog[open]'), 'AC-8: no dialog is open after Back').toHaveCount(0);
    await whenIdle(page);
    const after = await state(page);
    expect(withoutFocus(after), 'AC-8: Back with the dialog open changes nothing else').toEqual({
      ...withoutFocus(before),
      dialog: null,
    });
    expect(after.games.plata.level, 'AC-8: the level is not reset').toBe(2);
    expect(page.url(), 'AC-7: URL unchanged').toBe(url);
    await expect(button(page, RESET), 'AC-17: focus returns to the opener').toBeFocused();

    await page.goBack();
    await waitScreen(page, 'station', `AC-7: the second Back acts as «${BACK}» → station`);
    expect((await state(page)).games.plata.level, 'AC-8: still level 2').toBe(2);
    expect(page.url()).toBe(url);
  });

  test(`AC-8 AC-7: Back with the mid-task «${REPEAT}» dialog open cancels it with the progress kept; a second Back leaves the frame`, async ({
    page,
  }) => {
    await openFresh(page);
    await enter(page, 'game');
    await startAndCloseReminder(page);
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    await button(page, REPEAT).click();
    await expect
      .poll(async () => (await state(page)).dialog)
      .toEqual({ kind: 'repeat-confirm', gameId: 'plata' });
    await expect(page.getByRole('dialog', { name: REPEAT_TITLE, exact: true })).toBeVisible();
    await whenIdle(page);
    const before = await state(page);

    await page.goBack();
    await expect.poll(async () => (await state(page)).dialog, { message: 'AC-8: Back cancels' }).toBeNull();
    await whenIdle(page);
    const after = await state(page);
    expect(after.screen, 'AC-8: the frame stays').toEqual({ name: 'game', gameId: 'plata' });
    expect(after.task, 'AC-8: same task, lifecycle and progress').toEqual(before.task);
    await expect(button(page, REPEAT), 'AC-17: focus returns to the opener').toBeFocused();

    await page.goBack();
    await waitScreen(page, 'station', `AC-7: the second Back acts as «${BACK}»`);
    await whenIdle(page);
    const left = await state(page);
    expect(left.games.plata.lifecycle, 'AC-7: interrupted, not restarted').toBe('interrupted');
    expect(left.games.plata.historyCount, 'AC-7: no credit').toBe(0);
  });
});
