// Base e2e fixtures (plan "e2e/", contracts/rehab-test-api.md, constitution III/IV/VII). Infrastructure for AC-12, AC-13, AC-14.
// Every spec imports `test` and `expect` from here, never from '@playwright/test' directly, so the network guard always runs.
//
// Servers (playwright.config.ts `webServer`): the dev server on 5180 serves test mode (`?input=sim` needs the DEV build),
// the preview server on 4180 serves the production build (no test mode).
import { writeFile } from 'node:fs/promises';

import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

export { expect };

// Types of contracts/rehab-test-api.md v1, written from the contract (not imported from src/: the e2e program is a node
// project without JSX, and the tests check the app against the contract, not against its own types).
export type GameId = 'plata' | 'pult' | 'energokontakty' | 'manipuliator' | 'vantazhnyi';
export type ModuleId = GameId | 'check';
export type LifecycleState = 'ready' | 'active' | 'paused' | 'completed' | 'interrupted';
export type ScreenName = 'station' | 'room' | 'game' | 'history' | 'settings';
export type NoticeKind = 'storage-unavailable' | 'write-failed' | 'read-failed' | 'unsupported-version';

export interface RehabTestState {
  version: 1;
  mode: 'sim';
  screen: { name: ScreenName; gameId: GameId | null };
  dialog: null | { kind: 'reset-confirm' | 'repeat-confirm'; gameId: GameId };
  reminderOpen: boolean;
  task: null | {
    gameId: GameId;
    moduleId: ModuleId;
    taskId: string;
    lifecycle: LifecycleState;
    level: number;
    seed: number;
    generatorVersion: number;
    progress: { done: number; total: number };
  };
  games: Record<
    GameId,
    { level: number; lifecycle: LifecycleState | null; historyCount: number; underRepair: boolean }
  >;
  repair: { points: number; text: string };
  notices: { visible: NoticeKind[]; dismissed: NoticeKind[] };
  storage: { db: string; backend: 'indexeddb' | 'memory'; pendingWrites: number; quarantined: number };
  reducedMotion: { effective: boolean; override: boolean | null };
  focus: { role: string | null; name: string | null };
  nav: { depth: 0 | 1 };
}

/** Contract input event as seen from e2e (contracts/input-source.md); kept open so later features can add kinds. */
export interface SimInputEvent {
  type: string;
  [key: string]: unknown;
}

export interface RehabTestApi {
  readonly version: 1;
  getState(): RehabTestState;
  whenIdle(): Promise<void>;
  reset(): Promise<void>;
  openCheckTask(gameId?: GameId): void;
  input(e: SimInputEvent): void;
  completeTask(): void;
  loseTracking(): void;
  restoreTracking(): void;
  simulateStorageFailure?(kind: 'write' | 'none'): void;
  corruptSavedData?(
    kind: 'invalid-record' | 'future-record-version' | 'future-db-version',
    gameId?: GameId,
  ): Promise<void>;
}

declare global {
  interface Window {
    __rehabTest?: RehabTestApi;
  }
}

/** Dev build: test mode is available here with `?input=sim`. */
export const DEV_URL = 'http://localhost:5180';
/** Production build (`vite preview` of `dist/`): `window.__rehabTest` must be undefined here. */
export const PREVIEW_URL = 'http://localhost:4180';

