// Accessibility e2e (T-103; spec AC-13; plan v3 "AC traceability" row AC-13, "Constitution Check" IV).
// Every state of the state set S (e2e/fixtures.ts `STATE_SET`) is entered in test mode (`/?input=sim` on the dev server).
// Targets: plan AC-13 query (checkbox/radio = union with its label), >= 44×44 and non-overlapping at the five viewports, 100% and
// 200% text; computed `touch-action: manipulation`. Keyboard: a keyboard-only walk, and the focus indicator of every focusable
// control measured directly at 390×844 (axe does not check focus-indicator contrast). axe `wcag22aa` in every state at 390×844.
// Reduced motion: `reducedMotion: 'reduce'` → no running animations, transition-duration 0. The touch project (webkit-touch) walks
// with taps only; keyboard checks run in the desktop projects. Emulated results (WebKit, touch) are emulation, not a device.
import type { Page } from '@playwright/test';

import {
  enterState,
  expect,
  expectNoAxeViolations,
  focusIndicator,
  measureTargets,
  openSim,
  overlappingPairs,
  pauseBeforeConfirm,
  resetSim,
  ROOM_NAMES,
  setTextSize,
  setViewport,
  state,
  STATE_SET,
  TARGET_QUERY,
  test,
  UI,
  VIEWPORTS,
} from './fixtures';

const PHONE_PORTRAIT = { width: 390, height: 844 } as const;
const TEXT_SIZES = [100, 200] as const;
/** Constitution IV / plan AC-13: minimum target size in CSS px. */
const MIN_TARGET = 44;
/** Sub-pixel layout rounding allowance. */
const TOLERANCE = 0.5;
/** WCAG 2.2 non-text contrast for the focus indicator. */
const MIN_FOCUS_CONTRAST = 3;
const MIN_FOCUS_WIDTH = 2;

/** Strings of src/i18n/uk.ts used only here. */
const TEXT = {
  checkTask: 'Перевірочне завдання (тестовий режим)',
  resetConfirm: 'Скинути рівень',
  resetCancel: 'Не скидати',
  underRepair: 'Ремонтується',
  completed: 'Чудова робота! Завдання виконано.',
  pauseHeading: 'Пауза',
} as const;

const sizeLabel = (v: { width: number; height: number }): string => `${String(v.width)}×${String(v.height)}`;

// ---------------------------------------------------------------------------------------------------------------------
// Page helpers specific to the a11y checks.

/** Targets of the plan query whose computed `touch-action` is not `manipulation` (checkbox/radio: its label may carry it). */
async function touchActionProblems(page: Page): Promise<string[]> {
  return page.evaluate((query) => {
    const dialog = document.querySelector('dialog[open]');
    const root: ParentNode = dialog ?? document;
    const out: string[] = [];
    for (const el of Array.from(root.querySelectorAll(query))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || el.closest('[inert]') !== null) continue;
      const own = getComputedStyle(el).touchAction;
      const labels = el instanceof HTMLInputElement ? Array.from(el.labels ?? []) : [];
      const ok =
        own === 'manipulation' || labels.some((l) => getComputedStyle(l).touchAction === 'manipulation');
      if (!ok) {
        const name = el.getAttribute('aria-label') ?? el.textContent;
        out.push(`${el.tagName.toLowerCase()} «${name.replace(/\s+/g, ' ').trim()}»: touch-action ${own}`);
      }
    }
    return out;
  }, TARGET_QUERY);
}

/** Index of the focused element among `document.querySelectorAll(TARGET_QUERY)`; -1 = not a target, null = nothing focused. */
async function focusedTargetIndex(page: Page): Promise<number | null> {
  return page.evaluate((query) => {
    const el = document.activeElement;
    if (el === null || el === document.body || el === document.documentElement) return null;
    return Array.from(document.querySelectorAll(query)).indexOf(el);
  }, TARGET_QUERY);
}

