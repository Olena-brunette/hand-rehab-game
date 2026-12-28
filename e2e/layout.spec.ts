// Responsive layout e2e (T-101; spec AC-12; plan v3 "Key mechanisms" → Layout, Dialogs and "AC traceability" row AC-12;
// contracts/game-module.md "Frame layout", "Pinned frame metrics"; contracts/rehab-test-api.md "Activation" (marker placement)).
// Every state of the state set S (e2e/fixtures.ts `STATE_SET`) is entered once in test mode (`/?input=sim` on the dev server) and
// then measured at the five viewports of constitution VII, each at 100% and 200% text (root font size, research.md). The static
// checks read `dist/`, so `npm run build` must run first. Emulated results (WebKit, touch) are emulation, not a device.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Page } from '@playwright/test';

import {
  enterState,
  expect,
  expectInWalkState,
  measureTargets,
  type NamedViewport,
  overlappingPairs,
  setTextSize,
  setViewport,
  specifiedValues,
  state,
  STATE_SET,
  test,
  UI,
  VIEWPORTS,
  walkState,
} from './fixtures';

const TEXT_SIZES = [100, 200] as const;
type TextSize = (typeof TEXT_SIZES)[number];

const PHONE_PORTRAIT = { width: 390, height: 844 } as const;
const PHONE_LANDSCAPE = { width: 844, height: 390 } as const;
const PAUSE_VIEWPORTS = [PHONE_LANDSCAPE, PHONE_PORTRAIT] as const;
/** contracts/game-module.md "Pinned frame metrics": control column budget at 844×390, 100% text. */
const CONTROL_COLUMN_BUDGET = 357;
const TOLERANCE = 1;

const sizeLabel = (v: { width: number; height: number }): string => `${String(v.width)}×${String(v.height)}`;
const where = (stateId: string, v: { width: number; height: number }, text: TextSize): string =>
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

/** Problems of one state at one size (empty = AC-12 holds there). */
async function layoutProblems(
  page: Page,
  stateId: string,
  v: NamedViewport,
  text: TextSize,
): Promise<string[]> {
  const s = walkState(stateId);
  const at = where(stateId, v, text);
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
      if (bar.insideScroller) problems.push(`${at}: <${bar.tag}> is inside the scrolling middle`);
      if (bar.overflowX > TOLERANCE || bar.overflowY > TOLERANCE)
        problems.push(
          `${at}: <${bar.tag}> overflows instead of wrapping (x +${String(bar.overflowX)}, y +${String(bar.overflowY)})`,
        );
    }
    for (const i of targets)
      if (i.bar !== null && !i.inViewNow)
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
        if (p.layout === 'stacked' && !p.inHeader)
          problems.push(`${at}: stacked layout, task progress is not in the fixed header${when}`);
        if (p.layout === 'two-columns' && !p.endsTitleRow)
          problems.push(`${at}: two columns, task progress does not end the sticky title row${when}`);
      }
    }
    await scrollMiddle(page, 0);
  }
  return problems;
}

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