/** The five viewports of constitution VII / plan "Testing" (portrait and landscape phone, tablet both ways, desktop). */
export const VIEWPORTS = [
  { name: 'phone-portrait', width: 390, height: 844 },
  { name: 'phone-landscape', width: 844, height: 390 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;
export type NamedViewport = (typeof VIEWPORTS)[number];

/** What iPhone Safari leaves of 390×844 / 844×390 while its toolbars show (Playwright's iPhone 13 profiles; T-912). */
export const SAFARI_TOOLBAR_VIEWPORTS = [
  { name: 'safari-landscape', width: 750, height: 342 },
  { name: 'safari-portrait', width: 390, height: 664 },
] as const;
/** Smaller phones, swept at 200% text: every control must be reachable there (T-912). */
export const SMALL_PHONE_VIEWPORTS = [
  { name: 'small-portrait', width: 360, height: 640 },
  { name: 'small-landscape-toolbars', width: 667, height: 331 },
  { name: 'small-portrait-toolbars', width: 375, height: 553 },
  { name: 'small-landscape', width: 667, height: 375 },
] as const;

/** WCAG 2.2 AA rule tags for axe (AC-13). */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** True for URLs that stay on this machine. Non-network schemes (data:, blob:, about:) are not requests to anyone. */
export function isLocalUrl(raw: string): boolean {
  const url = new URL(raw);
  if (
    url.protocol !== 'http:' &&
    url.protocol !== 'https:' &&
    url.protocol !== 'ws:' &&
    url.protocol !== 'wss:'
  )
    return true;
  return LOCAL_HOSTS.has(url.hostname);
}

interface Fixtures {
  /** Non-localhost requests made during the test; the guard aborts them and fails the test at teardown. */
  externalRequests: string[];
  /** Attaches the DOM of every open page to a failed test (the config records no trace, T-916). */
  domOnFailure: undefined;
}

export const test = base.extend<Fixtures>({
  // Network guard (constitution III, plan "Constitution Check" III): no request ever leaves localhost.
  // `auto: true` installs it for every test, before the test body opens any page.
  externalRequests: [
    async ({ context }, use) => {
      const external: string[] = [];
      await context.route('**/*', async (route) => {
        const url = route.request().url();
        if (isLocalUrl(url)) {
          await route.fallback();
          return;
        }
        external.push(url);
        await route.abort('blockedbyclient');
      });
      await use(external);
      expect(external, 'network guard: requests outside localhost (constitution III)').toEqual([]);
    },
    { auto: true },
  ],
  // With the screenshot of the config and the error this is what a failure leaves. The dev server inlines the CSS, so the file opens
  // with its styles.
  domOnFailure: [
    async ({ context }, use, testInfo) => {
      await use(undefined);
      if (testInfo.status === testInfo.expectedStatus) return;
      for (const [i, page] of context.pages().entries()) {
        const body = await page.content().catch((e: unknown) => `<!-- no DOM snapshot: ${String(e)} -->`);
        // A file in the test's own folder, next to the screenshot; an attached body would only be in the HTML report.
        const name = `dom-${String(i + 1)}.html`;
        const file = testInfo.outputPath(name);
        await writeFile(file, body);
        await testInfo.attach(name, { path: file, contentType: 'text/html' });
      }
    },
    { auto: true },
  ],
});

/** Opens the app in test mode (`/?input=sim` on the dev server) and waits until `window.__rehabTest` v1 is installed. */
export async function openSim(page: Page, path = '/'): Promise<void> {
  const url = new URL(path, DEV_URL);
  url.searchParams.set('input', 'sim');
  await page.goto(url.toString());
  await page.waitForFunction(() => window.__rehabTest?.version === 1, undefined, { polling: 20 });
}

/** Synchronous `getState()` snapshot of the test API (contracts/rehab-test-api.md). */
export async function state(page: Page): Promise<RehabTestState> {
  return page.evaluate(() => {
    const api = window.__rehabTest;
    if (api === undefined) throw new Error('[rehab] e2e: window.__rehabTest is not installed (use openSim)');
    return api.getState();
  });
}

/** Resolves after pending saves are committed (or failed). */
export async function whenIdle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const api = window.__rehabTest;
    if (api === undefined) throw new Error('[rehab] e2e: window.__rehabTest is not installed (use openSim)');
    await api.whenIdle();
  });
}

/**
 * Waits before a press on a confirm button that discards something («Скинути рівень», «Почати знову»): it ignores a press that
 * follows the previous one by less than 500 ms (T-918, contracts/game-module.md "Which presses count").
 */
export async function pauseBeforeConfirm(page: Page): Promise<void> {
  await page.waitForTimeout(600);
}

/** Deletes only the sim data and shows the station (`__rehabTest.reset()`). */
export async function resetSim(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const api = window.__rehabTest;
    if (api === undefined) throw new Error('[rehab] e2e: window.__rehabTest is not installed (use openSim)');
    await api.reset();
  });
}

/** Runs axe with the WCAG 2.2 AA tags and asserts zero violations; `label` names the state in the failure message. */
export async function expectNoAxeViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact ?? 'n/a'}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(summary, `axe violations in state "${label}"`).toEqual([]);
}

// =====================================================================================================================
// State walker and layout/a11y measurements (T-100; plan v3 "AC traceability": state set S, rows AC-12, AC-13).
// Every state is reached from a fresh sim start through the player's path (clicks by role and name) plus the test API where the
// contract provides it (`openCheckTask`, `simulateStorageFailure`, `corruptSavedData`). Strings are the real dictionary values of
// src/i18n/uk.ts, copied here so the walker drives what the player sees.

/** Dictionary strings the walker needs (src/i18n/uk.ts). */
export const UI = {
  back: 'Назад',
  toStation: 'До станції',
  start: 'Почати',
  pause: 'Пауза',
  repeat: 'Повторити',
  reset: 'Почати з першого рівня',
  resume: 'Продовжити',
  nextLevel: 'Наступний рівень',
  reminderClose: 'Зрозуміло',
  step: 'Зробити крок',
  history: 'Історія',
  settings: 'Налаштування',
  marker: 'ТЕСТОВИЙ РЕЖИМ',
  noticeDismiss: 'Закрити повідомлення',
  resetDialogTitle: 'Почати з першого рівня?',
  repeatDialogTitle: 'Почати завдання знову?',
  startHint: 'Щоб почати, натисни «Почати».',
  continueHint: 'Щоб продовжити, натисни «Продовжити».',
} as const;

/** Room names in station order (AC-2). */
export const ROOM_NAMES: Record<GameId, string> = {
  plata: 'Плата',
  pult: 'Пульт керування',
  energokontakty: 'Енергоконтакти',
  manipuliator: 'Маніпулятор',
  vantazhnyi: 'Вантажний відсік',
};
const GAME_IDS: readonly GameId[] = ['plata', 'pult', 'energokontakty', 'manipuliator', 'vantazhnyi'];
const NOTICE_KINDS: readonly NoticeKind[] = [
  'storage-unavailable',
  'write-failed',
  'read-failed',
  'unsupported-version',
];