/** Indices (as in `focusedTargetIndex`) and labels of the shown, enabled, non-inert targets (in the open modal dialog, if any). */
async function shownTargets(page: Page): Promise<Array<{ index: number; label: string }>> {
  return page.evaluate((query) => {
    const all = Array.from(document.querySelectorAll(query));
    const dialog = document.querySelector('dialog[open]');
    return all
      .map((el, index) => ({ el, index }))
      .filter(({ el }) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          cs.visibility !== 'hidden' &&
          el.closest('[inert]') === null &&
          !el.matches(':disabled') &&
          (dialog === null || dialog.contains(el))
        );
      })
      .map(({ el, index }) => {
        const name =
          el.getAttribute('aria-label') ??
          (el instanceof HTMLInputElement
            ? Array.from(el.labels ?? [])
                .map((l) => l.textContent)
                .join(' ')
            : el.textContent);
        return { index, label: `${el.tagName.toLowerCase()} «${name.replace(/\s+/g, ' ').trim()}»` };
      });
  }, TARGET_QUERY);
}

/** Accessible name of the focused element (aria-label or text), or null. */
async function focusedName(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (el === null || el === document.body) return null;
    return (el.getAttribute('aria-label') ?? el.textContent).replace(/\s+/g, ' ').trim();
  });
}

/** Presses Tab until the focused control's name matches; fails the AC if it is not reachable by keyboard. */
async function tabTo(page: Page, name: string, match: 'exact' | 'contains' = 'exact'): Promise<void> {
  const hit = (n: string | null): boolean =>
    n !== null && (match === 'exact' ? n === name : n.includes(name));
  for (let i = 0; i < 40; i++) {
    if (hit(await focusedName(page))) return;
    await page.keyboard.press('Tab');
  }
  expect(await focusedName(page), `AC-13: «${name}» is reachable with Tab alone`).toBe(name);
}

async function pollScreen(page: Page, name: string, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).screen.name, { message }).toBe(name);
}

async function pollLifecycle(page: Page, lifecycle: string, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

async function pollReminder(page: Page, open: boolean, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).reminderOpen, { message }).toBe(open);
}

async function pollDialog(page: Page, kind: string | null, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).dialog?.kind ?? null, { message }).toBe(kind);
}

async function freshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await pollScreen(page, 'station', 'fresh sim start shows the station');
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('AC-13: targets in every state of S at five viewports and 200% text', () => {
  for (const s of STATE_SET)
    test(`AC-13: ${s.id}: every target >= 44×44, no two targets overlap, touch-action: manipulation`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, s.id);
      const problems: string[] = [];
      for (const v of VIEWPORTS)
        for (const text of TEXT_SIZES) {
          await setViewport(page, v);
          await setTextSize(page, text);
          const at = `${s.id} @ ${sizeLabel(v)}, ${String(text)}% text`;
          const targets = (await measureTargets(page)).filter((m) => m.kind === 'target');
          if (targets.length === 0) problems.push(`${at}: no targets found`);
          for (const m of targets)
            if (m.box.width + TOLERANCE < MIN_TARGET || m.box.height + TOLERANCE < MIN_TARGET)
              problems.push(
                `${at}: ${m.label} is ${m.box.width.toFixed(1)}×${m.box.height.toFixed(1)} (< ${String(MIN_TARGET)}×${String(MIN_TARGET)})`,
              );
          for (const pair of overlappingPairs(targets)) problems.push(`${at}: overlap ${pair}`);
          for (const p of await touchActionProblems(page)) problems.push(`${at}: ${p}`);
        }
      await setTextSize(page, 100);
      expect(problems, `AC-13: target problems in state "${s.id}"`).toEqual([]);
    });
});

test.describe('AC-13: axe WCAG 2.2 AA in every state of S at 390×844', () => {
  for (const s of STATE_SET)
    test(`AC-13: ${s.id}: axe (wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa) reports 0 violations`, async ({
      page,
    }) => {
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, s.id);
      await expectNoAxeViolations(page, s.id);
    });
});

