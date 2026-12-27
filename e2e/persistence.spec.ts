// Persistence across reload e2e (T-074; spec AC-9, Edge cases "Closing the tab or reload during a task"; data-model.md;
// plan v3 "AC traceability" row AC-9). Runs in test mode (`/?input=sim` on the dev server, sim DB) from a fresh sim start.
// Saves are awaited with `__rehabTest.whenIdle()` before each reload, so the test checks restoring, not write timing.
// Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import {
  expect,
  type GameId,
  openSim,
  type RehabTestState,
  resetSim,
  state,
  test,
  whenIdle,
} from './fixtures';

const FRAME_START = 'Почати';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';
const TO_STATION = 'До станції';
const NEXT_LEVEL = 'Наступний рівень';
const REPAIR_ONE = 'Відновлено 1 рівень станції';
const levelText = (level: number): string => `Рівень ${String(level)}`;

const ROOM_NAMES: Record<GameId, string> = {
  plata: 'Плата',
  pult: 'Пульт керування',
  energokontakty: 'Енергоконтакти',
  manipuliator: 'Маніпулятор',
  vantazhnyi: 'Вантажний відсік',
};

type TaskSnapshot = NonNullable<RehabTestState['task']>;

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

function roomControl(page: Page, gameId: GameId): Locator {
  return page.locator('main').locator('button, a[href]').filter({ hasText: ROOM_NAMES[gameId] });
}

async function openFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

async function openTask(page: Page, gameId: GameId): Promise<void> {
  await page.evaluate((id) => {
    window.__rehabTest?.openCheckTask(id);
  }, gameId);
  await expect
    .poll(async () => (await state(page)).screen, { message: `check task opens in ${gameId}` })
    .toEqual({ name: 'game', gameId });
}

