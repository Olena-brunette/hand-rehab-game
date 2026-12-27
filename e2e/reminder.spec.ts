// Pain/fatigue reminder e2e (T-054; spec AC-5, AC-17, A-7; contracts/game-module.md "Reminder", "Focus restore", "Frame layout";
// plan v3 "AC traceability" rows AC-5, AC-17 and "Spec interpretation" — the reminder is a non-modal region without a Tab trap).
// Runs in test mode (`/?input=sim` on the dev server) with the test-only check module (`__rehabTest.openCheckTask()`), from a
// fresh sim start. Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import { expect, type LifecycleState, openSim, resetSim, state, test, VIEWPORTS, whenIdle } from './fixtures';

const BACK = 'Назад';
const TO_STATION = 'До станції';
const START = 'Почати';
const PAUSE = 'Пауза';
const RESET = 'Почати з першого рівня';
const RESUME = 'Продовжити';
const REMINDER_TITLE = 'Бережи руку';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';

const STACKED = { width: 390, height: 844 } as const;
/** Minimum target size for the "single large button" (constitution IV / WCAG 2.5.5 enhanced target). */
const LARGE_TARGET = 44;
/** How long the test watches that focus is not moved away from «Зрозуміло» while the reminder is open. */
const FOCUS_HOLD_MS = 600;
/** Upper bound of Shift+Tab presses from «Зрозуміло» to «Назад»: the frame has only a handful of controls. */
const MAX_TABS = 10;

type Opening = 'start' | 'pause';
const OPENINGS: readonly Opening[] = ['start', 'pause'];

/** Controls the reminder must never cover, per opening (contracts/game-module.md "Frame controls by state"). */
const GUARDED: Record<Opening, readonly string[]> = {
  start: [BACK, PAUSE],
  pause: [BACK, RESUME, RESET, TO_STATION],
};

// ---------------------------------------------------------------------------------------------------------------------
// Reaching the reminder through the player's path.

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

function reminder(page: Page): Locator {
  return page.getByRole('region', { name: REMINDER_TITLE, exact: true });
}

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
  await expect.poll(async () => (await state(page)).screen).toEqual({ name: 'game', gameId: 'plata' });
  await waitLifecycle(page, 'ready', 'a freshly opened task is ready');
}

/** «Почати» → `active` with the reminder open (AC-5: shown on start). */
async function startWithReminder(page: Page): Promise<void> {
  await openReady(page);
  await button(page, START).click();
  await waitLifecycle(page, 'active', `«${START}» starts the task`);
  await expect
    .poll(async () => (await state(page)).reminderOpen, { message: 'AC-5: the reminder opens on start' })
    .toBe(true);
}

async function closeReminder(page: Page): Promise<void> {
  await button(page, REMINDER_CLOSE).click();
  await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
}

/** From `active` with the reminder closed: one «Пауза» click → the pause screen with the reminder open (AC-5: shown on pause). */
async function pauseWithReminder(page: Page): Promise<void> {
  await button(page, PAUSE).click();
  await waitLifecycle(page, 'paused', `«${PAUSE}» pauses the task`);
  await expect
    .poll(async () => (await state(page)).reminderOpen, { message: 'AC-5: the reminder opens on pause' })
    .toBe(true);
}

async function openReminder(page: Page, opening: Opening): Promise<void> {
  await startWithReminder(page);
  if (opening === 'start') return;
  await closeReminder(page);
  await pauseWithReminder(page);
}

/** Accessible name of the focused element, as the test API reports it (contracts/rehab-test-api.md `focus`). */
async function focusedName(page: Page): Promise<string | null> {
  return (await state(page)).focus.name;
}