/** One member of the state set S. `frame` = the game frame is shown (task progress must be visible). */
export interface WalkState {
  readonly id: string;
  readonly frame: boolean;
  readonly dialog: 'reset-confirm' | 'repeat-confirm' | null;
  readonly reminder: boolean;
  readonly lifecycle: LifecycleState | null;
}

const frameState = (
  id: string,
  lifecycle: LifecycleState,
  extra: Partial<Pick<WalkState, 'dialog' | 'reminder'>> = {},
): WalkState => ({ id, frame: true, dialog: null, reminder: false, lifecycle, ...extra });
const screenState = (id: string): WalkState => ({
  id,
  frame: false,
  dialog: null,
  reminder: false,
  lifecycle: null,
});

/**
 * State set S (plan v3 "AC traceability"): station, room ×5, history, settings, game `ready`, `active`, `active`+reminder,
 * pause screen + reminder, pause screen, `completed`, repeat dialog, reset dialog, each notice kind (4). 20 states.
 */
export const STATE_SET: readonly WalkState[] = [
  screenState('station'),
  ...GAME_IDS.map((id) => screenState(`room:${id}`)),
  screenState('history'),
  screenState('settings'),
  frameState('game-ready', 'ready'),
  frameState('game-active', 'active'),
  frameState('game-active-reminder', 'active', { reminder: true }),
  frameState('pause-reminder', 'paused', { reminder: true }),
  frameState('pause', 'paused'),
  frameState('game-completed', 'completed'),
  frameState('repeat-dialog', 'active', { dialog: 'repeat-confirm' }),
  frameState('reset-dialog', 'ready', { dialog: 'reset-confirm' }),
  ...NOTICE_KINDS.map((kind) => screenState(`notice:${kind}`)),
];

/** A left task the player comes back to (AC-7). Not a member of the plan's set S; `enterState` and `walkState` know it (T-917). */
const INTERRUPTED_STATE = frameState('game-interrupted', 'interrupted');

export function walkState(id: string): WalkState {
  const found = [...STATE_SET, INTERRUPTED_STATE].find((s) => s.id === id);
  if (found === undefined) throw new Error(`[rehab] e2e: unknown walk state "${id}"`);
  return found;
}

function roleButton(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function pollScreen(page: Page, name: ScreenName, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).screen.name, { message }).toBe(name);
}

async function pollLifecycle(page: Page, lifecycle: LifecycleState, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null, { message }).toBe(lifecycle);
}

async function pollReminder(page: Page, open: boolean, message: string): Promise<void> {
  await expect.poll(async () => (await state(page)).reminderOpen, { message }).toBe(open);
}

async function walkFreshStation(page: Page): Promise<void> {
  await openSim(page);
  await resetSim(page);
  await pollScreen(page, 'station', 'walker: fresh sim start shows the station');
}

async function walkOpenTask(page: Page, gameId: GameId = 'plata'): Promise<void> {
  await page.evaluate((id) => {
    window.__rehabTest?.openCheckTask(id);
  }, gameId);
  await expect
    .poll(async () => (await state(page)).screen, { message: `walker: the check task opens in ${gameId}` })
    .toEqual({ name: 'game', gameId });
  await pollLifecycle(page, 'ready', `walker: the ${gameId} check task is ready`);
}

/** ready → «Почати» → active with the reminder open (AC-5). */
async function walkStart(page: Page): Promise<void> {
  await roleButton(page, UI.start).click();
  await pollLifecycle(page, 'active', `walker: «${UI.start}» starts the task`);
  await pollReminder(page, true, 'walker: «Почати» opens the reminder');
}

async function walkCloseReminder(page: Page): Promise<void> {
  await roleButton(page, UI.reminderClose).click();
  await pollReminder(page, false, `walker: «${UI.reminderClose}» closes the reminder`);
}

async function walkStep(page: Page): Promise<void> {
  const before = (await state(page)).task?.progress.done ?? 0;
  await roleButton(page, UI.step).click();
  await expect
    .poll(async () => (await state(page)).task?.progress.done, { message: 'walker: one step is credited' })
    .toBe(before + 1);
}

/** «До станції», then the same task again: focus and scroll are what the player gets on opening the frame. */
async function walkLeaveAndReturn(page: Page, lifecycle: LifecycleState): Promise<void> {
  await press(page, UI.toStation);
  await pollScreen(page, 'station', 'walker: «До станції» returns to the station');
  await page.evaluate(() => {
    window.__rehabTest?.openCheckTask('plata');
  });
  await pollScreen(page, 'game', 'walker: the check task opens again');
  await pollLifecycle(page, lifecycle, `walker: the reopened task is ${lifecycle}`);
}

async function walkReload(page: Page): Promise<void> {
  await whenIdle(page);
  await page.reload();
  await page.waitForFunction(() => window.__rehabTest?.version === 1, undefined, { polling: 20 });
  await pollScreen(page, 'station', 'walker: the reload shows the station');
}

