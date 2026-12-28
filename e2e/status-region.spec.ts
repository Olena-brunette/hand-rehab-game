// Status messages of the game frame (T-907; spec AC-6, AC-13; WCAG 2.2 AA 4.1.3 "Status Messages").
// Progress, completion and interruption texts live in one `role="status"` region that exists from frame open and is never
// remounted: assistive technology announces changes inside a known live region, not a region that appears with its text.
// The region is found once by its progress text and then pinned as a DOM node, so the other status regions of the page (the
// test-mode marker, the notices) cannot satisfy an assertion. No viewport is set: the desktop projects show the two-column frame
// and webkit-touch the stacked one, so both layouts are checked. axe on ready/active/paused/completed: e2e/a11y.spec.ts.
import type { ElementHandle, Page } from '@playwright/test';

import {
  enterState,
  expect,
  expectNoAxeViolations,
  type LifecycleState,
  state,
  test,
  UI,
  whenIdle,
} from './fixtures';

/** Strings of src/i18n/uk.ts, copied so the test checks what the player hears. */
const COMPLETED = 'Чудова робота! Завдання виконано.';
const INTERRUPTED = 'Завдання чекає на тебе. Можна продовжити з того самого місця.';
const progressText = (done: number, total = 3): string => `Готово: ${String(done)} з ${String(total)}`;

type StatusNode = ElementHandle<HTMLElement | SVGElement>;

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState): Promise<void> {
  await expect
    .poll(async () => (await state(page)).task?.lifecycle ?? null, { message: `the task is ${lifecycle}` })
    .toBe(lifecycle);
}

/** Finds the frame's status region by its progress text and pins the DOM node. */
async function pinStatus(page: Page, progress: string): Promise<StatusNode> {
  const region = page.getByRole('status').filter({ hasText: progress });
  await expect(region, `AC-6 AC-13: one role="status" region contains «${progress}»`).toHaveCount(1);
  await expect(
    region.locator('button, h1, h2'),
    'AC-13: the status region holds only status text, not the whole frame',
  ).toHaveCount(0);
  return region.elementHandle();
}

/** The pinned node is still an exposed status region of the page and now contains `text`. */
async function expectStatus(page: Page, node: StatusNode, text: string, when: string): Promise<void> {
  await expect
    .poll(
      async () =>
        page
          .getByRole('status')
          .evaluateAll(
            (els, pinned) => (els.some((el) => el === pinned) ? pinned.textContent : 'region was remounted'),
            node,
          ),
      { message: `AC-6 AC-13: ${when}, the same status region contains «${text}»` },
    )
    .toContain(text);
}

/** «Почати» / «Продовжити» → active, with the reminder closed if it opened (AC-5). */
async function activate(page: Page, name: string): Promise<void> {
  await button(page, name).click();
  await waitLifecycle(page, 'active');
  if ((await state(page)).reminderOpen) {
    await button(page, UI.reminderClose).click();
    await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
  }
}

test.describe('T-907: the game frame announces its status messages', () => {
  test('AC-6 AC-13: one status region, mounted from frame open, carries progress, completion and the next task', async ({
    page,
  }) => {
    await enterState(page, 'game-ready');
    const status = await pinStatus(page, progressText(0));

    await activate(page, UI.start);
    await expectStatus(page, status, progressText(0), 'after the start');
    for (const done of [1, 2]) {
      await button(page, UI.step).click();
      await expectStatus(page, status, progressText(done), `after step ${String(done)}`);
    }
    await button(page, UI.step).click();
    await waitLifecycle(page, 'completed');
    await expectStatus(page, status, COMPLETED, 'on completion');

    await button(page, UI.nextLevel).click();
    await waitLifecycle(page, 'ready');
    await expectStatus(page, status, progressText(0), 'on the next level');
    expect(await status.textContent(), 'AC-6: the finished task is no longer reported').not.toContain(
      COMPLETED,
    );
  });

  test('AC-6 AC-13: the status region stays mounted through the pause screen', async ({ page }) => {
    await enterState(page, 'game-active');
    const status = await pinStatus(page, progressText(0));
    await button(page, UI.step).click();
    await expectStatus(page, status, progressText(1), 'after step 1');

    await button(page, UI.pause).click();
    await waitLifecycle(page, 'paused');
    await expectStatus(page, status, progressText(1), 'on the pause screen');

    await activate(page, UI.resume);
    await expectStatus(page, status, progressText(1), 'after the resume');
    await button(page, UI.step).click();
    await expectStatus(page, status, progressText(2), 'after step 2');
  });

  test('AC-6 AC-13: returning to an interrupted task shows its text in the status region; axe is clean', async ({
    page,
  }) => {
    await enterState(page, 'game-active');
    await button(page, UI.step).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    await button(page, UI.toStation).click();
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    await whenIdle(page);
    // The interrupted text is shown when the player comes back: leaving the frame is what interrupts a task (AC-7).
    await page.evaluate(() => {
      window.__rehabTest?.openCheckTask('plata');
    });
    await waitLifecycle(page, 'interrupted');

    const status = await pinStatus(page, progressText(1));
    await expectStatus(page, status, INTERRUPTED, 'on the interrupted task');
    await expectNoAxeViolations(page, 'game-interrupted');

    await activate(page, UI.resume);
    await expectStatus(page, status, progressText(1), 'after continuing');
    expect(await status.textContent(), 'AC-6: the interruption is no longer reported').not.toContain(
      INTERRUPTED,
    );
  });
});