async function focusIsInsideReminder(page: Page): Promise<boolean> {
  return page.evaluate((title) => {
    const active = document.activeElement;
    if (active === null) return false;
    const region = active.closest('[role="region"], section');
    if (region === null) return false;
    const labelId = region.getAttribute('aria-labelledby');
    const label = labelId === null ? null : document.getElementById(labelId);
    return label?.textContent.trim() === title;
  }, REMINDER_TITLE);
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** True when the element at the centre of `target` is `target` itself (or inside it), i.e. nothing is painted over it. */
async function isUncoveredAtCentre(target: Locator): Promise<boolean> {
  return target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return hit !== null && (hit === el || el.contains(hit));
  });
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('pain/fatigue reminder (check task)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  for (const opening of OPENINGS) {
    test(`AC-5: on ${opening} the reminder is a named non-modal region with calm number-free text and a single large close button`, async ({
      page,
    }) => {
      await openReminder(page, opening);
      const region = reminder(page);
      await expect(region, `AC-5: one reminder region named «${REMINDER_TITLE}» on ${opening}`).toHaveCount(
        1,
      );
      await expect(region, 'AC-5: the reminder is visible').toBeVisible();

      // Not a dialog: no role=dialog / alertdialog, no aria-modal, no <dialog> anywhere while the reminder is open.
      await expect(page.getByRole('dialog'), 'AC-5: the reminder is not a dialog').toHaveCount(0);
      await expect(page.getByRole('alertdialog'), 'AC-5: the reminder is not an alert dialog').toHaveCount(0);
      await expect(
        page.locator('[aria-modal="true"], dialog[open]'),
        'AC-5: nothing modal is open',
      ).toHaveCount(0);
      expect((await state(page)).dialog, 'AC-5: no app dialog is open').toBeNull();

      const text = (await region.textContent()) ?? '';
      expect(text, 'AC-5: the reminder text contains no digits').not.toMatch(/\d/);
      expect(text, 'AC-5: the reminder mentions pain').toMatch(/біль/i);
      expect(text, 'AC-5: the reminder mentions fatigue').toMatch(/втом/i);
      expect(text, 'AC-5: the reminder says to stop').toMatch(/зупини/i);
      expect(text, 'AC-5: the reminder names the specialist programme').toMatch(/фахів/i);

      const buttons = region.getByRole('button');
      await expect(buttons, 'AC-5: the reminder has exactly one button').toHaveCount(1);
      await expect(buttons.first(), `AC-5: its only button is «${REMINDER_CLOSE}»`).toHaveAccessibleName(
        REMINDER_CLOSE,
      );
      await expect(
        region.locator('input, select, textarea, [role="checkbox"], [role="switch"]'),
        'AC-5: no other acknowledgement',
      ).toHaveCount(0);
      const box = await buttons.first().boundingBox();
      expect(box, 'AC-5: the close button has a box').not.toBeNull();
      expect(box?.width ?? 0, 'AC-5: the close button is large (width)').toBeGreaterThanOrEqual(LARGE_TARGET);
      expect(box?.height ?? 0, 'AC-5: the close button is large (height)').toBeGreaterThanOrEqual(
        LARGE_TARGET,
      );

      // One activation closes it, with no further acknowledgement.
      await buttons.first().click();
      await expect
        .poll(async () => (await state(page)).reminderOpen, {
          message: 'AC-5: one click closes the reminder',
        })
        .toBe(false);
      await expect(reminder(page), 'AC-5: the reminder is gone after one click').toHaveCount(0);
      await expect(page.getByRole('dialog'), 'AC-5: closing asks for nothing else').toHaveCount(0);
    });

    test(`AC-5: on ${opening} Escape also closes the reminder`, async ({ page }) => {
      await openReminder(page, opening);
      await expect(button(page, REMINDER_CLOSE)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect
        .poll(async () => (await state(page)).reminderOpen, {
          message: 'AC-5: Escape closes the reminder (contract "Reminder")',
        })
        .toBe(false);
      expect((await state(page)).screen.name, 'AC-5: Escape does not leave the game').toBe('game');
    });

    for (const vp of VIEWPORTS) {
      test(`AC-5: on ${opening} at ${vp.name} (${String(vp.width)}×${String(vp.height)}) the reminder never covers «${BACK}» or the pause controls`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await openReminder(page, opening);
        const regionBox = await reminder(page).boundingBox();
        expect(regionBox, 'AC-5: the reminder region has a box').not.toBeNull();
        if (regionBox === null) return;
        for (const name of GUARDED[opening]) {
          const control = button(page, name);
          await expect(control, `AC-5: «${name}» is present with the reminder open`).toHaveCount(1);
          await expect(control, `AC-5: «${name}» is not disabled by the reminder`).toBeEnabled();
          await expect(control, `AC-5: «${name}» is in view with the reminder open`).toBeInViewport();
          const box = await control.boundingBox();
          expect(box, `AC-5: «${name}» has a box`).not.toBeNull();
          if (box === null) continue;
          expect(
            intersects(regionBox, box),
            `AC-5: the reminder box ${JSON.stringify(regionBox)} does not intersect «${name}» ${JSON.stringify(box)}`,
          ).toBe(false);
          expect(await isUncoveredAtCentre(control), `AC-5: nothing is painted over «${name}»`).toBe(true);
        }
      });
    }

    test(`AC-17: on ${opening} focus moves to «${REMINDER_CLOSE}» and stays there while the reminder is open`, async ({
      page,
    }) => {
      await openReminder(page, opening);
      await expect(
        button(page, REMINDER_CLOSE),
        `AC-17: focus is on «${REMINDER_CLOSE}» on open`,
      ).toBeFocused();
      expect(await focusedName(page), 'AC-17: getState().focus names the close button').toBe(REMINDER_CLOSE);
      await page.waitForTimeout(FOCUS_HOLD_MS);
      await expect(
        button(page, REMINDER_CLOSE),
        'AC-17: the app does not move focus away from the reminder while it is open',
      ).toBeFocused();
    });

    test(`AC-17: on ${opening} the reminder does not trap Tab: Shift+Tab reaches «${BACK}» and Enter leaves to the station with the task interrupted`, async ({
      page,
    }) => {
      await openReminder(page, opening);
      await expect(button(page, REMINDER_CLOSE)).toBeFocused();
      const before = await state(page);

      await page.keyboard.press('Shift+Tab');
      expect(
        await focusIsInsideReminder(page),
        'AC-17: one Shift+Tab leaves the reminder (no focus trap)',
      ).toBe(false);

      let reached = (await focusedName(page)) === BACK;
      for (let i = 1; i < MAX_TABS && !reached; i++) {
        await page.keyboard.press('Shift+Tab');
        reached = (await focusedName(page)) === BACK;
      }
      expect(
        reached,
        `AC-17: Shift+Tab from «${REMINDER_CLOSE}» reaches «${BACK}» within ${String(MAX_TABS)} presses`,
      ).toBe(true);
      expect((await state(page)).reminderOpen, 'AC-17: moving focus does not close the reminder').toBe(true);

      await page.keyboard.press('Enter');
      await whenIdle(page);
      await expect
        .poll(async () => (await state(page)).screen.name, {
          message: `AC-5: Enter on «${BACK}» returns to the station`,
        })
        .toBe('station');
      const after = await state(page);
      expect(after.games.plata.lifecycle, `AC-5: the task is interrupted after «${BACK}»`).toBe(
        'interrupted',
      );
      expect(after.games.plata.historyCount, 'AC-5: leaving records no history').toBe(
        before.games.plata.historyCount,
      );
    });

    test(`AC-5: on ${opening} «${BACK}» works by click while the reminder is open`, async ({ page }) => {
      await openReminder(page, opening);
      await button(page, BACK).click();
      await whenIdle(page);
      await expect
        .poll(async () => (await state(page)).screen.name, {
          message: `AC-5: «${BACK}» returns to the station`,
        })
        .toBe('station');
      expect((await state(page)).games.plata.lifecycle, 'AC-5: the task is interrupted').toBe('interrupted');
    });
  }

  test(`AC-5: while the reminder is open on start the field is disabled and input credits nothing`, async ({
    page,
  }) => {
    await startWithReminder(page);
    await expect(button(page, STEP), `AC-5: «${STEP}» is disabled while the reminder is open`).toBeDisabled();
    await page.evaluate(() => {
      window.__rehabTest?.input({ type: 'action', name: 'step' });
    });
    await whenIdle(page);
    expect(
      (await state(page)).task?.progress.done,
      'AC-5: sim input is ignored while the reminder is open',
    ).toBe(0);
  });

  test(`AC-17: after closing the start reminder focus goes to «${STEP}»`, async ({ page }) => {
    await startWithReminder(page);
    await closeReminder(page);
    await expect(button(page, STEP), `AC-17: focus moves to the first field control «${STEP}»`).toBeFocused();
    expect(await focusedName(page)).toBe(STEP);
  });

  test(`AC-17: after closing the pause reminder focus goes to «${RESUME}»`, async ({ page }) => {
    await openReminder(page, 'pause');
    await closeReminder(page);
    await expect(button(page, RESUME), `AC-17: focus moves to «${RESUME}»`).toBeFocused();
    expect(await focusedName(page)).toBe(RESUME);
  });

  test(`AC-5: resuming from pause returns to the same task with its progress unchanged`, async ({ page }) => {
    await startWithReminder(page);
    await closeReminder(page);
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    const before = await state(page);

    await pauseWithReminder(page);
    const paused = await state(page);
    expect(paused.task?.taskId, 'AC-5: pausing keeps the task').toBe(before.task?.taskId);
    expect(paused.task?.progress, 'AC-5: pausing keeps the progress').toEqual(before.task?.progress);

    await closeReminder(page);
    await button(page, RESUME).click();
    await waitLifecycle(page, 'active', `AC-5: «${RESUME}» resumes the task`);
    const after = await state(page);
    expect(after.screen, 'AC-5: resume stays in the same game').toEqual({ name: 'game', gameId: 'plata' });
    expect(after.task?.taskId, 'AC-5: the same task resumes').toBe(before.task?.taskId);
    expect(after.task?.seed, 'AC-5: the same task seed resumes').toBe(before.task?.seed);
    expect(after.task?.level, 'AC-5: the same level resumes').toBe(before.task?.level);
    expect(after.task?.progress, 'AC-5: progress is unchanged after resume').toEqual(before.task?.progress);
    await expect(button(page, STEP), 'AC-5: the field is playable again after resume').toBeEnabled();
  });
});
