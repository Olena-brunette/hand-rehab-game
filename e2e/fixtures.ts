// Base e2e fixtures (plan "e2e/", contracts/rehab-test-api.md, constitution III/IV/VII). Infrastructure for AC-12, AC-13, AC-14.
// Every spec imports `test` and `expect` from here, never from '@playwright/test' directly, so the network guard always runs.
//
// Servers (playwright.config.ts `webServer`): the dev server on 5180 serves test mode (`?input=sim` needs the DEV build),
// the preview server on 4180 serves the production build (no test mode).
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
});

/** Opens the app in test mode (`/?input=sim` on the dev server) and waits until `window.__rehabTest` v1 is installed. */
export async function openSim(page: Page, path = '/'): Promise<void> {
  const url = new URL(path, DEV_URL);
  url.searchParams.set('input', 'sim');
  await page.goto(url.toString());
  await page.waitForFunction(() => window.__rehabTest?.version === 1);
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
