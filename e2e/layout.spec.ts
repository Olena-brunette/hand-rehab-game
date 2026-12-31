// Responsive layout e2e (T-101; spec AC-12; plan v3 "Key mechanisms" → Layout, Dialogs and "AC traceability" row AC-12;
// contracts/game-module.md "Frame layout", "Pinned frame metrics"; contracts/rehab-test-api.md "Activation" (marker placement)).
// Every state of the state set S (e2e/fixtures.ts `STATE_SET`) is entered once in test mode (`/?input=sim` on the dev server) and
// then measured at the five viewports of constitution VII, each at 100% and 200% text (root font size, research.md). The static
// checks read `dist/`, so `npm run build` must run first. Emulated results (WebKit, touch) are emulation, not a device.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Page } from '@playwright/test';

import {
  arriveInFrameState,
  arriveInHintState,
  type Box,
  enterFrameWithNotices,
  enterState,
  enterStationWithNotices,
  expect,
  expectInWalkState,
  FRAME_NOTICE_SETS,
  goToScreen,
  type HintFrameId,
  measureTargets,
  type NoticeFrameId,
  type NoticeScreenId,
  overlappingPairs,
  ROOM_NAMES,
  SAFARI_TOOLBAR_VIEWPORTS,
  setTextSize,
  setViewport,
  SMALL_PHONE_VIEWPORTS,
  specifiedValues,
  state,
  STATE_SET,
  test,
  type TextSize,
  UI,
  VIEWPORTS,
  walkState,
} from './fixtures';

const TEXT_SIZES = [100, 200] as const;

const PHONE_PORTRAIT = { width: 390, height: 844 } as const;
const PHONE_LANDSCAPE = { width: 844, height: 390 } as const;
const PAUSE_VIEWPORTS = [PHONE_LANDSCAPE, PHONE_PORTRAIT] as const;
/** contracts/game-module.md "Pinned frame metrics": control column budget at 844×390, 100% text. */
const CONTROL_COLUMN_BUDGET = 357;
const TOLERANCE = 1;

interface Size {
  readonly width: number;
  readonly height: number;
}

const sameSize = (a: Size, b: Size): boolean => a.width === b.width && a.height === b.height;
const sizeLabel = (v: Size): string => `${String(v.width)}×${String(v.height)}`;
const where = (stateId: string, v: Size, text: TextSize): string =>
  `${stateId} @ ${sizeLabel(v)}, ${String(text)}% text`;

// ---------------------------------------------------------------------------------------------------------------------
// Page measurements specific to the layout checks.

interface RegionFacts {
  /** `document.documentElement` horizontal overflow. */
  scrollWidth: number;
  clientWidth: number;
  windowScrollY: number;
  /** The scrolling middle of the current screen (first scrolling descendant of `main`), if any. */
  middle: null | { scrollTop: number; scrollHeight: number; clientHeight: number; box: DOMRectLike };
  /** `main header` / `main footer` (and the room/screen footers): each must wrap, never scroll or clip, never sit in the middle. */
  bars: Array<{
    tag: string;
    insideScroller: boolean;
    overflowX: number;
    overflowY: number;
    box: DOMRectLike;
  }>;
}

interface DOMRectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function regionFacts(page: Page): Promise<RegionFacts> {
  return page.evaluate(() => {
    const scrolls = (el: Element): boolean => /(auto|scroll)/.test(getComputedStyle(el).overflowY);
    const rect = (el: Element): DOMRectLike => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const main = document.querySelector('main');
    const middleEl =
      main === null ? null : (Array.from(main.querySelectorAll('*')).find((el) => scrolls(el)) ?? null);
    const bars = Array.from(document.querySelectorAll('main header, main footer'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })
      .map((el) => {
        let insideScroller = false;
        for (let p = el.parentElement; p !== null && p !== document.body; p = p.parentElement)
          if (scrolls(p)) insideScroller = true;
        return {
          tag: el.tagName.toLowerCase(),
          insideScroller,
          overflowX: el.scrollWidth - el.clientWidth,
          overflowY: el.scrollHeight - el.clientHeight,
          box: rect(el),
        };
      });
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      windowScrollY: window.scrollY,
      middle:
        middleEl === null
          ? null
          : {
              scrollTop: middleEl.scrollTop,
              scrollHeight: middleEl.scrollHeight,
              clientHeight: middleEl.clientHeight,
              box: rect(middleEl),
            },
      bars,
    };
  });
}

/** Scrolls the middle of the current screen to `to` (px, or 'end'); returns the scrollTop reached. */
async function scrollMiddle(page: Page, to: number | 'end'): Promise<number> {
  return page.evaluate((target) => {
    const main = document.querySelector('main');
    const middle =
      main === null
        ? undefined
        : Array.from(main.querySelectorAll('*')).find((el) =>
            /(auto|scroll)/.test(getComputedStyle(el).overflowY),
          );
    if (middle === undefined) return 0;
    middle.scrollTop = target === 'end' ? middle.scrollHeight : target;
    return middle.scrollTop;
  }, to);
}

interface ProgressFacts {
  found: boolean;
  text: string;
  /** The element at the progress centre is the progress itself: shown and not covered. */
  hitSelf: boolean;
  inViewport: boolean;
  box: DOMRectLike;
  layout: 'stacked' | 'two-columns' | 'unknown';
  /** Stacked: vertical centre inside the header box. */
  inHeader: boolean;
  /** Two columns: inside the title row (the `h1`'s row), ending at its inline end. */
  endsTitleRow: boolean;
}

async function progressFacts(page: Page): Promise<ProgressFacts> {
  return page.evaluate(() => {
    const empty = { x: 0, y: 0, width: 0, height: 0 };
    const main = document.querySelector('main');
    const el =
      main === null
        ? undefined
        : Array.from(main.querySelectorAll('span, p, div, output, [role=status]')).find(
            (e) => e.children.length === 0 && /^Готово: \d+ з \d+$/.test(e.textContent.trim()),
          );
    if (el === undefined)
      return {
        found: false,
        text: '',
        hitSelf: false,
        inViewport: false,
        box: empty,
        layout: 'unknown' as const,
        inHeader: false,
        endsTitleRow: false,
      };
    const r = el.getBoundingClientRect();
    const box = { x: r.x, y: r.y, width: r.width, height: r.height };
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const header = main?.querySelector('header') ?? null;
    const middle =
      main === null
        ? undefined
        : Array.from(main.querySelectorAll('*')).find((e) =>
            /(auto|scroll)/.test(getComputedStyle(e).overflowY),
          );
    let layout: 'stacked' | 'two-columns' | 'unknown' = 'unknown';
    if (header !== null && middle !== undefined) {
      const h = header.getBoundingClientRect();
      const m = middle.getBoundingClientRect();
      layout = h.right <= m.left + 1 ? 'two-columns' : 'stacked';
    }
    const h = header?.getBoundingClientRect();
    const inHeader = h !== undefined && cy >= h.top && cy <= h.bottom;
    const row = main?.querySelector('h1')?.parentElement ?? null;
    let endsTitleRow = false;
    if (row !== null && row.contains(el)) {
      const rr = row.getBoundingClientRect();
      endsTitleRow =
        Math.abs(rr.right - r.right) <= 1 + parseFloat(getComputedStyle(row).paddingRight || '0');
      endsTitleRow = endsTitleRow && cy >= rr.top && cy <= rr.bottom;
    }
    return {
      found: true,
      text: el.textContent.trim(),
      hitSelf: hit !== null && (hit === el || el.contains(hit)),
      inViewport: r.left >= -0.5 && r.top >= -0.5 && r.right <= vw + 0.5 && r.bottom <= vh + 0.5,
      box,
      layout,
      inHeader,
      endsTitleRow,
    };
  });
}