async function walkNotice(page: Page, kind: NoticeKind): Promise<void> {
  switch (kind) {
    case 'storage-unavailable':
      // No IndexedDB on this device: the app falls back to memory (repository `openRecordStore`). Installed before the first load.
      await page.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', {
          configurable: true,
          get() {
            throw new DOMException('IndexedDB disabled by the e2e walker', 'SecurityError');
          },
        });
      });
      await walkFreshStation(page);
      break;
    case 'write-failed':
      await walkFreshStation(page);
      await walkOpenTask(page);
      await walkStart(page);
      await walkCloseReminder(page);
      await page.evaluate(() => {
        window.__rehabTest?.simulateStorageFailure?.('write');
      });
      await walkStep(page);
      await whenIdle(page);
      await roleButton(page, UI.toStation).click();
      await pollScreen(page, 'station', 'walker: «До станції» returns to the station');
      break;
    case 'read-failed':
    case 'unsupported-version': {
      await walkFreshStation(page);
      // A saved pult record with real progress, so there is something to corrupt.
      await walkOpenTask(page, 'pult');
      await walkStart(page);
      await walkCloseReminder(page);
      await walkStep(page);
      await roleButton(page, UI.toStation).click();
      await pollScreen(page, 'station', 'walker: «До станції» returns to the station');
      await whenIdle(page);
      const corrupt: 'invalid-record' | 'future-db-version' =
        kind === 'read-failed' ? 'invalid-record' : 'future-db-version';
      await page.evaluate(async (k) => {
        const api = window.__rehabTest;
        if (api?.corruptSavedData === undefined)
          throw new Error('[rehab] e2e: __rehabTest.corruptSavedData is not available');
        await api.corruptSavedData(k, k === 'invalid-record' ? 'pult' : undefined);
      }, corrupt);
      await walkReload(page);
      break;
    }
  }
  await expect
    .poll(async () => (await state(page)).notices.visible, {
      message: `walker: the ${kind} notice is visible`,
    })
    .toContain(kind);
}

/**
 * Brings a fresh page into state `id` of S (see `STATE_SET`) or `game-interrupted` and asserts through `getState()` that it got there.
 * Call it before changing the viewport or text size: the walker works at any size.
 */
export async function enterState(page: Page, id: string): Promise<void> {
  const target = walkState(id);
  if (id.startsWith('notice:')) {
    await walkNotice(page, id.slice('notice:'.length) as NoticeKind);
    return;
  }
  if (id.startsWith('room:')) {
    const gameId = id.slice('room:'.length) as GameId;
    await walkFreshStation(page);
    await page
      .locator('main')
      .locator('button, a[href]')
      .filter({ hasText: ROOM_NAMES[gameId] })
      .first()
      .click();
    await expect
      .poll(async () => (await state(page)).screen, { message: `walker: room ${gameId} opens` })
      .toEqual({ name: 'room', gameId });
    return;
  }
  await walkFreshStation(page);
  switch (id) {
    case 'station':
      return;
    case 'history':
    case 'settings':
      await page
        .locator('main')
        .getByRole('button', { name: id === 'history' ? UI.history : UI.settings, exact: true })
        .click();
      await pollScreen(page, id, `walker: ${id} opens from the station`);
      return;
  }
  await walkOpenTask(page);
  switch (id) {
    case 'game-ready':
      break;
    case 'reset-dialog':
      await roleButton(page, UI.reset).click();
      break;
    case 'game-active-reminder':
      await walkStart(page);
      break;
    case 'game-active':
      await walkStart(page);
      await walkCloseReminder(page);
      break;
    case 'game-interrupted':
      await walkStart(page);
      await walkCloseReminder(page);
      await walkStep(page);
      await walkLeaveAndReturn(page, 'interrupted');
      break;
    case 'repeat-dialog':
      await walkStart(page);
      await walkCloseReminder(page);
      await walkStep(page); // mid-task: «Повторити» asks for confirmation only once there is progress
      await roleButton(page, UI.repeat).click();
      break;
    case 'game-completed':
      await walkStart(page);
      await walkCloseReminder(page);
      await page.evaluate(() => {
        window.__rehabTest?.completeTask();
      });
      break;
    case 'pause-reminder':
    case 'pause':
      await walkStart(page);
      await walkCloseReminder(page);
      await roleButton(page, UI.pause).click();
      await pollLifecycle(page, 'paused', `walker: «${UI.pause}» opens the pause screen`);
      if (id === 'pause') await walkCloseReminder(page);
      break;
  }
  await expectInWalkState(page, target);
}

// ---------------------------------------------------------------------------------------------------------------------
// Game frame with and without storage notices showing (T-911, T-912; AC-5, AC-10, AC-12, AC-13).

/** Frame states measured with and without notices (ids of `STATE_SET`). */
export type NoticeFrameId = 'game-active' | 'pause-reminder' | 'game-completed';
export type FrameNoticeSet = readonly NoticeKind[];
/** No notice, the longest notice text, and two notices at once (unreadable record at boot, then a failed save). */
export const FRAME_NOTICE_SETS: readonly FrameNoticeSet[] = [
  [],
  ['storage-unavailable'],
  ['read-failed', 'write-failed'],
];

/** Activates a control without needing it on screen, so a broken layout fails the measurement and not the walk to it. */
async function press(page: Page, name: string): Promise<void> {
  await roleButton(page, name).dispatchEvent('click');
}

