// Storage failure and unreadable saved data e2e (T-076; spec AC-10, A-4, Edge cases; data-model.md "Quarantine", "Safe recovery
// order", "Notices"; plan v3 "AC traceability" row AC-10; contracts/rehab-test-api.md `simulateStorageFailure`, `corruptSavedData`,
// "Guarantees"). Runs in test mode (`/?input=sim` on the dev server, sim DB) from a fresh sim start.
// The raw database contents are read straight from IndexedDB in the page (not through the app), so the test checks what is really
// kept on the device. Strings are the real dictionary values of src/i18n/uk.ts, copied here so the test checks what the player sees.
import type { Locator, Page } from '@playwright/test';

import {
  DEV_URL,
  expect,
  type GameId,
  type NoticeKind,
  openSim,
  resetSim,
  state,
  test,
  whenIdle,
} from './fixtures';

const SIM_DB = 'kosmichna-maisternia-sim';
const PLAYER_DB = 'kosmichna-maisternia';

const FRAME_START = 'Почати';
const REMINDER_CLOSE = 'Зрозуміло';
const STEP = 'Зробити крок';
const TO_STATION = 'До станції';
const BACK = 'Назад';
const RESUME = 'Продовжити';
const NEXT_LEVEL = 'Наступний рівень';
const SETTINGS = 'Налаштування';
const REDUCED_MOTION = 'Зменшити анімацію';

const NOTICE_ICON = 'Увага';
const NOTICE_DISMISS = 'Закрити повідомлення';
const NOTICE_TEXT: Record<NoticeKind, string> = {
  'storage-unavailable':
    'Не вдається зберігати поступ на цьому пристрої. Грати можна, але після закриття сторінки поступ не збережеться.',
  'write-failed': 'Не вдалося зберегти останні зміни. Гра триває, збереження буде повторено.',
  'read-failed': 'Частину збережених даних не вдалося прочитати. Їх відкладено окремо, нічого не видалено.',
  'unsupported-version':
    'Збережені дані створені новішою версією гри. Їх не змінено, а зараз гра працює без збереження.',
};

const ROOM_NAMES: Record<GameId, string> = {
  plata: 'Плата',
  pult: 'Пульт керування',
  energokontakty: 'Енергоконтакти',
  manipuliator: 'Маніпулятор',
  vantazhnyi: 'Вантажний відсік',
};

type CorruptKind = 'invalid-record' | 'future-record-version' | 'future-db-version';

/** Raw IndexedDB contents: every store with its keys and values in key order. */
interface DbDump {
  exists: boolean;
  version: number;
  stores: Record<string, { keys: unknown[]; values: unknown[] }>;
}

