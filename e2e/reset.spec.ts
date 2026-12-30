// Reset-to-level-1 confirmation dialog e2e (T-056; spec AC-8, AC-17, AC-4; contracts/game-module.md "Lifecycle state machine"
// rows RESET_REQUEST / DIALOG_CANCEL / RESET_CONFIRMED, "Focus restore"; plan v3 "Key mechanisms" → Dialogs, "AC traceability" rows
// AC-8, AC-17). Browser Back with a dialog open belongs to T-060 (e2e/nav-history) and is not covered here.
// Runs in test mode (`/?input=sim` on the dev server) with the test-only check module (`__rehabTest.openCheckTask()`), from a
// fresh sim start. Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import {
  expect,
  type GameId,
  type LifecycleState,
  openSim,
  pauseBeforeConfirm,
  type RehabTestState,
  resetSim,
  state,
  test,
  whenIdle,
} from './fixtures';

const TO_STATION = 'До станції';
const START = 'Почати';
const PAUSE = 'Пауза';
const NEXT_LEVEL = 'Наступний рівень';
const RESET = 'Почати з першого рівня';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';
const GAME_NAME = 'Плата';
const RESET_TITLE = 'Почати з першого рівня?';
const RESET_TEXT = `Гра «${GAME_NAME}» почнеться з рівня 1. Історія залишиться збереженою.`;
const RESET_CONFIRM = 'Скинути рівень';
const RESET_CANCEL = 'Не скидати';
const levelText = (level: number): string => `Рівень ${String(level)}`;

const STACKED = { width: 390, height: 844 } as const;
/** Tab presses that must all keep focus inside the open dialog (plan "AC traceability" AC-17). */
const TABS = 10;

// ---------------------------------------------------------------------------------------------------------------------
// Reaching the starting point through the player's path.

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

function resetDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: RESET_TITLE, exact: true });
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

async function openTask(page: Page, gameId: GameId): Promise<void> {
  await page.evaluate((id) => {
    window.__rehabTest?.openCheckTask(id);
  }, gameId);
  await expect.poll(async () => (await state(page)).screen).toEqual({ name: 'game', gameId });
}

async function startAndCloseReminder(page: Page): Promise<void> {
  await button(page, START).click();
  await waitLifecycle(page, 'active', `«${START}» starts the task`);
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

/** Completes the check task of `gameId` and takes «Наступний рівень»: the game ends `ready` at level 2 with one history entry. */
async function levelUp(page: Page, gameId: GameId): Promise<void> {
  await openTask(page, gameId);
  await waitLifecycle(page, 'ready', `${gameId}: a fresh task is ready`);
  await startAndCloseReminder(page);
  await page.evaluate(() => {
    window.__rehabTest?.completeTask();
  });
  await waitLifecycle(page, 'completed', `${gameId}: the check task completes`);
  await button(page, NEXT_LEVEL).click();
  await expect.poll(async () => (await state(page)).games[gameId].level).toBe(2);
  await waitLifecycle(page, 'ready', `${gameId}: the level-2 task is ready`);
  await whenIdle(page);
}

/** Fresh sim start; `pult` and `plata` both at level 2 with one history entry each; the Плата frame is open in `ready`. */
async function setup(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
  await levelUp(page, 'pult');
  await button(page, TO_STATION).click();
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
  await levelUp(page, 'plata');
  await expect(page.locator('main').getByText(levelText(2), { exact: true })).toBeVisible();
}

/** Opens the reset dialog with one click on «Почати з першого рівня». */
async function openResetDialog(page: Page): Promise<void> {
  await button(page, RESET).click();
  await expect
    .poll(async () => (await state(page)).dialog, { message: 'AC-8: the reset dialog is requested' })
    .toEqual({ kind: 'reset-confirm', gameId: 'plata' });
  await expect(resetDialog(page), `AC-8: a dialog named «${RESET_TITLE}» is shown`).toBeVisible();
}

/** The state without the focus field (focus legitimately moves into and out of the dialog). */
function withoutFocus(s: RehabTestState): Omit<RehabTestState, 'focus'> {
  const rest: Partial<RehabTestState> = { ...s };
  delete rest.focus;
  return rest as Omit<RehabTestState, 'focus'>;
}

async function focusInsideOpenDialog(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    const active = document.activeElement;
    return dialog !== null && active !== null && active !== document.body && dialog.contains(active);
  });
}

// ---------------------------------------------------------------------------------------------------------------------

type CancelPath = 'cancel button' | 'Escape' | 'backdrop click' | 'dialog.close() without a value';
const CANCEL_PATHS: readonly CancelPath[] = [
  'cancel button',
  'Escape',
  'backdrop click',
  'dialog.close() without a value',
];