/**
 * Problems of one state at one size (empty = AC-12 holds there). `bars: 'free'` lets header and footer scroll with the content
 * (T-914 accepts that at large text); the caller then checks itself what has to stay in view.
 */
async function layoutProblems(
  page: Page,
  stateId: string,
  v: Size,
  text: TextSize,
  options: { progressPlace?: 'pinned' | 'any'; bars?: 'fixed' | 'free' } = {},
): Promise<string[]> {
  const s = walkState(stateId);
  const at = where(stateId, v, text);
  const pinned = options.progressPlace !== 'any';
  const barsFixed = options.bars !== 'free';
  const problems: string[] = [];
  const facts = await regionFacts(page);
  if (facts.scrollWidth > facts.clientWidth)
    problems.push(
      `${at}: horizontal scroll (scrollWidth ${String(facts.scrollWidth)} > clientWidth ${String(facts.clientWidth)})`,
    );

  const items = await measureTargets(page, { includeTextItems: true });
  const targets = items.filter((i) => i.kind === 'target');
  if (targets.length === 0) problems.push(`${at}: no service controls found`);
  if (!items.some((i) => i.kind === 'marker'))
    problems.push(`${at}: test-mode marker «${UI.marker}» not shown`);
  for (const i of items)
    if (i.kind !== 'progress' && !i.reachable)
      problems.push(
        `${at}: ${i.label} is not fully inside the viewport (or clipped), even after scrolling its region`,
      );
  for (const pair of overlappingPairs(items)) problems.push(`${at}: overlap ${pair}`);

  if (s.dialog === null) {
    for (const bar of facts.bars) {
      if (barsFixed && bar.insideScroller)
        problems.push(`${at}: <${bar.tag}> is inside the scrolling middle`);
      if (bar.overflowX > TOLERANCE || bar.overflowY > TOLERANCE)
        problems.push(
          `${at}: <${bar.tag}> overflows instead of wrapping (x +${String(bar.overflowX)}, y +${String(bar.overflowY)})`,
        );
    }
    for (const i of targets)
      if (barsFixed && i.bar !== null && !i.inViewNow)
        problems.push(`${at}: header/footer control ${i.label} is not in view without scrolling`);
  }

  if (s.frame && s.dialog === null) {
    for (const scrolled of ['top', 'end'] as const) {
      if (scrolled === 'end') await scrollMiddle(page, 'end');
      const p = await progressFacts(page);
      const when = scrolled === 'end' ? ' (middle scrolled to the end)' : '';
      if (!p.found) problems.push(`${at}: task progress «Готово: … з …» not found${when}`);
      else {
        if (!p.inViewport || !p.hitSelf)
          problems.push(
            `${at}: task progress «${p.text}» is not visible without scrolling${when} (covered or outside)`,
          );
        if (pinned && p.layout === 'stacked' && !p.inHeader)
          problems.push(`${at}: stacked layout, task progress is not in the fixed header${when}`);
        if (pinned && p.layout === 'two-columns' && !p.endsTitleRow)
          problems.push(`${at}: two columns, task progress does not end the sticky title row${when}`);
      }
    }
    await scrollMiddle(page, 0);
  }
  return problems;
}

/** Two animation frames: the app has received the `resize` event and rendered what it does in response. */
async function frames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('AC-12: every state of S at five viewports and 200% text', () => {
  for (const s of STATE_SET) {
    test(`AC-12: ${s.id}: service controls (incl. marker) inside the viewport, no horizontal scroll, no overlap, progress in view`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, s.id);
      const before = await state(page);
      const problems: string[] = [];
      for (const v of VIEWPORTS)
        for (const text of TEXT_SIZES) {
          await setViewport(page, v);
          await setTextSize(page, text);
          problems.push(...(await layoutProblems(page, s.id, v, text)));
        }
      await setTextSize(page, 100);
      expect(problems, `AC-12: layout problems in state "${s.id}"`).toEqual([]);
      // AC-12: resizing keeps the current screen, dialog, level and task state.
      await frames(page);
      await expectInWalkState(page, s);
      const after = await state(page);
      expect(
        {
          screen: after.screen,
          dialog: after.dialog,
          reminderOpen: after.reminderOpen,
          task: after.task,
          games: after.games,
        },
        `AC-12: resizing keeps the state of "${s.id}"`,
      ).toEqual({
        screen: before.screen,
        dialog: before.dialog,
        reminderOpen: before.reminderOpen,
        task: before.task,
        games: before.games,
      });
    });
  }
});

test.describe('AC-12 / AC-16: pause controls in view without scrolling', () => {
  const cases = [
    { id: 'game-active', names: [UI.pause, UI.back] },
    { id: 'pause-reminder', names: [UI.resume, UI.back, UI.reset] },
  ] as const;
  for (const c of cases)
    test(`AC-12: ${c.id}: ${c.names.map((n) => `«${n}»`).join(', ')} fully in view at 844×390 and 390×844, 100% and 200%, with no scrolling`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, c.id);
      const problems: string[] = [];
      for (const v of PAUSE_VIEWPORTS)
        for (const text of TEXT_SIZES) {
          await setViewport(page, v);
          await setTextSize(page, text);
          const at = where(c.id, v, text);
          const facts = await regionFacts(page);
          if (facts.windowScrollY !== 0)
            problems.push(`${at}: window.scrollY = ${String(facts.windowScrollY)}`);
          if (facts.middle !== null && facts.middle.scrollTop !== 0)
            problems.push(`${at}: middle scrollTop = ${String(facts.middle.scrollTop)}`);
          for (const bar of facts.bars)
            if (bar.insideScroller) problems.push(`${at}: <${bar.tag}> is inside the scrolling middle`);
          const items = await measureTargets(page);
          for (const name of c.names) {
            const matches = items.filter((i) => i.kind === 'target' && i.label === `button «${name}»`);
            if (matches.length === 0) problems.push(`${at}: «${name}» not found`);
            for (const m of matches)
              if (!m.inViewNow) problems.push(`${at}: «${name}» is not fully in view without scrolling`);
          }
        }
      await setTextSize(page, 100);
      expect(problems, `AC-12: pause controls in "${c.id}"`).toEqual([]);
    });
});

