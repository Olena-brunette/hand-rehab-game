// No dead-looking button before the task starts, and a line that says which button to press (T-917; spec AC-4, AC-5, AC-6, AC-13,
// AC-17; contracts/game-module.md "Frame controls by state", "Focus restore"). Found by the owner on a real iPhone: the disabled
// «Зробити крок» looked like a broken game. A field shows no control that looks pressable while it cannot act; `ready` and
// `interrupted` show one calm line that names the button to press. How the line fits on phones: e2e/layout.spec.ts.
import type { Locator, Page } from '@playwright/test';

import { enterState, expect, type LifecycleState, setViewport, state, test, UI } from './fixtures';

/** Strings of src/i18n/uk.ts, copied so the test checks what the player reads. */
const TASK_TEXT = 'Тестове завдання: зроби 3 кроки';
const INTERRUPTED = 'Завдання чекає на тебе. Можна продовжити з того самого місця.';
const COMPLETED = 'Чудова робота! Завдання виконано.';

const PHONE_PORTRAIT = { width: 390, height: 844 } as const;

interface Hint {
  readonly text: string;
  readonly button: string;
}
const START_HINT: Hint = { text: UI.startHint, button: UI.start };
const CONTINUE_HINT: Hint = { text: UI.continueHint, button: UI.resume };

/** Every lifecycle state of the frame, with and without the reminder. `step` = the field can act. */
const FRAMES: readonly { id: string; step: boolean; hint: Hint | null }[] = [
  { id: 'game-ready', step: false, hint: START_HINT },
  { id: 'game-active-reminder', step: false, hint: null },
  { id: 'game-active', step: true, hint: null },
  { id: 'pause-reminder', step: false, hint: null },
  { id: 'pause', step: false, hint: null },
  { id: 'game-interrupted', step: false, hint: CONTINUE_HINT },
  { id: 'game-completed', step: false, hint: null },
];

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

function line(page: Page, hint: Hint): Locator {
  return page.locator('main').getByText(hint.text, { exact: true });
}

/** A real press: a tap in the touch project, a mouse click in the desktop ones. */
async function pressReal(page: Page, name: string): Promise<void> {
  if (test.info().project.use.hasTouch === true) await button(page, name).tap();
  else await button(page, name).click();
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState): Promise<void> {
  await expect
    .poll(async () => (await state(page)).task?.lifecycle ?? null, { message: `the task is ${lifecycle}` })
    .toBe(lifecycle);
}