test.describe('AC-13: focus indicator of every focusable control in every state of S at 390×844', () => {
  for (const s of STATE_SET)
    test(`AC-13: ${s.id}: keyboard reaches every target; outline not none, >= 2px, contrast >= 3:1`, async ({
      page,
      hasTouch,
    }) => {
      test.skip(
        hasTouch,
        'keyboard focus is checked in the desktop projects; the touch project walks with taps',
      );
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, s.id);
      const expected = await shownTargets(page);
      const seen = new Set<number>();
      const problems: string[] = [];
      let first: number | null = null;
      for (let i = 0; i < expected.length * 2 + 10; i++) {
        await page.keyboard.press('Tab');
        const index = await focusedTargetIndex(page);
        if (index === null) continue;
        if (index >= 0 && index === first) break; // a full Tab cycle
        if (first === null && index >= 0) first = index;
        if (index >= 0 && seen.has(index)) continue;
        if (index >= 0) seen.add(index);
        const f = await focusIndicator(page);
        if (f.outlineStyle === 'none' || f.outlineStyle === 'hidden')
          problems.push(`${f.label}: outline-style ${f.outlineStyle}`);
        if (f.outlineWidthPx + 0.01 < MIN_FOCUS_WIDTH)
          problems.push(
            `${f.label}: outline-width ${String(f.outlineWidthPx)}px (< ${String(MIN_FOCUS_WIDTH)}px)`,
          );
        if (f.ratio < MIN_FOCUS_CONTRAST)
          problems.push(
            `${f.label}: focus contrast ${f.ratio.toFixed(2)}:1 (outline rgba(${f.outline.join(',')}) on rgb(${f.background
              .slice(0, 3)
              .map((c) => Math.round(c))
              .join(',')}))`,
          );
      }
      for (const t of expected) if (!seen.has(t.index)) problems.push(`${t.label}: not reachable with Tab`);
      expect(problems, `AC-13: focus indicator problems in state "${s.id}"`).toEqual([]);
    });
});