async function cancelVia(page: Page, path: CancelPath): Promise<void> {
  const dialog = resetDialog(page);
  switch (path) {
    case 'cancel button':
      await dialog.getByRole('button', { name: RESET_CANCEL, exact: true }).click();
      return;
    case 'Escape':
      await page.keyboard.press('Escape');
      return;
    case 'backdrop click': {
      const box = await dialog.boundingBox();
      expect(box, 'AC-8: the dialog has a box').not.toBeNull();
      // The top-left corner of the viewport is outside the dialog box (it keeps ≥ 1rem margins), i.e. on the backdrop.
      if (box !== null) expect(box.x > 4 && box.y > 4, 'AC-8: (2, 2) is outside the dialog box').toBe(true);
      await page.mouse.click(2, 2);
      return;
    }
    case 'dialog.close() without a value':
      await page.evaluate(() => {
        const el = document.querySelector('dialog[open]');
        if (!(el instanceof HTMLDialogElement)) throw new Error('[rehab] e2e: no open <dialog>');
        el.close();
      });
      return;
  }
}

test.describe('reset to level 1 (check task in Плата)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  test(`AC-8: «${RESET}» opens a modal dialog that names the game, says the level becomes 1 and history is kept, with verb labels`, async ({
    page,
  }) => {
    await setup(page);
    await openResetDialog(page);
    const dialog = resetDialog(page);
    await expect(dialog, 'AC-8: exactly one reset dialog').toHaveCount(1);
    await expect(page.locator('dialog[open]'), 'AC-8: it is an open native modal <dialog>').toHaveCount(1);
    expect(
      await page.evaluate(() => document.querySelector('dialog[open]')?.matches(':modal') ?? false),
      'AC-8: the dialog is modal (showModal)',
    ).toBe(true);
    await expect(dialog, 'AC-8: the dialog names the game, level 1 and kept history').toContainText(
      RESET_TEXT,
    );
    const buttons = dialog.getByRole('button');
    await expect(
      dialog.getByRole('button', { name: RESET_CONFIRM, exact: true }),
      `AC-8: verb-labelled confirm «${RESET_CONFIRM}»`,
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: RESET_CANCEL, exact: true }),
      `AC-8: verb-labelled cancel «${RESET_CANCEL}»`,
    ).toBeVisible();
    await expect(buttons, 'AC-8: the dialog offers only confirm and cancel').toHaveCount(2);
  });

  test(`AC-8 AC-17: on open focus is on «${RESET_CANCEL}»`, async ({ page }) => {
    await setup(page);
    await openResetDialog(page);
    await expect(
      resetDialog(page).getByRole('button', { name: RESET_CANCEL, exact: true }),
      `AC-8: initial focus on «${RESET_CANCEL}»`,
    ).toBeFocused();
    const s = await state(page);
    expect(s.focus.name, 'AC-17: getState().focus names the cancel button').toBe(RESET_CANCEL);
  });

  for (const path of CANCEL_PATHS) {
    test(`AC-8: ${path} cancels the reset: the dialog closes and getState() is unchanged`, async ({
      page,
    }) => {
      await setup(page);
      const before = await state(page);
      await openResetDialog(page);
      await cancelVia(page, path);
      await expect
        .poll(async () => (await state(page)).dialog, { message: `AC-8: ${path} closes the dialog` })
        .toBeNull();
      await expect(page.locator('dialog[open]'), `AC-8: no dialog is open after ${path}`).toHaveCount(0);
      await whenIdle(page);
      const after = await state(page);
      expect(withoutFocus(after), `AC-8: ${path} changes nothing`).toEqual(withoutFocus(before));
      expect(after.games.plata.level, 'AC-8: the level stays 2').toBe(2);
    });

    test(`AC-17: after ${path} focus returns to «${RESET}»`, async ({ page }) => {
      await setup(page);
      await openResetDialog(page);
      await cancelVia(page, path);
      await expect.poll(async () => (await state(page)).dialog).toBeNull();
      await expect(button(page, RESET), `AC-17: focus is back on the opener «${RESET}»`).toBeFocused();
      expect((await state(page)).focus.name, 'AC-17: getState().focus names the opener').toBe(RESET);
    });
  }

  test(`AC-17: ${String(TABS)} Tab presses and ${String(TABS)} Shift+Tab presses keep focus inside the dialog`, async ({
    page,
  }) => {
    await setup(page);
    await openResetDialog(page);
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 1; i <= TABS; i++) {
        await page.keyboard.press(key);
        expect(
          await focusInsideOpenDialog(page),
          `AC-17: focus is still inside the dialog after ${key} ×${String(i)}`,
        ).toBe(true);
      }
    }
    expect((await state(page)).dialog, 'AC-17: tabbing does not close the dialog').toEqual({
      kind: 'reset-confirm',
      gameId: 'plata',
    });
  });

  test(`AC-8: confirm resets only Плата to level 1 with a new task variant; history, repair and other games unchanged`, async ({
    page,
  }) => {
    await setup(page);
    const before = await state(page);
    await openResetDialog(page);
    await pauseBeforeConfirm(page);
    await resetDialog(page).getByRole('button', { name: RESET_CONFIRM, exact: true }).click();
    await expect
      .poll(async () => (await state(page)).games.plata.level, { message: 'AC-8: Плата is back at level 1' })
      .toBe(1);
    await whenIdle(page);
    const after = await state(page);
    expect(after.dialog, 'AC-8: the dialog closes on confirm').toBeNull();
    await expect(page.locator('dialog[open]'), 'AC-8: no dialog is open after confirm').toHaveCount(0);
    expect(after.screen, 'AC-8: the player stays in the Плата frame').toEqual({
      name: 'game',
      gameId: 'plata',
    });
    expect(after.task?.level, 'AC-8: the task is at level 1').toBe(1);
    expect(after.task?.lifecycle, 'AC-8: the new task is ready').toBe('ready');
    expect(after.task?.taskId, 'AC-8: a new task').not.toBe(before.task?.taskId);
    expect(after.task?.seed, 'AC-8: a new task variant (seed)').not.toBe(before.task?.seed);
    expect(after.games.plata.historyCount, 'AC-8: Плата history is kept').toBe(
      before.games.plata.historyCount,
    );
    expect(after.repair, 'AC-8: station repair progress is unchanged').toEqual(before.repair);
    for (const id of ['pult', 'energokontakty', 'manipuliator', 'vantazhnyi'] as const) {
      expect(after.games[id], `AC-8: ${id} is unchanged`).toEqual(before.games[id]);
    }
    expect(after.games.pult.level, 'AC-8: Пульт керування stays at level 2').toBe(2);
    await expect(
      page.locator('main').getByText(levelText(1), { exact: true }),
      'AC-8: the player sees level 1',
    ).toBeVisible();
    await expect(button(page, RESET), `AC-17: focus returns to the opener «${RESET}»`).toBeFocused();
  });

  test(`AC-8: confirm activated twice in a row has exactly one effect`, async ({ page }) => {
    await setup(page);
    const before = await state(page);
    await openResetDialog(page);
    const clicked = await page.evaluate((label) => {
      const dialog = document.querySelector('dialog[open]');
      const el = [...(dialog?.querySelectorAll('button') ?? [])].find(
        (b) => (b.getAttribute('aria-label') ?? b.textContent).trim() === label,
      );
      if (el === undefined) return false;
      el.click();
      el.click();
      return true;
    }, RESET_CONFIRM);
    expect(clicked, `AC-8: «${RESET_CONFIRM}» is in the open dialog`).toBe(true);
    await whenIdle(page);
    await expect.poll(async () => (await state(page)).games.plata.level).toBe(1);
    const after = await state(page);
    expect(after.dialog, 'AC-8: the dialog is closed').toBeNull();
    expect(after.task?.level, 'AC-8: level 1 exactly').toBe(1);
    expect(after.task?.lifecycle, 'AC-8: the new task is ready (nothing else was triggered)').toBe('ready');
    expect(after.task?.seed, 'AC-8: a new task variant').not.toBe(before.task?.seed);
    expect(after.games.plata.historyCount, 'AC-8: history kept').toBe(before.games.plata.historyCount);
    expect(after.repair, 'AC-8: repair unchanged').toEqual(before.repair);
    expect(after.games.pult, 'AC-8: other games unchanged').toEqual(before.games.pult);
    // A second effect would replace the task again later; the state must be stable.
    await page.waitForTimeout(300);
    await whenIdle(page);
    expect(withoutFocus(await state(page)), 'AC-8: no delayed second reset').toEqual(withoutFocus(after));
  });

  test(`AC-8: mid-task reset cancelled keeps the in-task progress; confirmed resets to level 1 with history kept`, async ({
    page,
  }) => {
    await setup(page);
    await startAndCloseReminder(page);
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    await whenIdle(page);
    const before = await state(page);

    await openResetDialog(page);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).dialog).toBeNull();
    await whenIdle(page);
    const cancelled = await state(page);
    expect(cancelled.task, 'AC-8: cancel keeps the active task and its progress').toEqual(before.task);
    await expect(button(page, PAUSE), 'AC-8: the task is still in progress').toBeVisible();

    await openResetDialog(page);
    await pauseBeforeConfirm(page);
    await resetDialog(page).getByRole('button', { name: RESET_CONFIRM, exact: true }).click();
    await expect.poll(async () => (await state(page)).games.plata.level).toBe(1);
    await whenIdle(page);
    const after = await state(page);
    expect(after.task?.lifecycle, 'AC-8: confirm gives a fresh ready task').toBe('ready');
    expect(after.task?.progress.done, 'AC-8: in-task progress starts again').toBe(0);
    expect(after.games.plata.historyCount, 'AC-8: history kept').toBe(before.games.plata.historyCount);
    expect(after.games.pult, 'AC-8: other games unchanged').toEqual(before.games.pult);
  });
});