/** Shows the notices of `set` and opens the check task: active, reminder closed. */
export async function enterFrameWithNotices(page: Page, set: FrameNoticeSet): Promise<void> {
  if (set.length === 0) {
    await walkFreshStation(page);
    await walkOpenTask(page);
    await walkStart(page);
    await walkCloseReminder(page);
  } else if (set[0] === 'storage-unavailable') {
    await walkNotice(page, 'storage-unavailable');
    await walkOpenTask(page);
    await walkStart(page);
    await walkCloseReminder(page);
  } else {
    await walkNotice(page, 'read-failed');
    await walkOpenTask(page);
    await walkStart(page);
    await walkCloseReminder(page);
    await page.evaluate(() => {
      window.__rehabTest?.simulateStorageFailure?.('write');
    });
    await walkStep(page);
    await whenIdle(page);
  }
  await expect
    .poll(async () => [...(await state(page)).notices.visible].sort(), {
      message: `walker: exactly these notices show over the frame: ${set.join(' + ') || 'none'}`,
    })
    .toEqual([...set].sort());
}

/**
 * WebKit scrolls to a newly focused control up to a frame later and then drops any scroll made in between. No player acts within
 * 20 ms of a focus change, but the walker does, so it waits after each arrival and before a step whose scroll
 * position is measured (T-919).
 */
export async function focusScrollSettled(page: Page): Promise<void> {
  await page.waitForTimeout(100);
}

/**
 * Arrives in frame state `id` again from any other state of `NoticeFrameId` at the current viewport and text size, through the
 * frame's own controls, so focus and scroll are what the player gets there (a resize alone would keep the old scroll position).
 */
export async function arriveInFrameState(page: Page, id: NoticeFrameId): Promise<void> {
  const now = await state(page);
  if (now.task?.lifecycle === 'completed') {
    await press(page, UI.repeat);
    await pollLifecycle(page, 'ready', `walker: «${UI.repeat}» makes the task ready`);
    await press(page, UI.start);
    await pollReminder(page, true, 'walker: «Почати» opens the reminder');
    await press(page, UI.reminderClose);
    await pollReminder(page, false, `walker: «${UI.reminderClose}» closes the reminder`);
  } else if (now.task?.lifecycle === 'paused') {
    await press(page, UI.resume);
    await pollLifecycle(page, 'active', `walker: «${UI.resume}» resumes the task`);
  }
  await focusScrollSettled(page);
  if (id === 'game-completed') {
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
  } else {
    await press(page, UI.pause);
    await pollReminder(page, true, `walker: «${UI.pause}» opens the reminder`);
    if (id === 'game-active') {
      await press(page, UI.reminderClose);
      await pollReminder(page, false, `walker: «${UI.reminderClose}» closes the reminder`);
      await press(page, UI.resume);
    }
  }
  await expectInWalkState(page, walkState(id));
  await focusScrollSettled(page);
}

/** Frame states that wait for the player to press the button the start line names (T-917). */
export type HintFrameId = 'game-ready' | 'game-interrupted';

/** Opens the frame in `id` again at the current viewport and text size, from any frame state without a dialog. */
export async function arriveInHintState(page: Page, id: HintFrameId): Promise<void> {
  if (id === 'game-ready' && (await state(page)).task?.lifecycle !== 'ready') {
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await pollLifecycle(page, 'completed', 'walker: the task is completed');
    await press(page, UI.repeat);
    await pollLifecycle(page, 'ready', `walker: «${UI.repeat}» makes the task ready`);
  }
  await walkLeaveAndReturn(page, id === 'game-ready' ? 'ready' : 'interrupted');
  await expectInWalkState(page, walkState(id));
  await focusScrollSettled(page);
}

// ---------------------------------------------------------------------------------------------------------------------
// The screens outside the game frame with and without storage notices showing (T-914; AC-10, AC-12, AC-13).

/** Screens outside the game frame (ids of `STATE_SET`). */
export type NoticeScreenId = 'station' | `room:${GameId}` | 'history' | 'settings';

/** Shows the notices of `set` and leaves the player on the station. */
export async function enterStationWithNotices(page: Page, set: FrameNoticeSet): Promise<void> {
  if (set.length === 0) {
    await walkFreshStation(page);
    return;
  }
  await enterFrameWithNotices(page, set);
  await press(page, UI.toStation);
  await pollScreen(page, 'station', 'walker: «До станції» returns to the station');
}

/** Goes to screen `id` from any other screen outside the frame through «Назад» and the station's own controls, at any size. */
export async function goToScreen(page: Page, id: NoticeScreenId): Promise<void> {
  if ((await state(page)).screen.name !== 'station') {
    await press(page, UI.back);
    await pollScreen(page, 'station', `walker: «${UI.back}» returns to the station`);
  }
  if (id === 'station') return;
  if (id === 'history' || id === 'settings') {
    await press(page, id === 'history' ? UI.history : UI.settings);
    await pollScreen(page, id, `walker: ${id} opens from the station`);
    return;
  }
  const gameId = id.slice('room:'.length) as GameId;
  await page
    .locator('main')
    .getByRole('listitem')
    .getByRole('button')
    .filter({ hasText: ROOM_NAMES[gameId] })
    .dispatchEvent('click');
  await expect
    .poll(async () => (await state(page)).screen, { message: `walker: room ${gameId} opens` })
    .toEqual({ name: 'room', gameId });
}