// The state-set checks above measure controls, marker and progress; this one measures the pause screen's own text line.
test.describe('AC-12 / AC-16: the rest line on the pause screen', () => {
  const REST = 'Відпочинь скільки потрібно.';
  for (const id of ['pause-reminder', 'pause'] as const)
    test(`AC-12: ${id}: «${REST}» is readable at every viewport, 100% and 200% (in view or by scrolling the middle)`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, id);
      const rest = page.getByText(REST, { exact: true });
      await expect(rest, `AC-16: the rest line is shown in "${id}"`).toBeVisible();
      const problems: string[] = [];
      for (const v of VIEWPORTS)
        for (const text of TEXT_SIZES) {
          await setViewport(page, v);
          await setTextSize(page, text);
          const at = where(id, v, text);
          await rest.scrollIntoViewIfNeeded();
          const facts = await rest.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = Array.from(range.getClientRects());
            // Each text line is hit at both ends and the centre: not clipped, not covered.
            const covered = lines.filter((r) =>
              [r.left + 2, (r.left + r.right) / 2, r.right - 2].some((x) => {
                const hit = document.elementFromPoint(x, (r.top + r.bottom) / 2);
                return hit === null || !el.contains(hit);
              }),
            ).length;
            return { lines: lines.length, covered };
          });
          if (facts.lines === 0 || facts.covered > 0)
            problems.push(
              `${at}: ${String(facts.covered)} of ${String(facts.lines)} text lines clipped or covered`,
            );
          await scrollMiddle(page, 0);
        }
      await setTextSize(page, 100);
      expect(problems, `AC-12: the rest line in "${id}"`).toEqual([]);
    });
});