async function startTask(page: Page): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('ready');
  await button(page, FRAME_START).click();
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('active');
  if ((await state(page)).reminderOpen) {
    await button(page, REMINDER_CLOSE).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

async function steps(page: Page, count: number): Promise<void> {
  const from = (await state(page)).task?.progress.done ?? 0;
  for (let i = from + 1; i <= from + count; i++) {
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(i);
  }
}

async function completeTask(page: Page): Promise<void> {
  const task = (await state(page)).task;
  if (task === null) throw new Error('[rehab] e2e: no task to complete');
  await steps(page, task.progress.total - task.progress.done);
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
}

async function toStation(page: Page): Promise<void> {
  await button(page, TO_STATION).click();
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

async function currentTask(page: Page): Promise<TaskSnapshot> {
  const task = (await state(page)).task;
  if (task === null) throw new Error('[rehab] e2e: no task in the frame');
  return task;
}

/** Reloads the page (same `?input=sim` URL) and waits until the test API is installed again. */
async function reload(page: Page): Promise<void> {
  await whenIdle(page);
  await page.reload();
  await page.waitForFunction(() => window.__rehabTest?.version === 1);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

/** The task identity and in-task progress that AC-9 requires to be restored. */
function identity(
  task: TaskSnapshot,
): Pick<TaskSnapshot, 'gameId' | 'taskId' | 'level' | 'seed' | 'progress'> {
  return {
    gameId: task.gameId,
    taskId: task.taskId,
    level: task.level,
    seed: task.seed,
    progress: task.progress,
  };
}

/**
 * Pult: completes level 1, moves to level 2 and leaves its task after one step (history 1).
 * Plata: leaves its level-1 task after two steps (history 0). Returns both task snapshots taken in the frame.
 */
async function playTwoGames(page: Page): Promise<{ pult: TaskSnapshot; plata: TaskSnapshot }> {
  await openTask(page, 'pult');
  await startTask(page);
  await completeTask(page);
  await button(page, NEXT_LEVEL).click();
  await expect.poll(async () => (await state(page)).task?.level).toBe(2);
  await startTask(page);
  await steps(page, 1);
  const pult = await currentTask(page);
  await toStation(page);

  await openTask(page, 'plata');
  await startTask(page);
  await steps(page, 2);
  const plata = await currentTask(page);
  await toStation(page);

  return { pult, plata };
}

test.describe('saved progress survives reload', () => {
  test('AC-9: after reload each game keeps its own level, active task, seed, progress and history count', async ({
    page,
  }) => {
    await openFreshStation(page);
    const before = await playTwoGames(page);
    expect(before.pult.level, 'precondition: Пульт is at level 2').toBe(2);
    expect(before.plata.level, 'precondition: Плата is at level 1').toBe(1);
    const gamesBefore = (await state(page)).games;
    expect(gamesBefore.pult.historyCount, 'precondition: Пульт has one completed task').toBe(1);
    expect(gamesBefore.plata.historyCount, 'precondition: Плата has no completed task').toBe(0);

    await reload(page);

    const after = await state(page);
    expect(after.storage.db, 'AC-9: test mode uses the sim database').toBe('kosmichna-maisternia-sim');
    for (const id of Object.keys(ROOM_NAMES) as GameId[]) {
      expect(after.games[id].level, `AC-9: ${id} level is restored after reload`).toBe(gamesBefore[id].level);
      expect(after.games[id].historyCount, `AC-9: ${id} history count is restored after reload`).toBe(
        gamesBefore[id].historyCount,
      );
    }

    for (const id of ['pult', 'plata'] as const) {
      await openTask(page, id);
      const restored = await currentTask(page);
      expect(
        identity(restored),
        `AC-9: ${id} active task (taskId, level, seed, progress) is restored`,
      ).toEqual(identity(before[id]));
      await toStation(page);
    }
  });

  test('AC-9: after reload the station shows the same levels and repair progress as before', async ({
    page,
  }) => {
    await openFreshStation(page);
    await playTwoGames(page);

    const main = page.locator('main');
    await expect(roomControl(page, 'pult'), 'precondition: Пульт shows level 2').toContainText(levelText(2));
    await expect(main, 'precondition: repair text after one completed level').toContainText(REPAIR_ONE);
    const repairBefore = (await state(page)).repair;
    const roomTextsBefore: string[] = [];
    for (const id of Object.keys(ROOM_NAMES) as GameId[]) {
      roomTextsBefore.push(await roomControl(page, id).innerText());
    }

    await reload(page);

    await expect(roomControl(page, 'pult'), 'AC-9: Пульт still shows «Рівень 2» after reload').toContainText(
      levelText(2),
    );
    await expect(roomControl(page, 'plata'), 'AC-9: Плата still shows «Рівень 1» after reload').toContainText(
      levelText(1),
    );
    await expect(main, 'AC-9: repair progress text is the same after reload').toContainText(REPAIR_ONE);
    const ids = Object.keys(ROOM_NAMES) as GameId[];
    for (const [i, id] of ids.entries()) {
      // Captured with innerText above, so compare innerText too (textContent drops the line breaks).
      await expect(
        roomControl(page, id),
        `AC-9: room «${ROOM_NAMES[id]}» shows the same text after reload`,
      ).toHaveText(roomTextsBefore[i] ?? '', { useInnerText: true });
    }
    expect((await state(page)).repair, 'AC-9: repair progress in the test API is the same').toEqual(
      repairBefore,
    );
  });

  test('AC-9: reload during an active task restores the same task with its in-task progress', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);
    await steps(page, 2);
    const before = await currentTask(page);

    // Reload straight from the frame, without leaving the task first (Edge cases: reload during a task).
    await reload(page);

    await openTask(page, 'plata');
    const restored = await currentTask(page);
    expect(identity(restored), 'AC-9: the same task with its progress is restored after reload').toEqual(
      identity(before),
    );
    expect(restored.lifecycle, 'AC-9: the restored task is not shown as completed').not.toBe('completed');
  });
});