/** Shown controls of the frame that are disabled, natively or for assistive technology. */
async function shownDisabledControls(page: Page): Promise<string[]> {
  return page
    .locator('main')
    .locator('button, a[href], input, select, textarea, [role=button], [role=switch]')
    .evaluateAll((els) =>
      els
        .filter(
          (el) =>
            el.getClientRects().length > 0 &&
            getComputedStyle(el).visibility !== 'hidden' &&
            (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true'),
        )
        .map((el) => (el.getAttribute('aria-label') ?? el.textContent).trim()),
    );
}

test.describe('T-917: the frame shows only controls that act, and says which one starts the task', () => {
  for (const { id, step, hint } of FRAMES)
    test(`AC-4 AC-13: ${id}: no disabled control, ${step ? '' : 'no '}«${UI.step}», ${hint === null ? 'no start line' : `the line names «${hint.button}»`}`, async ({
      page,
    }) => {
      await enterState(page, id);
      // Soft: one run reports everything that is wrong in this state.
      expect.soft(await shownDisabledControls(page), `AC-4: disabled controls shown in "${id}"`).toEqual([]);
      await expect
        .soft(button(page, UI.step), `AC-4: «${UI.step}» is shown in "${id}" only if it can act`)
        .toHaveCount(step ? 1 : 0);
      for (const h of [START_HINT, CONTINUE_HINT])
        await expect.soft(line(page, h), `AC-4: «${h.text}» in "${id}"`).toHaveCount(h === hint ? 1 : 0);
      if (step) await expect(button(page, UI.step), `AC-4: «${UI.step}» can act`).toBeEnabled();
      if (hint === null) return;
      await expect(line(page, hint), 'AC-4: the line is visible').toBeVisible();
      await expect(button(page, hint.button), `AC-4: the named «${hint.button}» is visible`).toBeVisible();
      await expect(button(page, hint.button), `AC-4: the named «${hint.button}» can act`).toBeEnabled();
    });

  for (const { id, hint, done } of [
    { id: 'game-ready', hint: START_HINT, done: 0 },
    { id: 'game-interrupted', hint: CONTINUE_HINT, done: 1 },
  ])
    test(`AC-4 AC-5 AC-6 AC-17: ${id}: pressing the named «${hint.button}» leads to a focused «${UI.step}» and the task is completed by real presses`, async ({
      page,
    }) => {
      await enterState(page, id);
      await expect(line(page, hint), 'AC-4: the line says which button to press').toBeVisible();

      await pressReal(page, hint.button);
      await waitLifecycle(page, 'active');
      await expect
        .poll(async () => (await state(page)).reminderOpen, { message: 'AC-5: the reminder opens' })
        .toBe(true);
      await expect(button(page, UI.reminderClose), 'AC-17: focus is on the reminder button').toBeFocused();
      await expect(line(page, hint), 'AC-4: the line is gone once the task has started').toHaveCount(0);
      await expect(button(page, UI.step), `AC-4: no «${UI.step}» behind the reminder`).toHaveCount(0);

      await pressReal(page, UI.reminderClose);
      const step = button(page, UI.step);
      await expect(step, `AC-17: focus moves to «${UI.step}»`).toBeFocused();
      await expect(step, `AC-4: «${UI.step}» can act`).toBeEnabled();
      await expect(line(page, hint), 'AC-4: no line in the active task').toHaveCount(0);

      for (let n = done + 1; n <= 3; n++) {
        await pressReal(page, UI.step);
        await expect
          .poll(async () => (await state(page)).task?.progress.done, {
            message: `AC-4: press ${String(n - done)} is credited`,
          })
          .toBe(n);
      }
      await waitLifecycle(page, 'completed');
      await expect(page.getByText(COMPLETED, { exact: true }), 'AC-6: the praise is shown').toBeVisible();
      await expect(step, `AC-4: no «${UI.step}» once completed`).toHaveCount(0);
      await expect(line(page, hint), 'AC-4: no line once completed').toHaveCount(0);
    });

  // The frame's DOM has all its controls before the scrolling middle, so in reading order the line can follow the task text but not
  // precede the button; on a phone in portrait it is seen between the two.
  for (const { id, hint, status } of [
    { id: 'game-ready', hint: START_HINT, status: 'Готово: 0 з 3' },
    { id: 'game-interrupted', hint: CONTINUE_HINT, status: `Готово: 1 з 3${INTERRUPTED}` },
  ])
    test(`AC-13: ${id}: the line is plain text after the task text and is not part of a live region`, async ({
      page,
    }) => {
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, id);
      const text = line(page, hint);
      await expect(text, 'AC-13: the line is shown once').toHaveCount(1);
      const task = page.locator('main').getByText(TASK_TEXT, { exact: true });
      const taskNode = await task.elementHandle();
      const facts = await text.evaluate((el, before) => {
        const follows = (before.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        return {
          afterTaskText: follows,
          live: el.closest('[role=status], [role=alert], [role=log], [aria-live]') !== null,
          insideControl: el.closest('button, a, [role=button], [tabindex]') !== null,
          hiddenFromScreenReader: el.closest('[aria-hidden=true]') !== null,
        };
      }, taskNode);
      expect(facts, 'AC-13: plain text, read after the task text, announced by nothing').toEqual({
        afterTaskText: true,
        live: false,
        insideControl: false,
        hiddenFromScreenReader: false,
      });
      await expect(
        page.getByRole('status').filter({ hasText: 'Готово:' }),
        'AC-13: the status region says what it said before, once',
      ).toHaveText(status);

      const taskBox = await task.boundingBox();
      const lineBox = await text.boundingBox();
      const buttonBox = await button(page, hint.button).boundingBox();
      if (taskBox === null || lineBox === null || buttonBox === null)
        throw new Error('[rehab] e2e: the task text, the line or the button has no box');
      expect(lineBox.y, 'AC-4: the line is below the task text').toBeGreaterThanOrEqual(
        taskBox.y + taskBox.height - 1,
      );
      expect(lineBox.y + lineBox.height, `AC-4: the line is above «${hint.button}»`).toBeLessThanOrEqual(
        buttonBox.y + 1,
      );
    });
});