/** Asserts that the app is in walk state `s` (screen, lifecycle, reminder, dialog), via `getState()`. */
export async function expectInWalkState(page: Page, s: WalkState): Promise<void> {
  if (!s.frame) return;
  await expect
    .poll(
      async () => {
        const st = await state(page);
        return {
          screen: st.screen.name,
          lifecycle: st.task?.lifecycle ?? null,
          reminder: st.reminderOpen,
          dialog: st.dialog?.kind ?? null,
        };
      },
      { message: `walker: in state "${s.id}"` },
    )
    .toEqual({ screen: 'game', lifecycle: s.lifecycle, reminder: s.reminder, dialog: s.dialog });
}

// ---------------------------------------------------------------------------------------------------------------------
// Text size (AC-12, AC-13): 200% is emulated with the root font size and rem-only CSS (research.md "200% text").

/** Text sizes of the tests, in percent; 150% is a usual phone setting between the default and the 200% of WCAG 1.4.4 (T-914). */
export type TextSize = 100 | 150 | 200;

/**
 * Sets the root font size to `percent` of the browser default (100 restores the stylesheet value) and lays the page out.
 * No frame wait: the app's layout is CSS only (container queries, no resize handlers or observers, only colours have transitions),
 * and reading a box makes the browser finish style and layout first, so the next measurement sees the final layout. A layout driven
 * by script would need a frame wait here again.
 */
export async function setTextSize(page: Page, percent: TextSize): Promise<void> {
  await page.evaluate((p) => {
    const root = document.documentElement;
    if (p === 100) root.style.removeProperty('font-size');
    else root.style.setProperty('font-size', `${String(p)}%`, 'important');
    root.getBoundingClientRect();
  }, percent);
}

/**
 * Sets the viewport, waits until the page really has that size (WebKit applies it late, and can keep the old height after a
 * height-only resize) and lays the page out; no frame wait, see `setTextSize`. Polls with a timer, because WebKit sometimes stops
 * delivering animation frames. A test about the app's reaction to the `resize` event has to wait for frames itself.
 */