test.describe('AC-12: the reminder and dialogs fit or scroll within a 390 px tall viewport', () => {
  for (const id of ['game-active-reminder', 'pause-reminder'] as const)
    test(`AC-12: ${id}: «${UI.reminderClose}» is reachable at 844×390, 100% and 200%`, async ({ page }) => {
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, id);
      for (const text of TEXT_SIZES) {
        await setViewport(page, PHONE_LANDSCAPE);
        await setTextSize(page, text);
        const close = (await measureTargets(page)).filter((i) => i.label === `button «${UI.reminderClose}»`);
        expect(close, `AC-12: one «${UI.reminderClose}» at ${String(text)}%`).toHaveLength(1);
        expect(
          close[0]?.reachable,
          `AC-12: «${UI.reminderClose}» reachable (in view or by scrolling the middle) at 844×390, ${String(text)}% text`,
        ).toBe(true);
      }
    });

  for (const id of ['reset-dialog', 'repeat-dialog'] as const) {
    test(`AC-12: ${id}: box inside the viewport minus 1rem at every viewport and 200%, buttons reachable at 844×390`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, id);
      const problems: string[] = [];
      for (const v of VIEWPORTS)
        for (const text of TEXT_SIZES) {
          await setViewport(page, v);
          await setTextSize(page, text);
          const at = where(id, v, text);
          const box = await page.evaluate(() => {
            const d = document.querySelector('dialog[open]');
            if (d === null) return null;
            const r = d.getBoundingClientRect();
            return {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              vw: document.documentElement.clientWidth,
              vh: document.documentElement.clientHeight,
              rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
            };
          });
          if (box === null) {
            problems.push(`${at}: the dialog is not open`);
            continue;
          }
          const m = box.rem - TOLERANCE;
          if (box.left < m || box.top < m || box.right > box.vw - m || box.bottom > box.vh - m)
            problems.push(
              `${at}: dialog box ${JSON.stringify([box.left, box.top, box.right, box.bottom].map(Math.round))} is not inside the viewport minus 1rem (${String(box.rem)} px)`,
            );
          const buttons = (await measureTargets(page)).filter((i) => i.kind === 'target');
          if (buttons.length < 2)
            problems.push(`${at}: dialog has ${String(buttons.length)} button(s), expected 2`);
          for (const b of buttons)
            if (!b.reachable)
              problems.push(
                `${at}: dialog button ${b.label} is not reachable (in view or by scrolling the dialog)`,
              );
          for (const pair of overlappingPairs(buttons)) problems.push(`${at}: overlap ${pair}`);
        }
      await setTextSize(page, 100);
      expect(problems, `AC-12: dialog layout in "${id}"`).toEqual([]);
    });

    test(`AC-12: ${id}: max-height is set from env(safe-area-inset-top/bottom) and margins from the safe-area insets`, async ({
      page,
    }) => {
      await setViewport(page, PHONE_LANDSCAPE);
      await enterState(page, id);
      await expect(page.locator('dialog[open]')).toBeVisible();
      const maxHeight = (await specifiedValues(page, 'dialog[open]', 'max-height')).join(' | ');
      expect(maxHeight, 'AC-12: dialog max-height uses env(safe-area-inset-top)').toContain(
        'env(safe-area-inset-top)',
      );
      expect(maxHeight, 'AC-12: dialog max-height uses env(safe-area-inset-bottom)').toContain(
        'env(safe-area-inset-bottom)',
      );
      const rules = (
        await Promise.all(
          ['margin', 'inset', 'top', 'right', 'bottom', 'left', 'max-width'].map((p) =>
            specifiedValues(page, 'dialog[open]', p),
          ),
        )
      )
        .flat()
        .join(' | ');
      for (const side of ['top', 'right', 'bottom', 'left'])
        expect(rules, `AC-12: dialog keeps clear of env(safe-area-inset-${side})`).toContain(
          `env(safe-area-inset-${side})`,
        );
      const computed = await page.locator('dialog[open]').evaluate((d) => getComputedStyle(d).maxHeight);
      expect(computed, 'AC-12: dialog max-height resolves to a length (not none)').not.toBe('none');
    });

    test(`AC-12: ${id}: resizing 390×844 → 844×390 keeps the dialog open and getState() unchanged`, async ({
      page,
    }) => {
      await setViewport(page, PHONE_PORTRAIT);
      await enterState(page, id);
      const dialog = page.getByRole('dialog', {
        name: id === 'reset-dialog' ? UI.resetDialogTitle : UI.repeatDialogTitle,
        exact: true,
      });
      await expect(dialog, 'AC-12: the dialog is open before the resize').toBeVisible();
      const before = await state(page);
      await setViewport(page, PHONE_LANDSCAPE);
      await frames(page);
      await expect(dialog, 'AC-12: the dialog is still open after the resize').toBeVisible();
      expect(await state(page), 'AC-12: getState() is unchanged by the resize').toEqual(before);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The game frame on phones with 0, 1 and 2 storage notices (T-911, T-912; WCAG 2.2 AA 1.4.4, 2.4.7), on the full screen and on
// the area iPhone Safari leaves while its toolbars show. The notice may sit anywhere and scroll with anything: the checks only ask
// what the player can see, reach and use.

const PHONES: readonly Size[] = [
  ...SAFARI_TOOLBAR_VIEWPORTS,
  ...VIEWPORTS.filter((v) => v.name === 'phone-portrait' || v.name === 'phone-landscape'),
];
const NOTICE_FRAMES = ['game-active', 'pause-reminder', 'game-completed'] as const;
const withNotices = (set: readonly string[]): string =>
  set.length === 0 ? 'without a notice' : `with ${set.join(' + ')}`;

async function resizeTo(page: Page, v: Size, text: TextSize): Promise<void> {
  await setViewport(page, v);
  await setTextSize(page, text);
}

const PRAISE = 'Чудова робота! Завдання виконано.';
/** Texts of src/i18n/uk.ts the player must be able to read in each state (the reminder is read from its region). */
const FRAME_TEXTS: Record<NoticeFrameId | HintFrameId, readonly string[]> = {
  'game-ready': ['Тестове завдання: зроби 3 кроки', UI.startHint],
  'game-interrupted': [
    'Завдання чекає на тебе. Можна продовжити з того самого місця.',
    'Тестове завдання: зроби 3 кроки',
    UI.continueHint,
  ],
  'game-active': ['Тестове завдання: зроби 3 кроки'],
  'pause-reminder': ['Відпочинь скільки потрібно.'],
  'game-completed': [PRAISE, 'Тестове завдання: зроби 3 кроки'],
};
/** What has focus on arrival: a control, or the heading on completion (contracts/game-module.md "Focus restore"). */
const FOCUS_ON_ARRIVAL: Record<NoticeFrameId | HintFrameId, string> = {
  'game-ready': 'Перевірочне завдання',
  'game-interrupted': 'Перевірочне завдання',
  'game-active': UI.step,
  'pause-reminder': UI.reminderClose,
  'game-completed': 'Перевірочне завдання',
};

/** Every control of the frame in each state (contracts/game-module.md "Frame controls by state"), the field and reminder included. */
const FRAME_CONTROLS: Record<NoticeFrameId, readonly string[]> = {
  'game-active': [UI.back, UI.pause, UI.repeat, UI.reset, UI.toStation, UI.step],
  'pause-reminder': [UI.back, UI.resume, UI.reset, UI.toStation, UI.reminderClose],
  'game-completed': [UI.back, UI.nextLevel, UI.repeat, UI.toStation],
};

/** One action away in each state, so never behind a scroll (AC-16; contracts/game-module.md "Small phones at 200% text"). */
const PINNED_CONTROLS: Record<NoticeFrameId, readonly string[]> = {
  'game-active': [UI.back, UI.pause],
  'pause-reminder': [UI.back, UI.resume],
  'game-completed': [UI.back],
};

interface FrameView {
  /**
   * Height the player really sees of the region that scrolls the content: clipped by the viewport and every clipping ancestor,
   * without what sticks on top of it (a pinned «Назад»; the reminder's own button is part of the content). The smallest, if heading
   * and texts scroll in different regions.
   */
  middleHeight: number;
  /** One control plus one line of text at the current text size (tokens --target-min and --text-line-height). */
  roomNeeded: number;
  focus: { name: string; height: number; visible: number };
  /** Text lines that no scrolling brings fully into view uncovered. */
  unreadable: string[];
  /** Buttons and option labels whose text spills out of their box. */
  spilled: string[];
}

/** Call right after arriving in the state: focus is measured first, before anything scrolls. */
async function frameView(page: Page, texts: readonly string[]): Promise<FrameView> {
  return page.evaluate((wanted) => {
    const scrolls = (el: Element): boolean => /(auto|scroll)/.test(getComputedStyle(el).overflowY);
    const ancestors = (el: Element): Element[] => {
      const out: Element[] = [];
      for (let p = el.parentElement; p !== null && p !== document.body; p = p.parentElement) out.push(p);
      return out;
    };
    /** The part of `r` left after the viewport and every clipping ancestor of `el`. */
    const shownPart = (el: Element, r: DOMRect): { width: number; height: number } => {
      let left = Math.max(r.left, 0);
      let top = Math.max(r.top, 0);
      let right = Math.min(r.right, document.documentElement.clientWidth);
      let bottom = Math.min(r.bottom, document.documentElement.clientHeight);
      for (const p of ancestors(el)) {
        const cs = getComputedStyle(p);
        if (cs.display === 'contents' || (cs.overflowX === 'visible' && cs.overflowY === 'visible')) continue;
        const c = p.getBoundingClientRect();
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
      }
      return { width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    };
    const linesOf = (el: Element): DOMRect[] => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    };
    const name = (el: Element): string => el.textContent.replace(/\s+/g, ' ').trim();

    const active = document.activeElement ?? document.body;
    // A heading may be taller than the middle: its first line is what tells the player where focus is.
    const focusRect =
      active.tagName === 'H1' ? (linesOf(active)[0] ?? new DOMRect()) : active.getBoundingClientRect();
    const focus = {
      name: name(active),
      height: focusRect.height,
      visible: shownPart(active, focusRect).height,
    };

    const probe = document.createElement('div');
    probe.style.cssText =
      'position:absolute;visibility:hidden;height:calc(var(--target-min) + var(--text-line-height))';
    document.body.append(probe);
    const roomNeeded = probe.getBoundingClientRect().height;
    probe.remove();

    const texts = Array.from(document.querySelectorAll('main p, main h1, main h2')).filter(
      (el) => wanted.includes(name(el)) || el.tagName === 'H1' || el.closest('[role=region]') !== null,
    );
    const middles = new Set(texts.flatMap((el) => ancestors(el).find(scrolls) ?? []));
    const middleHeights = Array.from(middles, (m) => {
      const stuck = Array.from(m.querySelectorAll('*'))
        .filter((el) => getComputedStyle(el).position === 'sticky' && el.matches('button, :has(button)'))
        // The reminder's own button is the control of "a control plus a line", not something on top of it (T-919).
        .filter((el) => el.closest('main [role=region]') === null)
        .map((el) => shownPart(el, el.getBoundingClientRect()).height);
      return shownPart(m, m.getBoundingClientRect()).height - Math.max(0, ...stuck);
    });
    const unreadable = wanted
      .filter((w) => !texts.some((el) => name(el) === w))
      .map((w) => `«${w}» is missing`);
    const offsets = Array.from(document.querySelectorAll('*'))
      .filter(scrolls)
      .map((el) => ({ el, top: el.scrollTop }));
    for (const el of [...texts, ...Array.from(document.querySelectorAll('[data-notice] p'))]) {
      const count = linesOf(el).length;
      let bad = count === 0 ? 1 : 0;
      for (let i = 0; i < count; i++) {
        // Scroll every scrolling ancestor, inside out, to put this line in its middle: the best the player can do.
        for (const p of ancestors(el).filter(scrolls)) {
          const r = linesOf(el)[i];
          const c = p.getBoundingClientRect();
          if (r !== undefined) p.scrollTop += (r.top + r.bottom) / 2 - (c.top + c.bottom) / 2;
        }
        const r = linesOf(el)[i];
        if (r === undefined) continue;
        const part = shownPart(el, r);
        const y = (r.top + r.bottom) / 2;
        const uncovered = [r.left + 2, (r.left + r.right) / 2, r.right - 2].every((x) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && el.contains(hit);
        });
        if (part.width < r.width - 1 || part.height < r.height - 1 || !uncovered) bad++;
      }
      if (bad > 0) unreadable.push(`${String(bad)} of ${String(count)} lines of «${name(el)}»`);
    }
    for (const o of offsets) o.el.scrollTop = o.top;

    const spilled = Array.from(document.querySelectorAll('button, main label'))
      .filter((b) => {
        const box = b.getBoundingClientRect();
        return linesOf(b).some(
          (r) =>
            r.left < box.left - 1 ||
            r.right > box.right + 1 ||
            r.top < box.top - 1 ||
            r.bottom > box.bottom + 1,
        );
      })
      .map(name);
    return {
      middleHeight: middles.size === 0 ? 0 : Math.min(...middleHeights),
      roomNeeded,
      focus,
      unreadable,
      spilled,
    };
  }, texts);
}

async function noticeFrameProblems(
  page: Page,
  id: NoticeFrameId | HintFrameId,
  v: Size,
  text: TextSize,
  notices: number,
): Promise<string[]> {
  const at = where(id, v, text);
  // Measured first, like the focus: on completion the praise has to be in view on arrival (T-919).
  const hiddenPraise = id === 'game-completed' ? await hiddenLines(page, PRAISE) : 0;
  const view = await frameView(page, FRAME_TEXTS[id]);
  const problems: string[] = [];
  if (view.focus.name !== FOCUS_ON_ARRIVAL[id])
    problems.push(`${at}: focus is on «${view.focus.name}», expected «${FOCUS_ON_ARRIVAL[id]}»`);
  if (hiddenPraise === null) problems.push(`${at}: «${PRAISE}» is not shown`);
  else if (hiddenPraise > 0)
    problems.push(`${at}: ${String(hiddenPraise)} line(s) of «${PRAISE}» are out of view on arrival`);
  // On completion focus is on the heading, a script focus target and not a control: the praise is seen instead (T-919).
  if (id !== 'game-completed' && view.focus.visible < view.focus.height - TOLERANCE)
    problems.push(
      `${at}: focused «${view.focus.name}» shows ${view.focus.visible.toFixed(0)} of ${view.focus.height.toFixed(0)} px`,
    );
  // Without a notice, only T-912 asks for this room, at the Safari sizes; with one, T-911 asks for it at every phone size.
  const roomRequired = notices > 0 || SAFARI_TOOLBAR_VIEWPORTS.some((s) => sameSize(s, v));
  if (roomRequired && view.middleHeight < view.roomNeeded - TOLERANCE)
    problems.push(
      `${at}: the middle shows ${view.middleHeight.toFixed(0)} px, a control plus a line of text need ${view.roomNeeded.toFixed(0)} px`,
    );
  for (const u of view.unreadable) problems.push(`${at}: cannot be scrolled fully into view: ${u}`);
  for (const s of view.spilled) problems.push(`${at}: the label of «${s}» spills out of its button`);
  // Service controls and dismiss buttons in view or reachable, header/footer fixed, no overlap, no horizontal scroll, progress.
  // At 200% text the place of the progress is free (its pinned place holds at 100%); it must still be in view without scrolling.
  // With a notice at the Safari sizes the place is free at 100% too: the contract lets a shell under 24rem high move it.
  const pinnedSize = notices === 0 || VIEWPORTS.some((s) => sameSize(s, v));
  const progressPlace = text === 100 && pinnedSize ? 'pinned' : 'any';
  return [...problems, ...(await layoutProblems(page, id, v, text, { progressPlace }))];
}

/** Service controls (not the notices' own) and the scrolling middle, for "the layout is back to usual". */
async function frameBoxes(page: Page): Promise<Record<string, Box>> {
  const out: Record<string, Box> = {};
  for (const i of await measureTargets(page)) if (i.bar !== null) out[i.label] = i.box;
  const middle = (await regionFacts(page)).middle;
  if (middle !== null) out['middle'] = middle.box;
  return out;
}

test.describe('AC-5, AC-10, AC-12, AC-13: the game frame stays usable on phones with 0, 1 and 2 storage notices (T-911, T-912)', () => {
  for (const id of NOTICE_FRAMES)
    for (const set of FRAME_NOTICE_SETS)
      test(`AC-13, AC-12, AC-10, AC-5: ${id} ${withNotices(set)}: room in the middle, focus visible, all text readable, controls in view${set.length === 0 ? '' : '; dismissing restores the layout'}`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        const sizes = PHONES.flatMap((v) => TEXT_SIZES.map((text) => ({ v, text })));
        const resize = ({ v, text }: (typeof sizes)[number]): Promise<void> => resizeTo(page, v, text);
        await setViewport(page, PHONE_PORTRAIT);
        const usual: Array<Record<string, Box>> = [];
        if (set.length > 0) {
          await enterState(page, id);
          for (const size of sizes) {
            await resize(size);
            usual.push(await frameBoxes(page));
          }
        }

        await setViewport(page, PHONE_PORTRAIT);
        await enterFrameWithNotices(page, set);
        const problems: string[] = [];
        for (const size of sizes) {
          await resize(size);
          await arriveInFrameState(page, id);
          problems.push(...(await noticeFrameProblems(page, id, size.v, size.text, set.length)));
        }

        // A real click (tap on the touch project) on each dismiss button at 200% text, the last one at 844×390.
        const large = sizes.filter((s) => s.text === 200);
        for (const [i, kind] of set.entries()) {
          const size = large[large.length - set.length + i];
          if (size === undefined) throw new Error('[rehab] e2e: more notices than phone sizes');
          await resize(size);
          const dismiss = page
            .locator(`[data-notice="${kind}"]`)
            .getByRole('button', { name: UI.noticeDismiss, exact: true });
          const at = where(id, size.v, size.text);
          try {
            await (test.info().project.use.hasTouch === true
              ? dismiss.tap({ timeout: 3_000 })
              : dismiss.click({ timeout: 3_000 }));
          } catch {
            problems.push(`${at}: «${UI.noticeDismiss}» of ${kind} cannot be pressed`);
            await dismiss.dispatchEvent('click');
          }
          await expect
            .poll(async () => (await state(page)).notices.visible, { message: `AC-10: ${kind} is dismissed` })
            .not.toContain(kind);
        }
        for (const [i, before] of usual.entries()) {
          const size = sizes[i];
          if (size === undefined) throw new Error('[rehab] e2e: more layouts than sizes');
          await resize(size);
          const now = await frameBoxes(page);
          for (const [label, box] of Object.entries(before)) {
            const b = now[label];
            const same =
              b !== undefined &&
              (['x', 'y', 'width', 'height'] as const).every((k) => Math.abs(b[k] - box[k]) <= TOLERANCE);
            if (!same)
              problems.push(
                `${where(id, size.v, size.text)}: after dismissing, ${label} is at ${JSON.stringify(b)}, usual ${JSON.stringify(box)}`,
              );
          }
        }
        await setTextSize(page, 100);
        expect(problems, `the frame "${id}" ${withNotices(set)}`).toEqual([]);
      });
});

