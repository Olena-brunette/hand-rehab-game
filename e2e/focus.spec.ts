// Focus after navigation e2e (T-105; spec AC-17; plan v3 "Focus manager", "AC traceability" row AC-17;
// contracts/game-module.md "Focus restore"; docs/adr/0009-browser-back-history-entries.md).
// After every screen change, in-app and by the real browser Back (`page.goBack()`), `getState().focus` names the new screen's
// heading (room: «Назад», AC-3 names that initial focus). The restore fallback to the screen `h1` is exercised where the opener and
// the field control are both gone. Every icon-only control (no visible text) is found by role + accessible name, and axe
// `button-name` / `link-name` report 0 violations in every state of S. Dialog and reminder focus are covered by frame.spec.ts,
// reset.spec.ts and reminder.spec.ts. Runs in test mode (`/?input=sim` on the dev server) from a fresh sim start.
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';

import {
  enterState,
  expect,
  type LifecycleState,
  openSim,
  pauseBeforeConfirm,
  type RehabTestState,
  resetSim,
  ROOM_NAMES,
  type ScreenName,
  state,
  STATE_SET,
  test,
  UI,
} from './fixtures';

const TITLE = 'Космічна майстерня';
const MODE_NAME = 'Перевірочне завдання';
const CHECK_ENTRY = 'Перевірочне завдання (тестовий режим)';
const REPEAT_CONFIRM = 'Почати знову';

const STACKED = { width: 390, height: 844 } as const;

type Focus = RehabTestState['focus'];
const heading = (name: string): Focus => ({ role: 'heading', name });
const buttonFocus = (name: string): Focus => ({ role: 'button', name });

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

/** A station entry (button or link) in `main`. */
function mainControl(page: Page, name: string): Locator {
  return page
    .locator('main')
    .getByRole('button', { name, exact: true })
    .or(page.locator('main').getByRole('link', { name, exact: true }));
}

async function waitScreen(page: Page, name: ScreenName, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).screen.name, { message }).toBe(name);
}