export async function setViewport(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize({ width: size.width, height: size.height });
  // Nothing is laid out before the first load, and a blank page has no viewport meta (a touch profile reports 980 px).
  if (page.url() === 'about:blank') return;
  await page.waitForFunction(
    ({ width, height }) => {
      if (window.innerWidth !== width || window.innerHeight !== height) return false;
      document.documentElement.getBoundingClientRect();
      return true;
    },
    { width: size.width, height: size.height },
    { polling: 10, timeout: 10_000 },
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Target query and overlap (plan "AC traceability" AC-13; used by AC-12 too).

/** Interactive targets of plan AC-13. */
export const TARGET_QUERY = 'button, a[href], [role=button], [role=switch], input, select, summary';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MeasuredElement {
  /** Short human label: accessible name (aria-label or text) and tag, for failure messages. */
  label: string;
  kind: 'target' | 'marker' | 'progress';
  /** Layout box; for checkbox/radio the union with its `<label>`. */
  box: Box;
  /** The part of `box` that is actually shown: clipped by every overflow ancestor and the viewport (zero size if clipped away). */
  visible: Box;
  /** The fixed bar of the screen the element belongs to (`main header` / `main footer`), by DOM membership. */
  bar: 'header' | 'footer' | null;
  /** Index of the nearest scrolling ancestor in this measurement (-1 = none: the element does not scroll with any region). */
  scroller: number;
  /** Fully inside the viewport and every clipping ancestor after scrolling its own scroller to it (the scroll is undone). */
  reachable: boolean;
  /** Inside the viewport and every clipping ancestor at the current scroll position. */
  inViewNow: boolean;
}

export interface MeasureOptions {
  /** CSS selector of the region to measure; default: the open modal dialog if there is one, else the whole document. */
  scope?: string;
  /** Also measure the test-mode marker line(s) and the task progress text, so they take part in the overlap check. */
  includeTextItems?: boolean;
}

/**
 * Measures the visible service targets (plan AC-13 query; checkbox/radio = union with the label), and optionally the
 * test-mode marker and the task progress (`Готово: … з …`). While a modal dialog is open only the dialog is measured: the rest
 * of the page is inert behind it.
 */
export async function measureTargets(page: Page, options: MeasureOptions = {}): Promise<MeasuredElement[]> {
  return page.evaluate(
    ({ query, scope, includeTextItems, marker }) => {
      type B = { x: number; y: number; width: number; height: number };
      const toBox = (r: DOMRect | B): B => ({ x: r.x, y: r.y, width: r.width, height: r.height });
      const intersect = (a: B, b: B): B => {
        const x = Math.max(a.x, b.x);
        const y = Math.max(a.y, b.y);
        const right = Math.min(a.x + a.width, b.x + b.width);
        const bottom = Math.min(a.y + a.height, b.y + b.height);
        return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
      };
      const union = (a: B, b: B): B => {
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        return {
          x,
          y,
          width: Math.max(a.x + a.width, b.x + b.width) - x,
          height: Math.max(a.y + a.height, b.y + b.height) - y,
        };
      };
      const contains = (outer: B, inner: B): boolean =>
        inner.x >= outer.x - 0.5 &&
        inner.y >= outer.y - 0.5 &&
        inner.x + inner.width <= outer.x + outer.width + 0.5 &&
        inner.y + inner.height <= outer.y + outer.height + 0.5;
      const viewport = (): B => ({
        x: 0,
        y: 0,
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      });
      const clipsOverflow = (el: Element): boolean => {
        const cs = getComputedStyle(el);
        return cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      };
      const scrolls = (el: Element): boolean => {
        const cs = getComputedStyle(el);
        return /(auto|scroll)/.test(cs.overflowY) || /(auto|scroll)/.test(cs.overflowX);
      };
      const shown = (el: Element): boolean => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
      };
      /** Clip chain: ancestors with non-visible overflow, up to (excluding) the root elements. */
      /**
       * Containing-block chain of `el` up to (excluding) body: an ancestor clips or scrolls `el` only if it is on this chain
       * (an absolutely positioned element escapes overflow boxes between it and its positioned ancestor; fixed escapes all).
       */
      const blockChain = (el: Element): Element[] => {
        const out: Element[] = [];
        let cur: Element = el;
        for (;;) {
          const position = getComputedStyle(cur).position;
          if (position === 'fixed') break;
          let next = cur.parentElement;
          if (position === 'absolute')
            while (next !== null && next !== document.body) {
              const cs = getComputedStyle(next);
              if (cs.position !== 'static' || cs.transform !== 'none' || cs.contain.includes('paint')) break;
              next = next.parentElement;
            }
          if (next === null || next === document.body || next === document.documentElement) break;
          out.push(next);
          cur = next;
        }
        return out;
      };
      const clipAncestors = (el: Element): Element[] =>
        blockChain(el).filter((p) => clipsOverflow(p) && getComputedStyle(p).display !== 'contents');
      const visibleBox = (el: Element, box: B): B => {
        let v = intersect(box, viewport());
        for (const a of clipAncestors(el)) v = intersect(v, toBox(a.getBoundingClientRect()));
        return v;
      };
      const fullyShown = (el: Element, box: B): boolean =>
        contains(viewport(), box) &&
        clipAncestors(el).every((a) => contains(toBox(a.getBoundingClientRect()), box));
      const boxOf = (el: Element): B => {
        let b = toBox(el.getBoundingClientRect());
        if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio'))
          for (const l of Array.from(el.labels ?? []))
            if (shown(l)) b = union(b, toBox(l.getBoundingClientRect()));
        return b;
      };
      const labelOf = (el: Element): string => {
        const name =
          el.getAttribute('aria-label') ??
          (el instanceof HTMLInputElement
            ? Array.from(el.labels ?? [])
                .map((l) => l.textContent)
                .join(' ')
            : el.textContent);
        return `${el.tagName.toLowerCase()} «${name.replace(/\s+/g, ' ').trim()}»`;
      };

      const dialog = document.querySelector('dialog[open]');
      const root: ParentNode =
        scope !== null ? (document.querySelector(scope) ?? document) : (dialog ?? document);
      const items: Array<{ el: Element; kind: 'target' | 'marker' | 'progress' }> = [];
      for (const el of Array.from(root.querySelectorAll(query)))
        if (shown(el) && !(el as HTMLElement).inert && el.closest('[inert]') === null)
          items.push({ el, kind: 'target' });
      if (includeTextItems) {
        const walker = document.createTreeWalker(
          root instanceof Document ? root.body : root,
          NodeFilter.SHOW_TEXT,
        );
        const seen = new Set<Element>();
        for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
          const text = (n.textContent ?? '').trim();
          const parent = n.parentElement;
          if (parent === null || seen.has(parent) || !shown(parent)) continue;
          if (parent.closest(query) !== null) continue;
          if (text === marker) {
            seen.add(parent);
            items.push({ el: parent, kind: 'marker' });
          } else if (/^Готово: \d+ з \d+$/.test(text)) {
            seen.add(parent);
            items.push({ el: parent, kind: 'progress' });
          }
        }
      }

      const scrollers: Element[] = [];
      return items.map(({ el, kind }) => {
        const box = boxOf(el);
        let scroller: Element | null = null;
        for (const p of blockChain(el))
          if (scrolls(p)) {
            scroller = p;
            break;
          }
        let scrollerIndex = -1;
        if (scroller !== null) {
          scrollerIndex = scrollers.indexOf(scroller);
          if (scrollerIndex < 0) scrollerIndex = scrollers.push(scroller) - 1;
        }
        const inViewNow = fullyShown(el, box);
        let reachable = inViewNow;
        if (!reachable && scroller !== null) {
          const top = scroller.scrollTop;
          const left = scroller.scrollLeft;
          const winY = window.scrollY;
          const winX = window.scrollX;
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          reachable = fullyShown(el, boxOf(el));
          scroller.scrollTop = top;
          scroller.scrollLeft = left;
          window.scrollTo(winX, winY);
        }
        const barEl = el.closest('main header, main footer');
        return {
          label: labelOf(el),
          kind,
          bar: barEl === null ? null : barEl.tagName === 'HEADER' ? ('header' as const) : ('footer' as const),
          box,
          visible: visibleBox(el, box),
          scroller: scrollerIndex,
          reachable,
          inViewNow,
        };
      });
    },
    {
      query: TARGET_QUERY,
      scope: options.scope ?? null,
      includeTextItems: options.includeTextItems ?? false,
      marker: UI.marker,
    },
  );
}