interface QuarantineEntry {
  store: string;
  key: unknown;
  raw: unknown;
  reason: string;
  at: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Player path helpers (same paths as e2e/persistence.spec.ts).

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

/** Starts the task if it is new, or resumes it from pause after a reload. */
async function startOrResume(page: Page): Promise<void> {
  const lifecycle = (await state(page)).task?.lifecycle ?? null;
  if (lifecycle === 'ready') {
    await startTask(page);
    return;
  }
  if (lifecycle === 'paused' || lifecycle === 'interrupted') {
    await button(page, RESUME).click();
    await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('active');
    if ((await state(page)).reminderOpen) {
      await button(page, REMINDER_CLOSE).click();
      await expect.poll(async () => (await state(page)).reminderOpen).toBe(false);
    }
  }
}

async function steps(page: Page, count: number): Promise<void> {
  const from = (await state(page)).task?.progress.done ?? 0;
  for (let i = from + 1; i <= from + count; i++) {
    await button(page, STEP).click();
    await expect.poll(async () => (await state(page)).task?.progress.done).toBe(i);
  }
}

async function toStation(page: Page): Promise<void> {
  await button(page, TO_STATION).click();
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

/** Reloads the page (same `?input=sim` URL) and waits until the test API is installed again. */
async function reload(page: Page): Promise<void> {
  await whenIdle(page);
  await page.reload();
  await page.waitForFunction(() => window.__rehabTest?.version === 1);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

/** Reloads at once, without waiting for any pending write (a player pressing reload), then waits for the test API again. */
async function reloadAtOnce(page: Page): Promise<void> {
  await page.reload();
  await page.waitForFunction(() => window.__rehabTest?.version === 1);
  await expect.poll(async () => (await state(page)).screen.name).toBe('station');
}

/** AC-10 "app usable": a room opens from the station and «Назад» returns to it. */
async function expectAppUsable(page: Page, gameId: GameId): Promise<void> {
  await roomControl(page, gameId).first().click();
  await expect
    .poll(async () => (await state(page)).screen.name, { message: 'AC-10: a room still opens' })
    .not.toBe('station');
  await button(page, BACK).click();
  await expect
    .poll(async () => (await state(page)).screen.name, { message: 'AC-10: «Назад» still returns' })
    .toBe('station');
}

// ---------------------------------------------------------------------------------------------------------------------
// Storage test-API methods (contracts/rehab-test-api.md; added in T-077).

async function simulateStorageFailure(page: Page, kind: 'write' | 'none'): Promise<void> {
  await page.evaluate((k) => {
    const api = window.__rehabTest;
    if (api?.simulateStorageFailure === undefined)
      throw new Error('[rehab] e2e: __rehabTest.simulateStorageFailure is not available');
    api.simulateStorageFailure(k);
  }, kind);
}

async function corruptSavedData(page: Page, kind: CorruptKind, gameId?: GameId): Promise<void> {
  await page.evaluate(
    async ([k, id]) => {
      const api = window.__rehabTest;
      if (api?.corruptSavedData === undefined)
        throw new Error('[rehab] e2e: __rehabTest.corruptSavedData is not available');
      await api.corruptSavedData(k, id ?? undefined);
    },
    [kind, gameId ?? null] as const,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Raw IndexedDB access in the page, independent of the app's code.

/** Reads every store of `name` without upgrading it; a missing database reports `exists: false` and is not created. */
async function dumpDb(page: Page, name: string): Promise<DbDump> {
  return page.evaluate(
    (dbName) =>
      new Promise<DbDump>((resolve, reject) => {
        let created = false;
        const req = indexedDB.open(dbName);
        req.onupgradeneeded = () => {
          // Version 0 → the database did not exist; abort so this read never creates it.
          created = true;
          req.transaction?.abort();
        };
        req.onerror = () => {
          if (created) resolve({ exists: false, version: 0, stores: {} });
          else reject(new Error(`[rehab] e2e: cannot open ${dbName}: ${String(req.error)}`));
        };
        req.onsuccess = () => {
          const db = req.result;
          const names = Array.from(db.objectStoreNames);
          const out: DbDump = { exists: true, version: db.version, stores: {} };
          if (names.length === 0) {
            db.close();
            resolve(out);
            return;
          }
          const tx = db.transaction(names, 'readonly');
          for (const s of names) {
            const store = tx.objectStore(s);
            const keys = store.getAllKeys();
            const values = store.getAll();
            tx.addEventListener('complete', () => {
              out.stores[s] = { keys: keys.result, values: values.result as unknown[] };
            });
          }
          tx.oncomplete = () => {
            db.close();
            // Listeners above ran before this handler (registration order), so every store is filled in.
            resolve(out);
          };
          tx.onerror = () => {
            db.close();
            reject(new Error(`[rehab] e2e: cannot read ${dbName}: ${String(tx.error)}`));
          };
        };
      }),
    name,
  );
}

function recordOf(dump: DbDump, store: string, key: unknown): unknown {
  const s = dump.stores[store];
  if (s === undefined) return undefined;
  const i = s.keys.findIndex((k) => JSON.stringify(k) === JSON.stringify(key));
  return i < 0 ? undefined : s.values[i];
}

function quarantineOf(dump: DbDump): QuarantineEntry[] {
  return (dump.stores['quarantine']?.values ?? []) as QuarantineEntry[];
}

/** Opens the player app (normal mode on the dev server) until it has created the player database, then adds a sentinel record. */
async function seedPlayerDb(page: Page): Promise<void> {
  await page.goto(DEV_URL + '/');
  await expect
    .poll(
      async () =>
        page.evaluate(async (n) => (await indexedDB.databases()).some((d) => d.name === n), PLAYER_DB),
      { message: 'precondition: the player app creates its database' },
    )
    .toBe(true);
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(n);
        req.onerror = () => {
          reject(new Error(`[rehab] e2e: cannot open ${n}`));
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('quarantine', 'readwrite');
          tx.objectStore('quarantine').put({
            store: 'app',
            key: 'e2e-sentinel',
            raw: { v: 1, key: 'e2e-sentinel' },
            reason: 'invalid',
            at: '2026-01-01T00:00:00.000Z',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(new Error(`[rehab] e2e: cannot write ${n}`));
          };
        };
      }),
    PLAYER_DB,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The notice as the player sees it.

/** The banner of one notice kind: its text, its icon and its dismiss button together. */
function noticeBanner(page: Page, kind: NoticeKind): Locator {
  return page
    .locator('div, section, aside, [role]')
    .filter({ hasText: NOTICE_TEXT[kind] })
    .filter({ has: page.getByRole('button', { name: NOTICE_DISMISS, exact: true }) })
    .last();
}

/** What the player sees, without the test API (it does not exist in player mode). */
async function expectNoticeOnPage(page: Page, kind: NoticeKind): Promise<void> {
  await expect(page.getByText(NOTICE_TEXT[kind]), `AC-10: the ${kind} notice text is visible`).toBeVisible();
  const banner = noticeBanner(page, kind);
  await expect(banner, `AC-10: the ${kind} notice has its own dismiss control`).toBeVisible();
  await expect(
    banner.getByRole('img', { name: NOTICE_ICON, exact: true }),
    `AC-10: the ${kind} notice has an icon named «${NOTICE_ICON}»`,
  ).toBeVisible();
}

async function expectNoticeShown(page: Page, kind: NoticeKind): Promise<void> {
  await expectNoticeOnPage(page, kind);
  await expect
    .poll(async () => (await state(page)).notices.visible, { message: `AC-10: ${kind} is a visible notice` })
    .toContain(kind);
}

async function dismissNotice(page: Page, kind: NoticeKind): Promise<void> {
  await noticeBanner(page, kind).getByRole('button', { name: NOTICE_DISMISS, exact: true }).click();
  await expectNoticeHidden(page, kind, 'after dismiss');
  expect((await state(page)).notices.dismissed, `AC-10: ${kind} is recorded as dismissed`).toContain(kind);
}

async function expectNoticeHidden(page: Page, kind: NoticeKind, when: string): Promise<void> {
  await expect(page.getByText(NOTICE_TEXT[kind]), `AC-10: the ${kind} notice is hidden ${when}`).toHaveCount(
    0,
  );
  expect((await state(page)).notices.visible, `AC-10: ${kind} is not visible ${when}`).not.toContain(kind);
}

/** Makes a saved pult record with real progress, so there is something to corrupt. */
async function savePultProgress(page: Page): Promise<void> {
  await openTask(page, 'pult');
  await startTask(page);
  await steps(page, 1);
  await toStation(page);
  await whenIdle(page);
}

// ---------------------------------------------------------------------------------------------------------------------

test.describe('storage failure notices and safe recovery', () => {
  test('AC-10: a failed save shows a notice with icon and text, keeps playing, and stays dismissed in the session', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);
    await steps(page, 1);
    await whenIdle(page);
    expect((await state(page)).notices.visible, 'precondition: no notice before the failure').toEqual([]);

    await simulateStorageFailure(page, 'write');
    await steps(page, 1);
    await whenIdle(page);

    await expectNoticeShown(page, 'write-failed');
    expect((await state(page)).task?.progress.done, 'AC-10: in-memory progress is kept').toBe(2);

    await dismissNotice(page, 'write-failed');

    // More failing saves in the same session: the notice does not come back.
    await steps(page, 1);
    await whenIdle(page);
    await expectNoticeHidden(page, 'write-failed', 'after another failed save in the same session');
    expect((await state(page)).task?.progress.done, 'AC-10: play goes on after the failure').toBe(3);

    await toStation(page);
    await whenIdle(page);
    await expectNoticeHidden(page, 'write-failed', 'after leaving the task');
    await expectAppUsable(page, 'pult');

    await simulateStorageFailure(page, 'none');
  });

  // T-902 / Verifier a2 case N10 (defect D-2): data-model.md "Notices" write-failed: "in-memory state kept; next write retried".
  test('AC-10: a completion made while saving fails is saved by the next write and survives a reload', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);

    await simulateStorageFailure(page, 'write');
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
    await whenIdle(page);
    await expectNoticeShown(page, 'write-failed');
    await expect(page.getByText(NOTICE_TEXT['write-failed']), 'AC-10: one write-failed notice').toHaveCount(
      1,
    );
    const during = await state(page);
    expect(during.games.plata.historyCount, 'AC-10: the completion is kept in memory').toBe(1);
    expect(during.storage.pendingWrites, 'AC-10: the failed save waits for a retry').toBeGreaterThan(0);

    await simulateStorageFailure(page, 'none');
    await button(page, NEXT_LEVEL).click();
    await expect.poll(async () => (await state(page)).games.plata.level).toBe(2);
    await whenIdle(page);
    expect((await state(page)).storage.pendingWrites, 'AC-10: nothing is left to retry').toBe(0);
    await expect(
      page.getByText(NOTICE_TEXT['write-failed']),
      'AC-10: still one write-failed notice',
    ).toHaveCount(1);
    const history = (await dumpDb(page, SIM_DB)).stores.history;
    expect(history?.keys, 'AC-10: the history entry reached the database').toHaveLength(1);

    await reload(page);
    const after = await state(page);
    expect(after.games.plata.level, 'AC-10: the level saved by the later write').toBe(2);
    expect(after.games.plata.historyCount, 'D-2: the completion made during the failure is not lost').toBe(1);
  });

  // T-904 / Verifier a2 case L4: storage recovers and no later write comes; hiding the page replays the kept puts.
  test('AC-10: a completion made while saving fails is saved when the page is hidden after storage recovers, and survives a reload', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);

    await simulateStorageFailure(page, 'write');
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
    await whenIdle(page);
    await expectNoticeShown(page, 'write-failed');
    expect(
      (await state(page)).storage.pendingWrites,
      'AC-10: the failed save waits for a retry',
    ).toBeGreaterThan(0);

    await simulateStorageFailure(page, 'none');
    // Emulated hide (as in e2e/frame.spec.ts AC-7): no player action, no other write.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await whenIdle(page);
    expect((await state(page)).storage.pendingWrites, 'AC-10: nothing is left to retry after the hide').toBe(
      0,
    );
    const history = (await dumpDb(page, SIM_DB)).stores.history;
    expect(history?.keys, 'AC-10: the history entry reached the database on hide').toHaveLength(1);

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    });
    await reload(page);
    expect(
      (await state(page)).games.plata.historyCount,
      'L4: the completion made during the failure is not lost',
    ).toBe(1);
  });

  // T-905 / Verifier a3 defect D-3: storage recovers and the player reloads at once. No later write, no emulated hide and no wait
  // for any write before the reload: the kept puts must survive through the write journal.
  test('AC-10: a completion made while saving fails survives a real reload right after storage recovers (D-3)', async ({
    page,
  }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);

    await simulateStorageFailure(page, 'write');
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
    await whenIdle(page);
    await expectNoticeShown(page, 'write-failed');
    expect(
      (await state(page)).storage.pendingWrites,
      'AC-10: the failed save waits for a retry',
    ).toBeGreaterThan(0);

    await simulateStorageFailure(page, 'none');
    await reloadAtOnce(page);

    const after = await state(page);
    expect(after.games.plata.historyCount, 'D-3: the completion made during the failure is not lost').toBe(1);
    expect(after.games.plata.lifecycle, 'D-3: the task is not back to an earlier state').not.toBe('paused');
    await whenIdle(page);
    expect(
      (await state(page)).storage.pendingWrites,
      'AC-10: nothing is left to retry after the boot replay',
    ).toBe(0);
    expect(
      (await dumpDb(page, SIM_DB)).stores.history?.keys,
      'AC-10: the history entry reached the database',
    ).toHaveLength(1);

    // A second reload finds it again: it is in the database now, not only replayed into memory.
    await reloadAtOnce(page);
    expect((await state(page)).games.plata.historyCount, 'AC-10: still saved after another reload').toBe(1);
  });

  // Verifier a3 repro R1 (specs/000-project-setup/evidence/qa/negative-a3.spec.ts), promoted: fail → complete → recover → the page
  // reloads itself at once (`location.reload()` in the same evaluate as the recovery).
  test('AC-10: R1 completion during failure survives recovery + immediate real reload', async ({ page }) => {
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);
    await page.evaluate(async () => {
      const t = window.__rehabTest;
      t?.simulateStorageFailure?.('write');
      t?.completeTask();
      await t?.whenIdle();
    });
    const during = await state(page);
    expect(during.games.plata.historyCount, 'precondition: the completion is in memory').toBe(1);
    expect(during.storage.pendingWrites, 'precondition: the failed save is kept').toBeGreaterThan(0);

    await Promise.all([
      page.waitForEvent('load'),
      page.evaluate(() => {
        window.__rehabTest?.simulateStorageFailure?.('none');
        window.location.reload();
      }),
    ]);
    await page.waitForFunction(() => window.__rehabTest?.version === 1);
    await expect.poll(async () => (await state(page)).screen.name).toBe('station');
    expect((await state(page)).games.plata.historyCount, 'R1: the completion survives the reload').toBe(1);
  });

  test('AC-10: an invalid saved record shows the read notice after reload and is kept aside, not deleted', async ({
    page,
  }) => {
    await openFreshStation(page);
    await savePultProgress(page);
    await corruptSavedData(page, 'invalid-record', 'pult');
    const corrupted = recordOf(await dumpDb(page, SIM_DB), 'games', 'pult');
    expect(corrupted, 'precondition: the corrupted pult record is in the sim DB').toBeDefined();

    await reload(page);

    await expectNoticeShown(page, 'read-failed');
    const after = await state(page);
    expect(after.storage.db, 'AC-10: test mode uses the sim database').toBe(SIM_DB);
    expect(
      after.storage.quarantined,
      'AC-10: the unreadable record is counted as quarantined',
    ).toBeGreaterThan(0);
    const dump = await dumpDb(page, SIM_DB);
    const copy = quarantineOf(dump).find((q) => q.store === 'games' && q.key === 'pult');
    expect(copy, 'AC-10: a quarantine copy of the pult record exists').toBeDefined();
    expect(copy?.raw, 'AC-10: the quarantine copy is the original raw record, unchanged').toEqual(corrupted);
    expect(copy?.reason, 'AC-10: the quarantine reason names an invalid record').toBe('invalid');

    await dismissNotice(page, 'read-failed');
    await expectAppUsable(page, 'plata');
    await expectNoticeHidden(page, 'read-failed', 'after navigating in the same session');

    // The game with the bad record is playable again from defaults.
    await openTask(page, 'pult');
    await startOrResume(page);
    await steps(page, 1);
    await toStation(page);
    await whenIdle(page);
    await expectNoticeHidden(page, 'read-failed', 'after playing on in the same session');
    expect(
      quarantineOf(await dumpDb(page, SIM_DB)).some((q) => q.store === 'games' && q.key === 'pult'),
      'AC-10: the quarantine copy is still there after further play',
    ).toBe(true);
  });

  test('AC-10: a saved record from a newer version shows the version notice and is never overwritten in the session', async ({
    page,
  }) => {
    await openFreshStation(page);
    await savePultProgress(page);
    await corruptSavedData(page, 'future-record-version', 'pult');
    const original = recordOf(await dumpDb(page, SIM_DB), 'games', 'pult');
    expect(original, 'precondition: the newer-version pult record is in the sim DB').toBeDefined();

    await reload(page);

    await expectNoticeShown(page, 'unsupported-version');
    expect(
      quarantineOf(await dumpDb(page, SIM_DB)).some(
        (q) => q.store === 'games' && q.key === 'pult' && JSON.stringify(q.raw) === JSON.stringify(original),
      ),
      'AC-10: a quarantine copy of the newer-version record exists',
    ).toBe(true);

    await dismissNotice(page, 'unsupported-version');

    // Play the same game: its record must stay exactly as it was (suspended for the session).
    await openTask(page, 'pult');
    await startOrResume(page);
    await steps(page, 1);
    await toStation(page);
    await whenIdle(page);
    await expectNoticeHidden(page, 'unsupported-version', 'after playing on in the same session');
    expect(
      recordOf(await dumpDb(page, SIM_DB), 'games', 'pult'),
      'AC-10: the newer-version record is not overwritten or deleted',
    ).toEqual(original);
    await expectAppUsable(page, 'plata');
  });

  test('AC-10: a database from a newer version shows the version notice, runs from memory and leaves the database untouched', async ({
    page,
  }) => {
    await openFreshStation(page);
    await savePultProgress(page);
    await corruptSavedData(page, 'future-db-version');
    const before = await dumpDb(page, SIM_DB);
    expect(before.version, 'precondition: the sim DB is at a newer version').toBeGreaterThan(1);
    expect(
      recordOf(before, 'games', 'pult'),
      'precondition: the saved pult record is still there',
    ).toBeDefined();

    await reload(page);

    await expectNoticeShown(page, 'unsupported-version');
    expect((await state(page)).storage.backend, 'AC-10: the app runs on the memory store').toBe('memory');

    await dismissNotice(page, 'unsupported-version');
    await openTask(page, 'plata');
    await startOrResume(page);
    await steps(page, 1);
    await toStation(page);
    await whenIdle(page);
    await expectNoticeHidden(page, 'unsupported-version', 'after playing on in the same session');
    await expectAppUsable(page, 'pult');

    expect(await dumpDb(page, SIM_DB), 'AC-10: the newer-version database is not changed or deleted').toEqual(
      before,
    );
  });

  test('AC-10: reset() and corruptSavedData() never touch the player database', async ({ page }) => {
    await seedPlayerDb(page);
    await openFreshStation(page);
    const before = await dumpDb(page, PLAYER_DB);
    expect(before.exists, 'precondition: the player database exists').toBe(true);
    expect(
      quarantineOf(before).some((q) => q.key === 'e2e-sentinel'),
      'precondition: the sentinel record is in the player DB',
    ).toBe(true);

    await savePultProgress(page);
    for (const kind of ['invalid-record', 'future-record-version', 'future-db-version'] as const) {
      await resetSim(page);
      await savePultProgress(page);
      await corruptSavedData(page, kind, kind === 'future-db-version' ? undefined : 'pult');
      expect(
        await dumpDb(page, PLAYER_DB),
        `AC-10: corruptSavedData('${kind}') leaves the player DB as it was`,
      ).toEqual(before);
      await reload(page);
    }
    await resetSim(page);
    await whenIdle(page);

    expect(await dumpDb(page, PLAYER_DB), 'AC-10: reset() leaves the player DB as it was').toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// T-909 (final code review of 0f7cfdb, issue 1): the saved data cannot be read at boot. Nothing that was not read may be overwritten,
// neither in the database nor in the write journal, and the next healthy boot finds it all again (AC-10, AC-9).

/**
 * How the boot read fails. `closed-connection` (scenario A): the database opens, but its connection is closed before the first read,
 * so every read and write of the session throws `InvalidStateError`. `unreadable-store` (scenario B): reading `store` always fails,
 * every other read and all writes work.
 */
type ReadFault =
  { kind: 'closed-connection'; db: string } | { kind: 'unreadable-store'; db: string; store: string };

const FAULT_KEY = 'e2e:read-fault';
const FAULT_HITS_KEY = 'e2e:read-fault-hits';

/**
 * Installs the fault (off until `armReadFault`). Only the app's page has it: init scripts are per page and the switch is in this tab's
 * `sessionStorage`, so it survives the reload and the `observerPage` reads the same database without it.
 */
async function installReadFault(page: Page): Promise<void> {
  await page.addInitScript(
    ([faultKey, hitsKey]) => {
      const fault = (dbName: string): ReadFault | null => {
        const text = sessionStorage.getItem(faultKey);
        const armed = text === null ? null : (JSON.parse(text) as ReadFault);
        return armed?.db === dbName ? armed : null;
      };
      const hit = (): void => {
        sessionStorage.setItem(hitsKey, String(Number(sessionStorage.getItem(hitsKey) ?? '0') + 1));
      };

      const open = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open')?.value as IDBFactory['open'];
      IDBFactory.prototype.open = function (this: IDBFactory, name: string, version?: number) {
        const request = version === undefined ? open.call(this, name) : open.call(this, name, version);
        if (fault(name)?.kind === 'closed-connection')
          // Registered before the app's own handler, so the app always receives an already closed connection.
          request.addEventListener('success', () => {
            hit();
            request.result.close();
          });
        return request;
      };

      const getAll = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, 'getAll')
        ?.value as IDBObjectStore['getAll'];
      IDBObjectStore.prototype.getAll = function (this: IDBObjectStore, ...args) {
        const armed = fault(this.transaction.db.name);
        if (armed?.kind === 'unreadable-store' && armed.store === this.name) {
          hit();
          throw new DOMException('read failure injected by the e2e test', 'UnknownError');
        }
        return getAll.apply(this, args);
      };
    },
    [FAULT_KEY, FAULT_HITS_KEY] as const,
  );
}

async function armReadFault(page: Page, fault: ReadFault | null): Promise<void> {
  await page.evaluate(
    ([key, value]) => {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    },
    [FAULT_KEY, fault === null ? null : JSON.stringify(fault)] as const,
  );
}

/** Guards against a vacuous pass: the boot really ran into the injected failure. */
async function expectFaultHit(page: Page): Promise<void> {
  expect(
    await page.evaluate((key) => Number(sessionStorage.getItem(key) ?? '0'), FAULT_HITS_KEY),
    'precondition: the injected read failure was hit at boot',
  ).toBeGreaterThan(0);
}

/** A blank page of the app's origin without the app or the fault, to read and seed the raw databases. */
async function observerPage(page: Page): Promise<Page> {
  const observer = await page.context().newPage();
  const url = `${DEV_URL}/__e2e-observer`;
  await observer.route(url, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>e2e observer</title>' }),
  );
  await observer.goto(url);
  await page.bringToFront();
  return observer;
}

async function putRecords(observer: Page, name: string, puts: { store: string; value: unknown }[]) {
  await observer.evaluate(
    ([dbName, records]) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(dbName);
        req.onerror = () => {
          reject(new Error(`[rehab] e2e: cannot open ${dbName}`));
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(['games', 'history', 'app'], 'readwrite');
          for (const { store, value } of records) tx.objectStore(store).put(value);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(new Error(`[rehab] e2e: cannot write ${dbName}: ${String(tx.error)}`));
          };
        };
      }),
    [name, puts] as const,
  );
}