async function waitLifecycle(page: Page, lifecycle: LifecycleState, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

/** `getState().focus` becomes `expected`, and the element itself holds DOM focus. */
async function expectFocus(page: Page, expected: Focus, target: Locator, message: string): Promise<void> {
  await expect
    .poll(async () => (await state(page)).focus, { message: `${message} (getState().focus)` })
    .toEqual(expected);
  await expect(target, message).toBeFocused();
}

async function expectHeadingFocused(page: Page, name: string, message: string): Promise<void> {
  const h1 = page.locator('h1');
  await expect(h1, message).toHaveText(name);
  await expectFocus(page, heading(name), h1, message);
}

/** A fresh sim start with `about:blank` behind it; the station heading has focus on arrival. */
async function freshStation(page: Page): Promise<void> {
  await page.goto('about:blank');
  await openSim(page);
  await resetSim(page);
  await waitScreen(page, 'station', 'fresh sim start shows the station');
}

// ---------------------------------------------------------------------------------------------------------------------
// Screen changes and the expected focus on the new screen.

type Target = 'room' | 'history' | 'settings' | 'game';
const TARGETS: readonly Target[] = ['room', 'history', 'settings', 'game'];
type Leave = 'Назад' | 'До станції' | 'browser Back';
const LEAVES: Record<Target, readonly Leave[]> = {
  room: [UI.back, UI.toStation, 'browser Back'],
  history: [UI.back, 'browser Back'],
  settings: [UI.back, 'browser Back'],
  game: [UI.back, UI.toStation, 'browser Back'],
};

/** Opens `target` from the station with one player action and asserts the focus on the new screen. */
async function enterFromStation(page: Page, target: Target): Promise<void> {
  switch (target) {
    case 'room': {
      const name = ROOM_NAMES.plata;
      await page.locator('main').locator('button, a[href]').filter({ hasText: name }).first().click();
      await waitScreen(page, 'room', `room «${name}» opens`);
      await expect(page.locator('h1')).toHaveText(name);
      // AC-3 names the room's initial focus: «Назад».
      await expectFocus(
        page,
        buttonFocus(UI.back),
        button(page, UI.back),
        `AC-17/AC-3: after opening room «${name}» focus is on «${UI.back}»`,
      );
      return;
    }
    case 'history':
      await mainControl(page, UI.history).click();
      await waitScreen(page, 'history', `«${UI.history}» opens`);
      await expectHeadingFocused(
        page,
        UI.history,
        `AC-17: after opening «${UI.history}» focus is on its heading`,
      );
      return;
    case 'settings':
      await mainControl(page, UI.settings).click();
      await waitScreen(page, 'settings', `«${UI.settings}» opens`);
      await expectHeadingFocused(
        page,
        UI.settings,
        `AC-17: after opening «${UI.settings}» focus is on its heading`,
      );
      return;
    case 'game':
      await mainControl(page, CHECK_ENTRY).click();
      await expect
        .poll(async () => (await state(page)).screen, { message: 'the check task opens in the frame' })
        .toEqual({ name: 'game', gameId: 'plata' });
      await expectHeadingFocused(
        page,
        MODE_NAME,
        'AC-17: after opening the game frame focus is on its heading',
      );
      return;
  }
}

async function leave(page: Page, how: Leave): Promise<void> {
  if (how === 'browser Back') await page.goBack();
  else await button(page, how).click();
  await waitScreen(page, 'station', `«${how}» returns to the station`);
}

test.describe('AC-17: focus moves to the new screen heading after navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  test('AC-17: on the first load of the station focus is on its heading', async ({ page }) => {
    await freshStation(page);
    await expectHeadingFocused(page, TITLE, 'AC-17: station heading focused on start');
  });

  for (const target of TARGETS) {
    for (const how of LEAVES[target]) {
      test(`AC-17: station → ${target} → «${how}»: focus on the new screen each time`, async ({ page }) => {
        await freshStation(page);
        await enterFromStation(page, target);
        await leave(page, how);
        await expectHeadingFocused(
          page,
          TITLE,
          `AC-17: after «${how}» from ${target} focus is on the station heading`,
        );
      });
    }
  }

  test('AC-17: a chain of navigations (in-app and browser Back) keeps focus on each new screen', async ({
    page,
  }) => {
    await freshStation(page);
    for (const target of TARGETS) {
      await enterFromStation(page, target);
      await leave(page, 'browser Back');
      await expectHeadingFocused(page, TITLE, `AC-17: station heading after Back from ${target}`);
    }
    for (const gameId of Object.keys(ROOM_NAMES) as (keyof typeof ROOM_NAMES)[]) {
      const name = ROOM_NAMES[gameId];
      await page.locator('main').locator('button, a[href]').filter({ hasText: name }).first().click();
      await expect
        .poll(async () => (await state(page)).screen, { message: `room «${name}» opens` })
        .toEqual({ name: 'room', gameId });
      await expectFocus(
        page,
        buttonFocus(UI.back),
        button(page, UI.back),
        `AC-17/AC-3: room «${name}» opens with focus on «${UI.back}»`,
      );
      await leave(page, UI.back);
      await expectHeadingFocused(page, TITLE, `AC-17: station heading after «${UI.back}» from «${name}»`);
    }
  });

  test('AC-17: browser Back from the frame mid-task moves focus to the station heading', async ({ page }) => {
    await freshStation(page);
    await enterFromStation(page, 'game');
    await button(page, UI.start).click();
    await waitLifecycle(page, 'active', `«${UI.start}» starts the task`);
    if ((await state(page)).reminderOpen) {
      await button(page, UI.reminderClose).click();
      await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
    }
    await button(page, UI.step).click();
    await leave(page, 'browser Back');
    await expectHeadingFocused(page, TITLE, 'AC-17: station heading after Back mid-task');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Restore fallback: the opener is gone and the field control is unusable → the screen `h1` (contracts/game-module.md
// "Focus restore": opener → first field control → h1).

async function startTask(page: Page): Promise<void> {
  await freshStation(page);
  await enterFromStation(page, 'game');
  await button(page, UI.start).click();
  await waitLifecycle(page, 'active', `«${UI.start}» starts the task`);
  await expect
    .poll(async () => (await state(page)).reminderOpen, { message: 'the reminder opens on start' })
    .toBe(true);
  await button(page, UI.reminderClose).click();
  await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
}

test.describe('AC-17: focus restore falls back to the screen heading when the opener is removed', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(STACKED);
  });

  test(`AC-17: confirming mid-task «${UI.repeat}» removes the opener → focus on the frame heading`, async ({
    page,
  }) => {
    await startTask(page);
    await button(page, UI.step).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(1);
    await button(page, UI.repeat).click();
    await expect.poll(async () => (await state(page)).dialog?.kind ?? null).toBe('repeat-confirm');
    await pauseBeforeConfirm(page);
    await page.getByRole('dialog').getByRole('button', { name: REPEAT_CONFIRM, exact: true }).click();
    await waitLifecycle(page, 'ready', `«${REPEAT_CONFIRM}» → ready`);
    await expect.poll(async () => (await state(page)).dialog).toBeNull();
    // In `ready` neither «Повторити» nor the field control exists (T-917), so the rule ends at the heading.
    await expect(button(page, UI.repeat), 'the opener is removed').toHaveCount(0);
    await expect(button(page, UI.step), 'no field control is shown in ready').toHaveCount(0);
    await expectHeadingFocused(page, MODE_NAME, 'AC-17: opener removed → focus on the frame h1');
  });

  test(`AC-17: completing the task from the keyboard on «${UI.step}» → focus on the frame heading, not lost`, async ({
    page,
  }) => {
    await startTask(page);
    const step = button(page, UI.step);
    const total = (await state(page)).task?.progress.total ?? 0;
    expect(total, 'the check task has steps').toBeGreaterThan(0);
    await step.focus();
    for (let done = 1; done <= total; done++) {
      await step.press('Enter');
      if (done < total) await expect.poll(async () => (await state(page)).task?.progress.done).toBe(done);
    }
    await waitLifecycle(page, 'completed', 'the last step completes the task');
    await expect(step, 'the focused field control is gone on completion').toHaveCount(0);
    await expectHeadingFocused(page, MODE_NAME, 'AC-17: focused control went away → focus on the frame h1');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Accessible names: every icon-only control in every state of S is found by role + name; axe button-name / link-name = 0.

interface IconOnly {
  readonly role: 'button' | 'link';
  readonly name: string;
  readonly html: string;
}

/** Shown buttons and links with no visible text (text inside `aria-hidden` does not count); `name` from aria-label(ledby)/title. */
async function iconOnlyControls(page: Page): Promise<IconOnly[]> {
  return page.evaluate(() => {
    const visibleText = (el: Element): string => {
      let text = '';
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? '';
        else if (node instanceof Element && node.getAttribute('aria-hidden') !== 'true')
          text += visibleText(node);
      }
      return text;
    };
    const nameOf = (el: Element): string => {
      const labelledby = el.getAttribute('aria-labelledby');
      if (labelledby !== null)
        return labelledby
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .trim();
      return (el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '').trim();
    };
    const out: { role: 'button' | 'link'; name: string; html: string }[] = [];
    for (const el of Array.from(document.querySelectorAll('button, a[href], [role=button], [role=link]'))) {
      if (!(el instanceof HTMLElement) || el.getClientRects().length === 0) continue;
      if (el.closest('[inert], [aria-hidden="true"]') !== null) continue;
      if (visibleText(el).trim() !== '') continue;
      const role = el.matches('a[href], [role=link]') ? 'link' : 'button';
      out.push({ role, name: nameOf(el), html: el.outerHTML.slice(0, 160) });
    }
    return out;
  });
}

test.describe('AC-17: every icon-only control has an accessible name, in every state of S', () => {
  for (const s of STATE_SET) {
    test(`AC-17: state "${s.id}": icon-only controls are found by role + name; axe button-name/link-name 0`, async ({
      page,
    }) => {
      await page.setViewportSize(STACKED);
      await enterState(page, s.id);

      const icons = await iconOnlyControls(page);
      const unnamed = icons.filter((c) => c.name === '').map((c) => c.html);
      expect(unnamed, `AC-17: icon-only controls without a text name in "${s.id}"`).toEqual([]);
      for (const c of icons) {
        await expect(
          page.getByRole(c.role, { name: c.name, exact: true }).first(),
          `AC-17: icon-only ${c.role} «${c.name}» is found by role + name in "${s.id}"`,
        ).toBeVisible();
      }

      const results = await new AxeBuilder({ page }).withRules(['button-name', 'link-name']).analyze();
      const summary = results.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      );
      expect(summary, `AC-17: axe button-name/link-name violations in "${s.id}"`).toEqual([]);
    });
  }
});