/** Lines of the paragraph `text` that are outside the view, clipped or covered at the current scroll position; null = not shown. */
async function hiddenLines(page: Page, text: string): Promise<number | null> {
  return page.evaluate((wanted) => {
    const el = Array.from(document.querySelectorAll('main p')).find((p) => p.textContent.trim() === wanted);
    if (el === undefined) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = Array.from(range.getClientRects());
    if (lines.length === 0) return null;
    return lines.filter((r) =>
      [r.left + 2, (r.left + r.right) / 2, r.right - 2].some((x) =>
        [r.top + 2, r.bottom - 2].some((y) => {
          const hit = document.elementFromPoint(x, y);
          return hit === null || !el.contains(hit);
        }),
      ),
    ).length;
  }, text);
}

test.describe('AC-4, AC-12, AC-13: the line that names the button fits on phones with 0 and 1 notice (T-917)', () => {
  const HINTS = { 'game-ready': UI.startHint, 'game-interrupted': UI.continueHint } as const;
  for (const id of ['game-ready', 'game-interrupted'] as const)
    for (const set of FRAME_NOTICE_SETS.slice(0, 2))
      test(`AC-4, AC-12, AC-13: ${id} ${withNotices(set)}: «${HINTS[id]}» is in view on arrival at 100% text and readable at 200%; the frame around it holds`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await setViewport(page, PHONE_PORTRAIT);
        await enterFrameWithNotices(page, set);
        const problems: string[] = [];
        for (const v of PHONES)
          for (const text of TEXT_SIZES) {
            await resizeTo(page, v, text);
            await arriveInHintState(page, id);
            // At 200% the middle may be one control plus a line high: there the line may need scrolling (checked below).
            const hidden = text === 100 ? await hiddenLines(page, HINTS[id]) : 0;
            if (hidden === null) problems.push(`${where(id, v, text)}: «${HINTS[id]}» is not shown`);
            else if (hidden > 0)
              problems.push(
                `${where(id, v, text)}: ${String(hidden)} line(s) of «${HINTS[id]}» need scrolling`,
              );
            problems.push(...(await noticeFrameProblems(page, id, v, text, set.length)));
          }
        await setTextSize(page, 100);
        expect(problems, `the start line in "${id}" ${withNotices(set)}`).toEqual([]);
      });
});