test.describe('AC-13: keyboard alone', () => {
  test('AC-13: keyboard-only walk: station → room → back; check task start → pause → resume → complete → next; reset dialog', async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, 'the touch project walks with taps only (see the next test)');
    test.setTimeout(120_000);
    await setViewport(page, PHONE_PORTRAIT);
    await freshStation(page);

    // Station → room → back.
    await tabTo(page, ROOM_NAMES.plata, 'contains');
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => (await state(page)).screen, { message: 'AC-13: Enter opens the room' })
      .toEqual({ name: 'room', gameId: 'plata' });
    await tabTo(page, UI.back);
    await page.keyboard.press('Space');
    await pollScreen(page, 'station', 'AC-13: Space on «Назад» returns to the station');

    // Check task: start → pause → resume → complete → next.
    await tabTo(page, TEXT.checkTask);
    await page.keyboard.press('Enter');
    await pollLifecycle(page, 'ready', 'AC-13: Enter opens the check task');
    await tabTo(page, UI.start);
    await page.keyboard.press('Enter');
    await pollLifecycle(page, 'active', `AC-13: Enter on «${UI.start}» starts the task`);
    await pollReminder(page, true, 'AC-13: the reminder opens on start');
    await tabTo(page, UI.reminderClose);
    await page.keyboard.press('Enter');
    await pollReminder(page, false, `AC-13: Enter on «${UI.reminderClose}» closes the reminder`);
    await tabTo(page, UI.pause);
    await page.keyboard.press('Space');
    await pollLifecycle(page, 'paused', `AC-13: Space on «${UI.pause}» pauses`);
    await tabTo(page, UI.reminderClose);
    await page.keyboard.press('Enter');
    await pollReminder(page, false, 'AC-13: the pause reminder closes by keyboard');
    await tabTo(page, UI.resume);
    await page.keyboard.press('Enter');
    await pollLifecycle(page, 'active', `AC-13: Enter on «${UI.resume}» resumes`);
    const total = (await state(page)).task?.progress.total ?? 0;
    expect(total, 'AC-13: the check task has steps').toBeGreaterThan(0);
    for (let done = 1; done <= total; done++) {
      await tabTo(page, UI.step);
      await page.keyboard.press('Enter');
      if (done < total)
        await expect
          .poll(async () => (await state(page)).task?.progress.done, {
            message: 'AC-13: Enter credits one step',
          })
          .toBe(done);
    }
    await pollLifecycle(page, 'completed', 'AC-13: the task completes by keyboard');
    const level = (await state(page)).task?.level ?? 0;
    await tabTo(page, UI.nextLevel);
    await page.keyboard.press('Enter');
    await expect
      .poll(
        async () => {
          const t = (await state(page)).task;
          return { lifecycle: t?.lifecycle, level: t?.level };
        },
        { message: `AC-13: Enter on «${UI.nextLevel}» opens the next level` },
      )
      .toEqual({ lifecycle: 'ready', level: level + 1 });

    // Reset dialog: open, cancel with Escape, open again, confirm by keyboard.
    await tabTo(page, UI.reset);
    await page.keyboard.press('Enter');
    await pollDialog(page, 'reset-confirm', 'AC-13: Enter opens the reset dialog');
    await page.keyboard.press('Escape');
    await pollDialog(page, null, 'AC-13: Escape cancels the reset dialog');
    await tabTo(page, UI.reset);
    await page.keyboard.press('Enter');
    await pollDialog(page, 'reset-confirm', 'AC-13: the reset dialog opens again');
    await tabTo(page, TEXT.resetConfirm);
    await page.keyboard.press('Enter');
    await pollDialog(page, null, 'AC-13: confirming closes the dialog');
    await expect
      .poll(async () => (await state(page)).games.plata.level, {
        message: 'AC-13: reset by keyboard → level 1',
      })
      .toBe(1);
  });

  test('AC-13: touch project: the same walk with taps only (no drag, long-press or double-tap)', async ({
    page,
    hasTouch,
  }) => {
    test.skip(!hasTouch, 'taps only make sense in the touch project');
    test.setTimeout(120_000);
    const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap();
    await freshStation(page);

    await page.locator('main').locator('button').filter({ hasText: ROOM_NAMES.plata }).first().tap();
    await expect
      .poll(async () => (await state(page)).screen, { message: 'AC-13: a tap opens the room' })
      .toEqual({ name: 'room', gameId: 'plata' });
    await tap(UI.back);
    await pollScreen(page, 'station', 'AC-13: a tap on «Назад» returns to the station');

    await tap(TEXT.checkTask);
    await pollLifecycle(page, 'ready', 'AC-13: a tap opens the check task');
    await tap(UI.start);
    await pollLifecycle(page, 'active', 'AC-13: a tap starts the task');
    await tap(UI.reminderClose);
    await pollReminder(page, false, 'AC-13: a tap closes the reminder');
    await tap(UI.pause);
    await pollLifecycle(page, 'paused', 'AC-13: a tap pauses');
    await tap(UI.reminderClose);
    await pollReminder(page, false, 'AC-13: a tap closes the pause reminder');
    await tap(UI.resume);
    await pollLifecycle(page, 'active', 'AC-13: a tap resumes');
    const total = (await state(page)).task?.progress.total ?? 0;
    expect(total, 'AC-13: the check task has steps').toBeGreaterThan(0);
    for (let done = 1; done <= total; done++) {
      await tap(UI.step);
      if (done < total)
        await expect
          .poll(async () => (await state(page)).task?.progress.done, {
            message: 'AC-13: one tap credits one step',
          })
          .toBe(done);
    }
    await pollLifecycle(page, 'completed', 'AC-13: the task completes with taps');
    const level = (await state(page)).task?.level ?? 0;
    await tap(UI.nextLevel);
    await expect
      .poll(async () => (await state(page)).task?.level, { message: 'AC-13: a tap opens the next level' })
      .toBe(level + 1);

    await tap(UI.reset);
    await pollDialog(page, 'reset-confirm', 'AC-13: a tap opens the reset dialog');
    await tap(TEXT.resetCancel);
    await pollDialog(page, null, 'AC-13: a tap cancels the reset dialog');
    await tap(UI.reset);
    await pollDialog(page, 'reset-confirm', 'AC-13: the reset dialog opens again');
    await pauseBeforeConfirm(page);
    await tap(TEXT.resetConfirm);
    await pollDialog(page, null, 'AC-13: a tap confirms the reset');
    await expect
      .poll(async () => (await state(page)).games.plata.level, {
        message: 'AC-13: reset with taps → level 1',
      })
      .toBe(1);
  });
});