function boxesIntersect(a: Box, b: Box, tolerance = 0.5): boolean {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > tolerance &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > tolerance
  );
}

/**
 * Pairs that overlap as the player sees them: their visible parts intersect, or (same scroller) their layout boxes intersect,
 * which catches overlaps further down a scrolling region. Returns readable `"a × b"` strings for failure messages.
 */
export function overlappingPairs(items: readonly MeasuredElement[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a === undefined || b === undefined) continue;
      const sameScroller = a.scroller >= 0 && a.scroller === b.scroller;
      if (boxesIntersect(a.visible, b.visible) || (sameScroller && boxesIntersect(a.box, b.box)))
        out.push(`${a.label} × ${b.label}`);
    }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Focus indicator contrast (AC-13): WCAG 2.x relative luminance of the outline colour against the nearest opaque background.

export type Rgba = readonly [number, number, number, number];

/** WCAG relative luminance of an sRGB colour (0–255 channels). */
export function relativeLuminance([r, g, b]: Rgba): number {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio (1–21) of two opaque colours. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface FocusIndicator {
  label: string;
  outlineStyle: string;
  outlineWidthPx: number;
  outline: Rgba;
  /** Resolved background behind the outline: ancestors' backgrounds composited from the nearest opaque one up to the parent. */
  background: Rgba;
  ratio: number;
}

/**
 * Reads the focus indicator of the currently focused element (focus it by keyboard first, so `:focus-visible` applies).
 * The outline is drawn outside the element (offset area), so the background is resolved from its parent upwards; a modal
 * dialog with no opaque ancestor falls back to the page background colour.
 */
export async function focusIndicator(page: Page): Promise<FocusIndicator> {
  const raw = await page.evaluate(() => {
    const el = document.activeElement;
    if (el === null || el === document.body) throw new Error('[rehab] e2e: nothing is focused');
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx === null) throw new Error('[rehab] e2e: no 2d canvas');
    /** Any CSS colour (rgb, oklch, color(), named) → sRGB 0–255 + alpha 0–1, via the canvas. */
    const rgba = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      const a = (d[3] ?? 0) / 255;
      if (a === 0) return [0, 0, 0, 0];
      // getImageData returns premultiplied-then-unpremultiplied values; good enough at 8 bit.
      return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, a];
    };
    const layers: Array<[number, number, number, number]> = [];
    for (let p = el.parentElement; p !== null; p = p.parentElement) {
      const c = rgba(getComputedStyle(p).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let bg: [number, number, number, number] = [255, 255, 255, 1];
    const last = layers[layers.length - 1];
    if (last === undefined || last[3] < 1) {
      const pageBg = rgba(getComputedStyle(document.body).backgroundColor);
      if (pageBg[3] >= 1) bg = pageBg;
    }
    for (const layer of layers.reverse()) {
      const a = layer[3];
      bg = [
        layer[0] * a + bg[0] * (1 - a),
        layer[1] * a + bg[1] * (1 - a),
        layer[2] * a + bg[2] * (1 - a),
        1,
      ];
    }
    const cs = getComputedStyle(el);
    const name = el.getAttribute('aria-label') ?? el.textContent;
    return {
      label: `${el.tagName.toLowerCase()} «${name.replace(/\s+/g, ' ').trim()}»`,
      outlineStyle: cs.outlineStyle,
      outlineWidthPx: parseFloat(cs.outlineWidth) || 0,
      outline: rgba(cs.outlineColor),
      background: bg,
    };
  });
  const outline: Rgba = raw.outline;
  const background: Rgba = raw.background;
  return { ...raw, outline, background, ratio: contrastRatio(outline, background) };
}

// ---------------------------------------------------------------------------------------------------------------------
// CSSOM helper for static checks that computed styles cannot show (e.g. `env(safe-area-inset-*)` resolves to px).

/**
 * Specified values of `property` from every same-origin style rule that matches the element found by `selector`
 * (the dev server serves the source CSS, so `env(...)`, `max(...)` and `var(...)` are kept as written).
 */
export async function specifiedValues(page: Page, selector: string, property: string): Promise<string[]> {
  return page.evaluate(
    ({ sel, prop }) => {
      const el = document.querySelector(sel);
      if (el === null) return [];
      const out: string[] = [];
      const visit = (rules: CSSRuleList): void => {
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSStyleRule) {
            let matches: boolean;
            try {
              matches = el.matches(rule.selectorText);
            } catch {
              matches = false;
            }
            if (matches) {
              const v = rule.style.getPropertyValue(prop);
              if (v !== '') out.push(v);
              // Custom properties used through var(): include the declarations of the same rule for context.
              for (let i = 0; i < rule.style.length; i++) {
                const name = rule.style.item(i);
                if (name.startsWith('--')) out.push(`${name}: ${rule.style.getPropertyValue(name)}`);
              }
            }
          }
          if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule) visit(rule.cssRules);
        }
      };
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          visit(sheet.cssRules);
        } catch {
          // cross-origin sheet: not ours (the network guard forbids them anyway)
        }
      }
      return out;
    },
    { sel: selector, prop: property },
  );
}