test.describe('AC-13, AC-5, AC-10, AC-16: no frame control is lost on smaller phones at 200% text (T-912)', () => {
  for (const set of FRAME_NOTICE_SETS)
    test(`AC-13, AC-5, AC-10, AC-16: active, pause + reminder and completed ${withNotices(set)}: every control can be brought fully into view, none overlap, pause, resume and back need no scrolling`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterFrameWithNotices(page, set);
      const problems: string[] = [];
      for (const v of SMALL_PHONE_VIEWPORTS) {
        await resizeTo(page, v, 200);
        for (const id of NOTICE_FRAMES) {
          await arriveInFrameState(page, id);
          const items = await measureTargets(page);
          const expected = [...FRAME_CONTROLS[id], ...set.map(() => UI.noticeDismiss)].sort();
          // Exactly the controls the state has: a control hidden to make room is a lost control too.
          expect(items.map((i) => i.label.replace(/^\w+ «(.*)»$/, '$1')).sort(), where(id, v, 200)).toEqual(
            expected,
          );
          for (const i of items)
            if (!i.reachable)
              problems.push(`${where(id, v, 200)}: ${i.label} cannot be brought fully into view`);
          for (const name of PINNED_CONTROLS[id])
            if (!items.some((i) => i.label === `button «${name}»` && i.inViewNow))
              problems.push(`${where(id, v, 200)}: «${name}» is not in view without scrolling`);
          for (const pair of overlappingPairs(items)) problems.push(`${where(id, v, 200)}: overlap ${pair}`);
        }
      }
      await setTextSize(page, 100);
      expect(problems, `smaller phones ${withNotices(set)}`).toEqual([]);
    });
});

// ---------------------------------------------------------------------------------------------------------------------
// The screens outside the game frame with 0, 1 and 2 storage notices (T-914; WCAG 2.2 AA 1.4.4). Two layouts are fine: a middle
// that keeps room for its content, or everything below «Назад» scrolling. The checks ask only what the player sees and reaches.

const LONGEST_ROOM = 'room:vantazhnyi';
const OTHER_ROOMS = ['room:plata', 'room:pult', 'room:energokontakty', 'room:manipuliator'] as const;
const SCREENS = ['station', LONGEST_ROOM, 'history', 'settings'] as const;
const SCREEN_TEXT_SIZES = [100, 150, 200] as const;
const SCREEN_VIEWPORTS: readonly Size[] = [...VIEWPORTS, ...SAFARI_TOOLBAR_VIEWPORTS];
/** The least room for the content: the phones, at large text. */
const TIGHT_SIZES = PHONES.flatMap((v) => ([150, 200] as const).map((text) => ({ v, text })));