test.describe('AC-13: state is shown as text, not colour alone', () => {
  test('AC-13: station rooms show their level and «Ремонтується» as text', async ({ page }) => {
    await freshStation(page);
    const st = await state(page);
    for (const [gameId, name] of Object.entries(ROOM_NAMES) as Array<[keyof typeof ROOM_NAMES, string]>) {
      const room = page.locator('main').locator('button').filter({ hasText: name }).first();
      await expect(room, `AC-13: room ${gameId} shows its level as text`).toContainText(
        `Рівень ${String(st.games[gameId].level)}`,
      );
      if (st.games[gameId].underRepair)
        await expect(room, `AC-13: room ${gameId} shows «${TEXT.underRepair}» as text`).toContainText(
          TEXT.underRepair,
        );
    }
  });

  test('AC-13: the game frame shows progress, pause and completion as text', async ({ page }) => {
    await enterState(page, 'game-active');
    await expect(page.getByText(/^Готово: 0 з \d+$/), 'AC-13: progress as text').toBeVisible();
    await page.getByRole('button', { name: UI.pause, exact: true }).click();
    await pollLifecycle(page, 'paused', 'pause opens');
    await expect(
      page.getByRole('heading', { name: TEXT.pauseHeading, exact: true }),
      'AC-13: the pause screen is named in text',
    ).toBeVisible();
    await page.getByRole('button', { name: UI.reminderClose, exact: true }).click();
    await page.getByRole('button', { name: UI.resume, exact: true }).click();
    await pollLifecycle(page, 'active', 'resume');
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await pollLifecycle(page, 'completed', 'completes');
    await expect(page.getByText(TEXT.completed), 'AC-13: completion as text').toBeVisible();
  });
});

test.describe('AC-13: reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  for (const s of STATE_SET)
    test(`AC-13: ${s.id}: with reducedMotion 'reduce' no animations run and every transition-duration is 0`, async ({
      page,
    }) => {
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, s.id);
      await expect
        .poll(async () => (await state(page)).reducedMotion.effective, {
          message: 'AC-13: reduced motion is in effect',
        })
        .toBe(true);
      const facts = await page.evaluate(() => {
        const moving: string[] = [];
        for (const el of Array.from(document.querySelectorAll('*'))) {
          const durations = getComputedStyle(el)
            .transitionDuration.split(',')
            .map((d) => parseFloat(d.trim()) || 0);
          if (durations.some((d) => d > 0))
            moving.push(
              `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}: ${getComputedStyle(el).transitionDuration}`,
            );
        }
        return { animations: document.getAnimations().length, moving };
      });
      expect(facts.animations, `AC-13: document.getAnimations() in "${s.id}"`).toBe(0);
      expect(facts.moving, `AC-13: elements with a non-zero transition-duration in "${s.id}"`).toEqual([]);
    });
});