/** The raw write journal of database `db` (data-model.md "Write journal"), `null` when there is none. */
async function rawJournal(page: Page, db: string): Promise<string | null> {
  return page.evaluate((key) => localStorage.getItem(key), `${db}:write-journal`);
}

/** Exactly one notice is shown, `storage-unavailable`. Soft, so a wrong notice does not hide what happened to the saved data. */
async function expectOnlyStorageUnavailable(page: Page, when: string): Promise<void> {
  const banners = page.getByRole('button', { name: NOTICE_DISMISS, exact: true });
  await expect.soft(banners, `AC-10: exactly one notice is shown ${when}`).toHaveCount(1);
  for (const kind of Object.keys(NOTICE_TEXT) as NoticeKind[])
    await expect
      .soft(page.getByText(NOTICE_TEXT[kind]), `AC-10: the ${kind} notice ${when}`)
      .toHaveCount(kind === 'storage-unavailable' ? 1 : 0);
}

const PLATA_LEVEL = 5;
const SAVED_PLATA = [
  {
    store: 'games',
    value: {
      v: 1,
      gameId: 'plata',
      level: PLATA_LEVEL,
      seed: 11,
      generatorVersion: 1,
      activeTask: null,
      settings: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  },
  {
    store: 'history',
    value: {
      v: 1,
      id: 'e2e-level-4',
      gameId: 'plata',
      moduleId: 'check',
      level: PLATA_LEVEL - 1,
      seed: 10,
      generatorVersion: 1,
      completedAt: '2026-01-01T00:00:00.000Z',
      outcome: 'completed',
    },
  },
];

/** Плата saved at level 5 with one completed task in history, restored by the app. */
async function savedLevelFive(page: Page): Promise<Page> {
  await installReadFault(page);
  await openFreshStation(page);
  await whenIdle(page);
  const observer = await observerPage(page);
  await putRecords(observer, SIM_DB, SAVED_PLATA);
  await reload(page);
  const plata = (await state(page)).games.plata;
  expect(plata.level, 'precondition: Плата is restored at level 5').toBe(PLATA_LEVEL);
  expect(plata.historyCount, 'precondition: one completed task').toBe(1);
  return observer;
}

/** The level-5 task is completed while saving fails, so the completion is only in the write journal. */
async function completeWithoutSaving(page: Page): Promise<void> {
  await openTask(page, 'plata');
  await startTask(page);
  await whenIdle(page);
  await simulateStorageFailure(page, 'write');
  await page.evaluate(() => {
    window.__rehabTest?.completeTask();
  });
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
  await whenIdle(page);
  expect(await rawJournal(page, SIM_DB), 'precondition: the completion is journaled').toContain('"history"');
}

/** The same game is played on after the failed read: a task from start to completion, then the next level. */
async function playPlata(page: Page): Promise<void> {
  await openTask(page, 'plata');
  await startTask(page);
  await page.evaluate(() => {
    window.__rehabTest?.completeTask();
  });
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
  await button(page, NEXT_LEVEL).click();
  await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('ready');
  await toStation(page);
  await whenIdle(page);
}

test.describe('saved data that cannot be read at boot is never overwritten (T-909)', () => {
  const scenarios: { name: string; fault: ReadFault; journaledCompletion: boolean }[] = [
    {
      name: 'A: the connection is closed before the first read',
      fault: { kind: 'closed-connection', db: SIM_DB },
      journaledCompletion: false,
    },
    {
      name: 'B: one store cannot be read, writes work and the journal holds an unsaved completion',
      fault: { kind: 'unreadable-store', db: SIM_DB, store: 'games' },
      journaledCompletion: true,
    },
  ];

  for (const { name, fault, journaledCompletion } of scenarios) {
    test(`AC-10, AC-9: ${name}; play goes on, saved data and journal stay, the next boot restores them`, async ({
      page,
    }) => {
      const observer = await savedLevelFive(page);
      if (journaledCompletion) await completeWithoutSaving(page);
      const before = await state(page);
      const dbBefore = await dumpDb(observer, SIM_DB);
      const journalBefore = await rawJournal(page, SIM_DB);

      await armReadFault(page, fault);
      await reload(page);
      await expectFaultHit(page);
      await expectOnlyStorageUnavailable(page, 'after the failed read');

      await playPlata(page);
      await expectAppUsable(page, 'pult');
      await expectOnlyStorageUnavailable(page, 'after further play');
      expect
        .soft(await dumpDb(observer, SIM_DB), 'AC-10: the stored records are unchanged after further play')
        .toEqual(dbBefore);
      expect
        .soft(await rawJournal(page, SIM_DB), 'AC-10: the write journal is unchanged after further play')
        .toBe(journalBefore);

      await armReadFault(page, null);
      await reload(page);
      const after = await state(page);
      expect.soft(after.games.plata.level, 'AC-9: the next healthy boot restores level 5').toBe(PLATA_LEVEL);
      expect
        .soft(
          after.games.plata.historyCount,
          journaledCompletion
            ? 'AC-9, AC-10: the saved and the journaled completion are restored'
            : 'AC-9: the saved completion is restored',
        )
        .toBe(journaledCompletion ? 2 : 1);
      expect.soft(after.repair, 'AC-9: the same repair progress as before').toEqual(before.repair);
      expect.soft(after.notices.visible, 'AC-10: no notice after a healthy boot').toEqual([]);
      expect.soft(after.storage.backend, 'AC-9: saving works again').toBe('indexeddb');
    });

    test(`AC-10, AC-14: reset() after such a boot starts a clean saved session again (${name.slice(0, 1)})`, async ({
      page,
    }) => {
      const observer = await savedLevelFive(page);
      if (journaledCompletion) await completeWithoutSaving(page);
      await armReadFault(page, fault);
      await reload(page);
      await expectFaultHit(page);
      await playPlata(page);

      // The failure was temporary: `reset()` deletes the sim data and opens the database again.
      await armReadFault(page, null);
      await resetSim(page);
      await whenIdle(page);
      const fresh = await state(page);
      expect(fresh.screen.name, 'AC-14: reset() shows the station').toBe('station');
      expect(fresh.games.plata.level, 'AC-14: reset() clears the levels').toBe(1);
      expect(fresh.games.plata.historyCount, 'AC-14: reset() clears the history').toBe(0);
      expect(fresh.storage.backend, 'AC-14: the session after reset() saves to the sim database').toBe(
        'indexeddb',
      );
      expect(fresh.notices.visible, 'AC-14: reset() clears the notice').toEqual([]);
      expect((await dumpDb(observer, SIM_DB)).stores.games?.keys, 'AC-14: the sim database is empty').toEqual(
        [],
      );
      expect(await rawJournal(page, SIM_DB), 'AC-14: the sim journal is empty').toBeNull();

      // Saving works again: the new progress survives a reload and nothing of the old data comes back.
      await playPlata(page);
      await reload(page);
      const after = await state(page);
      expect(after.games.plata.level, 'AC-9: progress made after reset() is saved').toBe(2);
      expect(after.games.plata.historyCount, 'AC-9: only the completion made after reset()').toBe(1);
    });
  }

  // Player mode has no game modules in 000, so its saved data is the settings record (reduced-motion choice).
  const appRecord = (reducedMotionOverride: boolean) => ({
    v: 1,
    key: 'app',
    reducedMotionOverride,
    lastActiveGameId: 'pult',
  });
  const playerScenarios: { name: string; fault: ReadFault; stored: boolean; journaled: boolean | null }[] = [
    {
      name: 'A: the connection is closed before the first read',
      fault: { kind: 'closed-connection', db: PLAYER_DB },
      stored: true,
      journaled: null,
    },
    {
      name: 'B: the settings cannot be read, writes work and the journal holds an unsaved choice',
      fault: { kind: 'unreadable-store', db: PLAYER_DB, store: 'app' },
      stored: false,
      journaled: true,
    },
  ];

  for (const { name, fault, stored, journaled } of playerScenarios) {
    test(`AC-10, AC-9: player mode, ${name}; the saved choice is not overwritten and comes back`, async ({
      page,
    }) => {
      const main = page.locator('main');
      const option = main
        .getByRole('switch', { name: REDUCED_MOTION, exact: true })
        .or(main.getByRole('checkbox', { name: REDUCED_MOTION, exact: true }));
      const openSettings = () => main.getByRole('button', { name: SETTINGS, exact: true }).click();

      await installReadFault(page);
      await page.goto(DEV_URL + '/');
      await expect(main.getByRole('button', { name: SETTINGS, exact: true })).toBeVisible();
      const observer = await observerPage(page);
      await putRecords(observer, PLAYER_DB, [{ store: 'app', value: appRecord(stored) }]);
      if (journaled !== null)
        await page.evaluate(
          ([key, text]) => {
            localStorage.setItem(key, text);
          },
          [
            `${PLAYER_DB}:write-journal`,
            JSON.stringify({ v: 1, puts: [{ store: 'app', value: appRecord(journaled) }] }),
          ] as const,
        );
      const dbBefore = await dumpDb(observer, PLAYER_DB);
      const journalBefore = await rawJournal(page, PLAYER_DB);

      await armReadFault(page, fault);
      await page.reload();
      await openSettings();
      await expectFaultHit(page);
      await expectOnlyStorageUnavailable(page, 'after the failed read');

      // The option works in the session: on, then off again (the opposite of the saved choice).
      await expect(option, 'the unread choice is not known: the device default').not.toBeChecked();
      await option.click();
      await expect(option, 'AC-10: the app stays usable').toBeChecked();
      await option.click();
      await expect(option, 'AC-10: the app stays usable').not.toBeChecked();
      await button(page, BACK).click();
      await expect(main.getByRole('button', { name: SETTINGS, exact: true })).toBeVisible();
      await expectOnlyStorageUnavailable(page, 'after a change of settings');
      expect
        .soft(await dumpDb(observer, PLAYER_DB), 'AC-10: the stored records are unchanged')
        .toEqual(dbBefore);
      expect
        .soft(await rawJournal(page, PLAYER_DB), 'AC-10: the write journal is unchanged')
        .toBe(journalBefore);

      await armReadFault(page, null);
      await page.reload();
      await openSettings();
      await expect.soft(option, 'AC-9: the next healthy boot restores the saved choice').toBeChecked();
      await expect
        .soft(page.getByRole('button', { name: NOTICE_DISMISS, exact: true }), 'AC-10: no notice any more')
        .toHaveCount(0);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// T-910 (final code review of 0f7cfdb, issue 2): saving still fails after a real reload, so the boot replay of the write journal
// fails. `simulateStorageFailure` ends with the page, so the failure is injected below the app and outlives the reload.

const WRITE_FAULT_KEY = 'e2e:write-fault';
const WRITE_FAULT_HITS_KEY = 'e2e:write-fault-hits';

/** While armed, every `put` to the armed database fails as on a full disk. The hit count starts at 0 on every page load. */
async function installWriteFault(page: Page): Promise<void> {
  await page.addInitScript(
    ([faultKey, hitsKey]) => {
      sessionStorage.setItem(hitsKey, '0');
      const put = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, 'put')
        ?.value as IDBObjectStore['put'];
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args) {
        if (sessionStorage.getItem(faultKey) === this.transaction.db.name) {
          sessionStorage.setItem(hitsKey, String(Number(sessionStorage.getItem(hitsKey) ?? '0') + 1));
          throw new DOMException('write failure injected by the e2e test', 'QuotaExceededError');
        }
        return put.apply(this, args);
      };
    },
    [WRITE_FAULT_KEY, WRITE_FAULT_HITS_KEY] as const,
  );
}

async function armWriteFault(page: Page, db: string | null): Promise<void> {
  await page.evaluate(
    ([key, name]) => {
      if (name === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, name);
    },
    [WRITE_FAULT_KEY, db] as const,
  );
}

/** Failed puts since this page was loaded. */
async function writeFaultHits(page: Page): Promise<number> {
  return page.evaluate((key) => Number(sessionStorage.getItem(key) ?? '0'), WRITE_FAULT_HITS_KEY);
}

async function expectMoreFailedWrites(page: Page, than: number, when: string): Promise<void> {
  await expect
    .poll(() => writeFaultHits(page), { message: `precondition: a write failed ${when}` })
    .toBeGreaterThan(than);
}

test.describe('saving still fails when the write journal is replayed at boot (T-910)', () => {
  test('AC-10: the write-failed notice is shown after the reload, and once dismissed it stays away in that session', async ({
    page,
  }) => {
    await installWriteFault(page);
    await openFreshStation(page);
    await openTask(page, 'plata');
    await startTask(page);
    await whenIdle(page);
    await armWriteFault(page, SIM_DB);
    await page.evaluate(() => {
      window.__rehabTest?.completeTask();
    });
    await expect.poll(async () => (await state(page)).task?.lifecycle ?? null).toBe('completed');
    await whenIdle(page);
    expect(await rawJournal(page, SIM_DB), 'precondition: the completion is journaled').toContain(
      '"history"',
    );

    await reload(page);
    await expectMoreFailedWrites(page, 0, 'in the boot replay');
    const booted = await state(page);
    expect(booted.games.plata.historyCount, 'AC-10: the journaled completion is in the restored state').toBe(
      1,
    );
    expect(booted.storage.pendingWrites, 'AC-10: it still waits for a retry').toBeGreaterThan(0);
    expect(await rawJournal(page, SIM_DB), 'AC-10: it is still journaled').toContain('"history"');
    expect(
      (await dumpDb(page, SIM_DB)).stores.history?.keys,
      'precondition: nothing reached the database',
    ).toEqual([]);

    await expectNoticeShown(page, 'write-failed');
    await expect(
      page.getByRole('button', { name: NOTICE_DISMISS, exact: true }),
      'AC-10: exactly one notice',
    ).toHaveCount(1);
    await dismissNotice(page, 'write-failed');

    const hits = await writeFaultHits(page);
    await openTask(page, 'pult');
    await startTask(page);
    await steps(page, 1);
    await toStation(page);
    await whenIdle(page);
    await expectMoreFailedWrites(page, hits, 'after the dismissal');
    await expectNoticeHidden(page, 'write-failed', 'after another failed save in the same session');
    await expectAppUsable(page, 'plata');

    // Storage works again: everything is saved and there is nothing to report.
    await armWriteFault(page, null);
    await reload(page);
    await whenIdle(page);
    const healthy = await state(page);
    expect(healthy.games.plata.historyCount, 'AC-10: the completion was never lost').toBe(1);
    expect(healthy.storage.pendingWrites, 'AC-10: nothing is left to retry').toBe(0);
    expect(healthy.notices.visible, 'AC-10: no notice after a successful replay').toEqual([]);
    expect(
      (await dumpDb(page, SIM_DB)).stores.history?.keys,
      'AC-10: the completion reached the database',
    ).toHaveLength(1);
  });

  test('AC-10: player mode: the write-failed notice is shown after the reload, and once dismissed it stays away in that session', async ({
    page,
  }) => {
    const main = page.locator('main');
    const settings = main.getByRole('button', { name: SETTINGS, exact: true });
    const option = main
      .getByRole('switch', { name: REDUCED_MOTION, exact: true })
      .or(main.getByRole('checkbox', { name: REDUCED_MOTION, exact: true }));
    const dismiss = page.getByRole('button', { name: NOTICE_DISMISS, exact: true });

    await installWriteFault(page);
    await page.goto(DEV_URL + '/');
    await settings.click();
    await expect(option, 'precondition: the device default').not.toBeChecked();
    await armWriteFault(page, PLAYER_DB);
    await option.click();
    await expect(option).toBeChecked();
    await expectNoticeOnPage(page, 'write-failed');
    expect(await rawJournal(page, PLAYER_DB), 'precondition: the choice is journaled').toContain(
      '"reducedMotionOverride":true',
    );

    await page.reload();
    await expect(settings).toBeVisible();
    await expectMoreFailedWrites(page, 0, 'in the boot replay');
    await expectNoticeOnPage(page, 'write-failed');
    await expect(dismiss, 'AC-10: exactly one notice').toHaveCount(1);
    await dismiss.click();
    await expect(dismiss, 'AC-10: the notice can be dismissed').toHaveCount(0);

    await settings.click();
    await expect(option, 'AC-10: the journaled choice is in the restored state').toBeChecked();
    // Two more failed saves: off, then on again (the choice differs from the device default).
    for (const checked of [false, true]) {
      const hits = await writeFaultHits(page);
      await option.click();
      await expect(option, 'AC-10: the app stays usable').toBeChecked({ checked });
      await expectMoreFailedWrites(page, hits, 'after the dismissal');
    }
    await button(page, BACK).click();
    await expect(settings).toBeVisible();
    await expect(dismiss, 'AC-10: not shown again after more failed saves').toHaveCount(0);

    // Storage works again: the choice is saved and there is nothing to report.
    await armWriteFault(page, null);
    await page.reload();
    await settings.click();
    await expect(option, 'AC-10: the choice was never lost').toBeChecked();
    expect(
      recordOf(await dumpDb(page, PLAYER_DB), 'app', 'app'),
      'AC-10: the choice reached the database',
    ).toMatchObject({ reducedMotionOverride: true });
    await expect(dismiss, 'AC-10: no notice after a successful replay').toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// T-913 (advisory code review of a59fa62, finding 1): write-journal data that cannot be used at boot is kept and reported.

async function setRawJournal(page: Page, db: string, text: string): Promise<void> {
  await page.evaluate(
    ([key, value]) => {
      localStorage.setItem(key, value);
    },
    [`${db}:write-journal`, text] as const,
  );
}

/**
 * Copies of the raw text of an unreadable journal outside the journal itself. T-913 leaves the place open: a quarantine entry whose
 * `raw` is the text, or another `localStorage` item that is the text or holds it as a JSON string. Extend this if it is kept elsewhere.
 */
async function rawTextCopies(page: Page, db: string, text: string): Promise<number> {
  const items = await page.evaluate(
    (journal) => Object.entries(localStorage).filter(([key]) => key !== journal),
    `${db}:write-journal`,
  );
  const inStorage = items.filter(
    ([, value]) => value === text || String(value).includes(JSON.stringify(text)),
  );
  return inStorage.length + quarantineOf(await dumpDb(page, db)).filter((entry) => entry.raw === text).length;
}

test.describe('write-journal data that cannot be used at boot is kept and reported (T-913)', () => {
  test('AC-10, AC-9: an invalid journaled entry, then an unreadable journal: notice after a real reload, saved level unchanged, raw data kept', async ({
    page,
  }) => {
    await savedLevelFive(page);
    const dismiss = page.getByRole('button', { name: NOTICE_DISMISS, exact: true });
    const records = async () => {
      const { games, history, app } = (await dumpDb(page, SIM_DB)).stores;
      return { games, history, app };
    };
    const before = await records();
    const invalid = { ...SAVED_PLATA[0]?.value, level: PLATA_LEVEL + 1, seed: 'corrupt' };
    await setRawJournal(page, SIM_DB, JSON.stringify({ v: 1, puts: [{ store: 'games', value: invalid }] }));

    await reload(page);
    await whenIdle(page);
    await expectNoticeShown(page, 'read-failed');
    await expect(dismiss, 'AC-10: exactly one notice').toHaveCount(1);
    expect((await state(page)).games.plata.level, 'AC-9: the saved level').toBe(PLATA_LEVEL);
    expect(await records(), 'AC-10: the saved records are unchanged').toEqual(before);
    const copies = async () =>
      quarantineOf(await dumpDb(page, SIM_DB)).filter((q) => q.store === 'games' && q.key === 'plata');
    expect(
      (await copies()).map((q) => q.raw),
      'AC-10: the raw entry is kept unchanged',
    ).toEqual([invalid]);
    await dismissNotice(page, 'read-failed');
    await expectAppUsable(page, 'pult');

    await reload(page);
    await whenIdle(page);
    await expect(dismiss, 'AC-10: not reported again after another reload').toHaveCount(0);
    expect(await copies(), 'AC-10: not copied again').toHaveLength(1);

    // The same through the app's own journal wiring (src/main.tsx) for a journal that cannot be read as a whole.
    const truncated = '{"v":1,"puts":[{"store":"games","value":{"v":1,"gameId":"plata","lev';
    await setRawJournal(page, SIM_DB, truncated);
    await reload(page);
    await whenIdle(page);
    await expectNoticeShown(page, 'read-failed');
    expect((await state(page)).games.plata.level, 'AC-9: the saved level').toBe(PLATA_LEVEL);
    await openTask(page, 'plata');
    await startTask(page);
    await toStation(page);
    await whenIdle(page);
    expect(await rawTextCopies(page, SIM_DB, truncated), 'AC-10: the raw text is kept after a save').toBe(1);
    await reload(page);
    await whenIdle(page);
    await expect(dismiss, 'AC-10: not reported again after another reload').toHaveCount(0);
    expect(await rawTextCopies(page, SIM_DB, truncated), 'AC-10: not copied again').toBe(1);
  });
});