/** Texts (src/i18n/uk.ts) and controls of each screen; the heading and the notices' texts are always read too. */
function screenContent(id: NoticeScreenId): { texts: readonly string[]; controls: readonly string[] } {
  switch (id) {
    case 'station':
      return {
        texts: ['Станцію ще не відремонтовано', 'Відсіки станції'],
        controls: [
          'ремонт',
          ...Object.values(ROOM_NAMES),
          UI.history,
          UI.settings,
          'Перевірочне завдання (тестовий режим)',
        ],
      };
    case 'history':
      return {
        texts: ['Тут з’являтимуться завершені завдання. Почни ремонт, коли захочеш.'],
        controls: [UI.back],
      };
    case 'settings':
      return {
        texts: [
          'Ця гра доповнює, але не замінює програму вправ, узгоджену з твоїм фахівцем.',
          'Типово відповідає налаштуванням пристрою.',
        ],
        controls: [UI.back, 'Зменшити анімацію'],
      };
    default:
      return {
        texts: [
          'Цей відсік ще ремонтують. Гра тут з’явиться згодом, а поки можна зазирнути до інших відсіків.',
        ],
        controls: [UI.back, UI.toStation],
      };
  }
}

/** Scrolls every region of the page to its start or end. */
async function scrollAll(page: Page, to: 'start' | 'end'): Promise<void> {
  await page.evaluate((target) => {
    for (const el of Array.from(document.querySelectorAll('body *')))
      if (target === 'start') el.scrollTop = 0;
      else if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
  }, to);
}

/** Problems of screen `id` at one size; the page must show it already. */
async function noticeScreenProblems(
  page: Page,
  id: NoticeScreenId,
  v: Size,
  text: TextSize,
  notices: number,
): Promise<string[]> {
  const at = where(id, v, text);
  const problems: string[] = [];
  const { texts, controls } = screenContent(id);
  await scrollAll(page, 'start');

  const view = await frameView(page, texts);
  // Smaller phones: everything must be reachable, the size of the region is not fixed.
  const roomRequired = !SMALL_PHONE_VIEWPORTS.some((s) => sameSize(s, v));
  if (roomRequired && view.middleHeight < view.roomNeeded - TOLERANCE)
    problems.push(
      `${at}: the content region shows ${view.middleHeight.toFixed(0)} px, a control plus a line of text need ${view.roomNeeded.toFixed(0)} px`,
    );
  for (const u of view.unreadable) problems.push(`${at}: cannot be scrolled fully into view: ${u}`);
  for (const s of view.spilled) problems.push(`${at}: the label of «${s}» spills out of its button`);

  // No visual change at 100% text at the AC-12 sizes: header and footer are fixed bars there.
  const usual = text === 100 && VIEWPORTS.some((s) => sameSize(s, v));
  problems.push(...(await layoutProblems(page, id, v, text, { bars: usual ? 'fixed' : 'free' })));

  // A control hidden to make room is a lost control too.
  const labels = (await measureTargets(page)).map((i) => i.label);
  for (const name of controls)
    if (!labels.some((l) => l.includes(name))) problems.push(`${at}: «${name}» is not shown`);
  const expected = controls.length + notices;
  if (labels.length !== expected)
    problems.push(`${at}: ${String(labels.length)} controls, expected ${String(expected)}`);

  if (id !== 'station')
    for (const to of ['start', 'end'] as const) {
      await scrollAll(page, to);
      const back = (await measureTargets(page)).find((i) => i.label === `button «${UI.back}»`);
      if (back?.inViewNow !== true)
        problems.push(`${at}: «${UI.back}» is not in view with the content scrolled to its ${to}`);
    }
  await scrollAll(page, 'start');
  return problems;
}

test.describe('AC-13, AC-12, AC-10: station, rooms, history and settings stay readable and usable with 0, 1 and 2 storage notices (T-914)', () => {
  for (const set of FRAME_NOTICE_SETS) {
    for (const id of SCREENS)
      test(`AC-13, AC-12, AC-10: ${id} ${withNotices(set)}: room for the content, all text readable, every control reachable${id === 'station' ? '' : ', «Назад» in view'} at 100%, 150% and 200% text`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await setViewport(page, PHONE_PORTRAIT);
        await enterStationWithNotices(page, set);
        await goToScreen(page, id);
        const problems: string[] = [];
        for (const v of SCREEN_VIEWPORTS)
          for (const text of SCREEN_TEXT_SIZES) {
            await resizeTo(page, v, text);
            problems.push(...(await noticeScreenProblems(page, id, v, text, set.length)));
          }
        await setTextSize(page, 100);
        expect(problems, `the screen "${id}" ${withNotices(set)}`).toEqual([]);
      });

    test(`AC-13, AC-12, AC-10: the other four rooms ${withNotices(set)}: the same on phones at 150% and 200% text`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterStationWithNotices(page, set);
      const problems: string[] = [];
      for (const id of OTHER_ROOMS) {
        await goToScreen(page, id);
        for (const { v, text } of TIGHT_SIZES) {
          await resizeTo(page, v, text);
          problems.push(...(await noticeScreenProblems(page, id, v, text, set.length)));
        }
      }
      await setTextSize(page, 100);
      expect(problems, `the other rooms ${withNotices(set)}`).toEqual([]);
    });

    test(`AC-13, AC-10: smaller phones at 200% text ${withNotices(set)}: every control and all text of the station, rooms, history and settings can be brought into view, «Назад» needs no scrolling`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await setViewport(page, PHONE_PORTRAIT);
      await enterStationWithNotices(page, set);
      const problems: string[] = [];
      for (const id of [...SCREENS, ...OTHER_ROOMS]) {
        await goToScreen(page, id);
        for (const v of SMALL_PHONE_VIEWPORTS) {
          await resizeTo(page, v, 200);
          problems.push(...(await noticeScreenProblems(page, id, v, 200, set.length)));
        }
      }
      await setTextSize(page, 100);
      expect(problems, `smaller phones ${withNotices(set)}`).toEqual([]);
    });
  }
});

test.describe('AC-12: two-column control column', () => {
  test(`AC-12: game-active with marker at 844×390, 100% text: the control column never scrolls and its content is ≤ ${String(CONTROL_COLUMN_BUDGET)} px`, async ({
    page,
  }) => {
    await setViewport(page, PHONE_LANDSCAPE);
    await enterState(page, 'game-active');
    const column = await page.evaluate(() => {
      const header = document.querySelector('main header');
      const col = header?.parentElement ?? null;
      if (col === null) return null;
      const cs = getComputedStyle(col);
      const r = col.getBoundingClientRect();
      const gap = parseFloat(cs.rowGap) || 0;
      // In-flow items of the column top to bottom: marker, buttons (the reset group counts as its button).
      const items = Array.from<Element>(col.querySelectorAll('button'))
        .concat(
          Array.from(col.querySelectorAll('p, span, div')).filter(
            (e) => e.textContent.trim() === 'ТЕСТОВИЙ РЕЖИМ' && e.children.length === 0,
          ),
        )
        .map((e) => {
          const b = e.getBoundingClientRect();
          return {
            name: (e.getAttribute('aria-label') ?? e.textContent).trim(),
            top: b.top,
            bottom: b.bottom,
            height: b.height,
          };
        })
        .filter((i) => i.height > 0)
        .sort((a, b) => a.top - b.top);
      const last = items[items.length - 1];
      const beforeLast = items[items.length - 2];
      const first = items[0];
      // Natural content height: everything above the bottom-pushed last item («До станції»), plus one item gap and the last item.
      const content =
        first === undefined || last === undefined || beforeLast === undefined
          ? 0
          : beforeLast.bottom - first.top + gap + last.height;
      return {
        layoutTwoColumns: cs.display !== 'contents' && cs.flexDirection === 'column',
        overflowY: cs.overflowY,
        scrollOverflow: col.scrollHeight - col.clientHeight,
        bottom: r.bottom,
        lastBottom: last?.bottom ?? 0,
        lastName: last?.name ?? '',
        hasMarker: items.some((i) => i.name === 'ТЕСТОВИЙ РЕЖИМ'),
        content,
      };
    });
    expect(column, 'AC-12: the control column exists (parent of the frame header)').not.toBeNull();
    expect(column?.layoutTwoColumns, 'AC-12: 844×390 uses the two-column layout').toBe(true);
    expect(column?.hasMarker, 'AC-12: the marker is the first item of the control column').toBe(true);
    expect(column?.overflowY, 'AC-12: the control column is not a scroller').not.toMatch(/auto|scroll/);
    expect(
      column?.scrollOverflow ?? 1,
      'AC-12: the control column content does not overflow',
    ).toBeLessThanOrEqual(TOLERANCE);
    expect(column?.lastName, `AC-12: «${UI.toStation}» is the last item`).toBe(UI.toStation);
    expect(column?.lastBottom ?? Infinity, 'AC-12: the last item ends inside the column').toBeLessThanOrEqual(
      (column?.bottom ?? 0) + TOLERANCE,
    );
    expect(
      column?.content ?? Infinity,
      `AC-12: control column content ≤ ${String(CONTROL_COLUMN_BUDGET)} px`,
    ).toBeLessThanOrEqual(CONTROL_COLUMN_BUDGET);
  });
});

test.describe('AC-12: static checks (orientation, fullscreen, safe area)', () => {
  test('AC-12: the production bundle never locks orientation or requests fullscreen', () => {
    const assets = join(process.cwd(), 'dist', 'assets');
    const files = readdirSync(assets).filter((f) => f.endsWith('.js'));
    expect(files.length, 'precondition: `npm run build` produced dist/assets/*.js').toBeGreaterThan(0);
    for (const f of files) {
      const code = readFileSync(join(assets, f), 'utf8');
      expect(code, `AC-12: no orientation.lock in dist/assets/${f}`).not.toMatch(/orientation\s*\.\s*lock/);
      expect(code, `AC-12: no requestFullscreen in dist/assets/${f}`).not.toMatch(
        /requestFullscreen|webkitRequestFullScreen/i,
      );
    }
    const html = readFileSync(join(process.cwd(), 'dist', 'index.html'), 'utf8');
    expect(html, 'AC-12: the built page keeps viewport-fit=cover').toMatch(
      /<meta[^>]+name="viewport"[^>]+viewport-fit=cover/,
    );
  });

  test('AC-12: viewport meta has viewport-fit=cover and does not disable zoom', async ({ page }) => {
    await enterState(page, 'station');
    const content = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(content, 'AC-12: viewport-fit=cover').toContain('viewport-fit=cover');
    expect(content, 'AC-13: zoom is never disabled').not.toMatch(/user-scalable\s*=\s*no|maximum-scale/);
  });

  test('AC-12: the app shell pads every side with env(safe-area-inset-*)', async ({ page }) => {
    await enterState(page, 'station');
    for (const side of ['top', 'right', 'bottom', 'left'])
      expect(
        (await specifiedValues(page, '.app-shell', `padding-${side}`)).join(' | ') +
          (await specifiedValues(page, '.app-shell', 'padding')).join(' | '),
        `AC-12: shell padding-${side} uses env(safe-area-inset-${side})`,
      ).toContain(`env(safe-area-inset-${side})`);
  });

  for (const id of ['station', 'game-active', 'reset-dialog'] as const)
    test(`AC-12: ${id}: every visible test-mode marker is in flow inside a safe-area padded box (shell or dialog)`, async ({
      page,
    }) => {
      for (const v of [PHONE_PORTRAIT, PHONE_LANDSCAPE]) {
        await setViewport(page, v);
        if (v === PHONE_PORTRAIT) await enterState(page, id);
        const markers = await page.evaluate((marker) => {
          const usesSafeArea = (el: Element): boolean => {
            for (const sheet of Array.from(document.styleSheets)) {
              let rules: CSSRuleList;
              try {
                rules = sheet.cssRules;
              } catch {
                continue;
              }
              const stack = Array.from(rules);
              while (stack.length > 0) {
                const rule = stack.pop();
                if (rule instanceof CSSStyleRule) {
                  let match: boolean;
                  try {
                    match = el.matches(rule.selectorText);
                  } catch {
                    match = false;
                  }
                  if (match && rule.style.cssText.includes('env(safe-area-inset-')) return true;
                }
                if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule)
                  stack.push(...Array.from(rule.cssRules));
              }
            }
            return false;
          };
          return Array.from(document.querySelectorAll('body *'))
            .filter((e) => e.children.length === 0 && e.textContent.trim() === marker)
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            })
            .map((e) => {
              let padded = false;
              for (let p = e.parentElement; p !== null; p = p.parentElement)
                if (usesSafeArea(p)) padded = true;
              return { position: getComputedStyle(e).position, padded };
            });
        }, UI.marker);
        const at = `${id} @ ${sizeLabel(v)}`;
        expect(markers.length, `AC-12: ${at}: a marker is visible`).toBeGreaterThan(0);
        for (const m of markers) {
          expect(m.position, `AC-12: ${at}: the marker is in flow (not fixed/absolute)`).toMatch(
            /static|relative/,
          );
          expect(
            m.padded,
            `AC-12: ${at}: the marker sits inside a box padded with env(safe-area-inset-*)`,
          ).toBe(true);
        }
      }
    });
});
