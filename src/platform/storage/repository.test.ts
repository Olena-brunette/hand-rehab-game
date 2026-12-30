// AC-6: a completion is one atomic store write (history put + game save); repeated completions of one task id store one entry.
// AC-9: PersistOps are applied in order through a serial queue; `whenIdle` resolves only after pending writes; saved records load back.
// AC-9/AC-10 (IndexedDB, fake-indexeddb): saved records survive a reopen; a write abort is reported (write-failed) and the queue goes on;
// an open failure falls back to the memory store (storage-unavailable); a database at a newer version (VersionError) falls back to
// the memory store (unsupported-version) and is left untouched.
// T-072: `restore` validation and the safe recovery order (AC-9, AC-10) are tested at the end of this file.
import { describe, expect, test, vi } from 'vitest';

import { appReducer, initialAppState, lifecycleStep, type AppEvent } from '../../domain/app-state';
import type { HistoryEntry, PersistOp, StoredGameRecord } from '../../domain/persist-ops';
import { makeDoubleModule } from '../../domain/testing/doubles';
import { createWriteJournal } from './journal';
import { createMemoryStore } from './memory-store';
import { createRepository, openRecordStore, type RecordStore, type StorePut } from './repository';

const AT = '2026-12-27T10:00:00.000Z';

function record(level: number): StoredGameRecord {
  return {
    v: 1,
    gameId: 'pult',
    level,
    seed: 11,
    generatorVersion: 1,
    activeTask: null,
    settings: {},
    updatedAt: AT,
  };
}

function history(id: string): HistoryEntry {
  return {
    v: 1,
    id,
    gameId: 'pult',
    moduleId: 'check',
    level: 1,
    seed: 11,
    generatorVersion: 1,
    completedAt: AT,
    outcome: 'completed',
  };
}

const putGame = (level: number): PersistOp => ({ type: 'putGame', record: record(level) });
const complete = (id: string): PersistOp => ({
  type: 'completeTask',
  record: record(1),
  history: history(id),
});

interface Deferred {
  readonly puts: readonly StorePut[];
  resolve(): void;
  reject(error: unknown): void;
}

/** A store whose writes stay pending until the test settles them. */
function manualStore(): RecordStore & { readonly calls: Deferred[] } {
  const calls: Deferred[] = [];
  return {
    kind: 'memory',
    calls,
    write: (puts) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ puts, resolve, reject });
      }),
    getAll: () => Promise.resolve([]),
  };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('createRepository', () => {
  test('AC-6: completeTask is one write with the history entry and the game record', async () => {
    const store = manualStore();
    const repo = createRepository(store);
    repo.enqueue([complete('t-1')]);
    await tick();
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]?.puts).toEqual([
      { store: 'history', value: history('t-1') },
      { store: 'games', value: record(1) },
    ]);
    store.calls[0]?.resolve();
    await repo.whenIdle();
  });

  test('AC-9: ops are written one at a time, in order', async () => {
    const store = manualStore();
    const repo = createRepository(store);
    repo.enqueue([putGame(1), putGame(2)]);
    repo.enqueue([putGame(3)]);
    await tick();
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]?.puts).toEqual([{ store: 'games', value: record(1) }]);
    store.calls[0]?.resolve();
    await tick();
    expect(store.calls).toHaveLength(2);
    expect(store.calls[1]?.puts).toEqual([{ store: 'games', value: record(2) }]);
    store.calls[1]?.resolve();
    await tick();
    expect(store.calls).toHaveLength(3);
    expect(store.calls[2]?.puts).toEqual([{ store: 'games', value: record(3) }]);
    store.calls[2]?.resolve();
    await repo.whenIdle();
  });

  test('AC-9: whenIdle resolves only after every pending write has settled', async () => {
    const store = manualStore();
    const repo = createRepository(store);
    let idle = false;
    repo.enqueue([putGame(1), putGame(2)]);
    expect(repo.pendingWrites).toBe(2);
    void repo.whenIdle().then(() => {
      idle = true;
    });
    await tick();
    store.calls[0]?.resolve();
    await tick();
    expect(idle).toBe(false);
    expect(repo.pendingWrites).toBe(1);
    store.calls[1]?.resolve();
    await tick();
    expect(idle).toBe(true);
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-9: whenIdle resolves at once when nothing is pending', async () => {
    const repo = createRepository(createMemoryStore());
    await expect(repo.whenIdle()).resolves.toBeUndefined();
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-9: a failed write is reported, whenIdle still resolves and the next op is written', async () => {
    const store = manualStore();
    const failures: Array<{ error: unknown; op: PersistOp }> = [];
    const repo = createRepository(store, { onError: (error, op) => failures.push({ error, op }) });
    const error = new Error('aborted');
    repo.enqueue([putGame(1), putGame(2)]);
    await tick();
    store.calls[0]?.reject(error);
    await tick();
    expect(failures).toEqual([{ error, op: putGame(1) }]);
    expect(store.calls).toHaveLength(2);
    store.calls[1]?.resolve();
    await repo.whenIdle();
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-9: saved records load back from the memory store', async () => {
    const repo = createRepository(createMemoryStore());
    expect(repo.backend).toBe('memory');
    repo.enqueue([putGame(1), complete('t-1'), putGame(2)]);
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(2)]);
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.app).toEqual([]);
  });

  test('AC-6: the same completion delivered twice stores one history entry', async () => {
    const repo = createRepository(createMemoryStore());
    repo.enqueue([complete('t-1')]);
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    expect((await repo.load()).history).toEqual([history('t-1')]);
  });
});

let dbCounter = 0;
const dbName = () => `repo-test-${String(++dbCounter)}-${String(Date.now())}`;

/** Opens `name` at `version` without the app schema, puts `value` into a new store `legacy`, and closes it. */
function precreate(name: string, version: number, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('legacy', { keyPath: 'key' }).put(value);
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => {
      reject(request.error ?? new Error('open failed'));
    };
  });
}

/** Opens `name` at its current version and returns its version and the contents of `legacy`. */
function inspect(name: string): Promise<{ version: number; stores: string[]; legacy: unknown[] }> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => {
      const db = request.result;
      const stores = [...db.objectStoreNames];
      const read = db.transaction('legacy', 'readonly').objectStore('legacy').getAll();
      read.onsuccess = () => {
        db.close();
        resolve({ version: db.version, stores, legacy: read.result });
      };
      read.onerror = () => {
        reject(read.error ?? new Error('read failed'));
      };
    };
    request.onerror = () => {
      reject(request.error ?? new Error('open failed'));
    };
  });
}

describe('openRecordStore', () => {
  test('AC-9: an IndexedDB repository loads the saved records after the database is reopened', async () => {
    const name = dbName();
    const opened = await openRecordStore(name, indexedDB);
    expect(opened.notice).toBeNull();
    expect(opened.store.kind).toBe('indexeddb');
    const repo = createRepository(opened.store);
    expect(repo.backend).toBe('indexeddb');
    repo.enqueue([putGame(1), complete('t-1'), putGame(2)]);
    await repo.whenIdle();
    opened.close();

    const reopened = await openRecordStore(name, indexedDB);
    expect(reopened.notice).toBeNull();
    const loaded = await createRepository(reopened.store).load();
    expect(loaded.games).toEqual([record(2)]);
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.app).toEqual([]);
    reopened.close();
  });

  test('AC-10: a write abort is reported as write-failed, saved data is kept and the next write lands', async () => {
    const opened = await openRecordStore(dbName(), indexedDB);
    const failures: Array<{ error: unknown; op: PersistOp }> = [];
    const repo = createRepository(opened.store, { onError: (error, op) => failures.push({ error, op }) });
    repo.enqueue([putGame(1)]);
    await repo.whenIdle();
    const bad: PersistOp = {
      type: 'completeTask',
      record: { ...record(2), settings: { fn: () => 1 } },
      history: history('t-2'),
    };
    repo.enqueue([bad, putGame(3)]);
    await repo.whenIdle();
    expect(failures).toHaveLength(1);
    expect(failures[0]?.op).toBe(bad);
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(3)]);
    expect(loaded.history).toEqual([]);
    opened.close();
  });

  test('AC-10: an open failure falls back to the memory store with storage-unavailable', async () => {
    const throwing = {
      open: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    } as unknown as IDBFactory;
    const opened = await openRecordStore(dbName(), throwing);
    expect(opened.notice).toBe('storage-unavailable');
    expect(opened.store.kind).toBe('memory');
    const repo = createRepository(opened.store);
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    expect((await repo.load()).games).toEqual([record(2)]);
    opened.close();
  });

  test('AC-10: no IndexedDB at all falls back to the memory store with storage-unavailable', async () => {
    const opened = await openRecordStore(dbName(), undefined);
    expect(opened.notice).toBe('storage-unavailable');
    expect(opened.store.kind).toBe('memory');
  });

  test('AC-10: a database pre-created at version 2 → memory store, unsupported-version, database untouched', async () => {
    const name = dbName();
    const original = { key: 'k', note: 'from a newer app' };
    await precreate(name, 2, original);
    const opened = await openRecordStore(name, indexedDB);
    expect(opened.notice).toBe('unsupported-version');
    expect(opened.store.kind).toBe('memory');
    const repo = createRepository(opened.store);
    repo.enqueue([putGame(1)]);
    await repo.whenIdle();
    opened.close();
    expect(await inspect(name)).toEqual({ version: 2, stores: ['legacy'], legacy: [original] });
  });
});

// AC-9/AC-10 (fake-indexeddb): `restore` validates the saved records with the module guards and runs safe recovery
// (data-model.md "Safe recovery order"): defaults in memory at once with the key suspended; the quarantine copy is written; only
// after it has committed is the notice dispatched, and only after the notice is in state may the original be replaced. A failing
// quarantine transaction leaves the key suspended for the session; records with `v > 1` are never overwritten.
describe('restore (validation and safe recovery)', () => {
  const doubles = { plata: makeDoubleModule() };
  let seedCounter = 500;
  const newSeed = () => ++seedCounter;

  function plataRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      v: 1,
      gameId: 'plata',
      level: 3,
      seed: 42,
      generatorVersion: 1,
      activeTask: {
        taskId: 'task-abc',
        moduleId: 'plata',
        level: 3,
        seed: 42,
        generatorVersion: 1,
        challenge: { movements: ['flex'], reps: 5, holdSeconds: 2 },
        taskState: { done: 2 },
        lifecycle: 'active',
        progress: { done: 2, total: 5 },
      },
      settings: { disabled: [], holdSeconds: 2 },
      updatedAt: AT,
      ...overrides,
    };
  }

  const brokenPlata = () =>
    plataRecord({ activeTask: { ...(plataRecord().activeTask as object), challenge: 42 } });

  function plataPut(level: number): PersistOp {
    return { type: 'putGame', record: { ...record(level), gameId: 'plata' } };
  }

  /** Reads every record of `store` over a separate connection, bypassing the repository. */
  function rawAll(name: string, store: string): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        const db = request.result;
        const read = db.transaction(store, 'readonly').objectStore(store).getAll();
        read.onsuccess = () => {
          db.close();
          resolve(read.result as unknown[]);
        };
        read.onerror = () => {
          reject(read.error ?? new Error('read failed'));
        };
      };
      request.onerror = () => {
        reject(request.error ?? new Error('open failed'));
      };
    });
  }

  /** Opens a fresh IndexedDB store and seeds it with raw records, exactly as given. */
  async function seeded(
    puts: readonly StorePut[],
  ): Promise<{ name: string; opened: Awaited<ReturnType<typeof openRecordStore>> }> {
    const name = dbName();
    const opened = await openRecordStore(name, indexedDB);
    await opened.store.write(puts);
    return { name, opened };
  }

  /** Wraps `inner` so that quarantine writes wait for `gate` and then succeed (`'pass'`) or reject (`'fail'`). */
  function gated(inner: RecordStore, outcome: 'pass' | 'fail') {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const store: RecordStore = {
      kind: inner.kind,
      getAll: (s) => inner.getAll(s),
      async write(puts) {
        if (!puts.some((put) => put.store === 'quarantine')) return inner.write(puts);
        await gate;
        if (outcome === 'fail') throw new DOMException('quota', 'QuotaExceededError');
        return inner.write(puts);
      },
    };
    return { store, release };
  }

  test('AC-9: valid records restore as they were saved; nothing is quarantined, no notice', async () => {
    const valid = plataRecord();
    const { name, opened } = await seeded([
      { store: 'games', value: valid },
      { store: 'history', value: history('t-1') },
      { store: 'app', value: { v: 1, key: 'app', reducedMotionOverride: true, lastActiveGameId: 'plata' } },
    ]);
    const notices: string[] = [];
    const repo = createRepository(opened.store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed,
      notify: (kind) => void notices.push(kind),
    });
    await restored.recovery;
    expect(restored.games).toEqual({ plata: valid });
    expect(restored.history).toEqual([history('t-1')]);
    expect(restored.app).toEqual({
      v: 1,
      key: 'app',
      reducedMotionOverride: true,
      lastActiveGameId: 'plata',
    });
    expect(notices).toEqual([]);
    expect(repo.suspendedKeys).toEqual([]);
    expect(repo.quarantined).toBe(0);
    expect(await rawAll(name, 'quarantine')).toEqual([]);
    opened.close();
  });

  test('AC-10: an invalid record: defaults at once, original untouched until the quarantine tx has committed and the notice is in state', async () => {
    const original = brokenPlata();
    const { name, opened } = await seeded([{ store: 'games', value: original }]);
    const { store, release } = gated(opened.store, 'pass');
    let noticeInState: () => void = () => undefined;
    const seen: Array<{
      kind: string;
      quarantine: unknown[];
      games: unknown[];
      suspended: readonly string[];
    }> = [];
    const repo = createRepository(store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed: () => 777,
      notify: async (kind) => {
        seen.push({
          kind,
          quarantine: await rawAll(name, 'quarantine'),
          games: await rawAll(name, 'games'),
          suspended: [...repo.suspendedKeys],
        });
        await new Promise<void>((resolve) => {
          noticeInState = resolve;
        });
      },
    });

    // Step 1: defaults of the same level are usable at once; the key is suspended, the original is still there.
    expect(restored.games.plata).toEqual({
      v: 1,
      gameId: 'plata',
      level: 3,
      seed: 777,
      generatorVersion: 1,
      activeTask: null,
      settings: { disabled: [], holdSeconds: 2 },
    });
    expect(repo.suspendedKeys).toEqual(['games:plata']);
    repo.enqueue([plataPut(1)]);
    await tick();
    expect(await rawAll(name, 'games')).toEqual([original]);
    expect(await rawAll(name, 'quarantine')).toEqual([]);
    expect(seen).toEqual([]);

    // Step 2–3: the quarantine copy commits, then the notice is dispatched; the original is still unchanged at that moment.
    release();
    await vi.waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    expect(seen[0]?.kind).toBe('read-failed');
    expect(seen[0]?.games).toEqual([original]);
    expect(seen[0]?.suspended).toEqual(['games:plata']);
    expect(seen[0]?.quarantine).toEqual([
      { store: 'games', key: 'plata', raw: original, reason: 'invalid', at: expect.any(String) as string },
    ]);
    expect(await rawAll(name, 'games')).toEqual([original]);
    expect(repo.suspendedKeys).toEqual(['games:plata']);

    // Only once the notice is in state is the key released, so the next normal save may replace the original.
    noticeInState();
    await restored.recovery;
    expect(repo.suspendedKeys).toEqual([]);
    expect(repo.quarantined).toBe(1);
    repo.enqueue([plataPut(4)]);
    await repo.whenIdle();
    expect(await rawAll(name, 'games')).toEqual([{ ...record(4), gameId: 'plata' }]);
    expect(await rawAll(name, 'quarantine')).toHaveLength(1);
    opened.close();
  });

  test('AC-10: a failing quarantine tx keeps the original after more gameplay, the key stays suspended, both notices are shown', async () => {
    const original = brokenPlata();
    const { name, opened } = await seeded([{ store: 'games', value: original }]);
    const { store, release } = gated(opened.store, 'fail');
    const notices: string[] = [];
    const repo = createRepository(store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed,
      notify: (kind) => void notices.push(kind),
    });
    release();
    await restored.recovery;
    expect(notices).toEqual(['read-failed', 'write-failed']);
    expect(repo.suspendedKeys).toEqual(['games:plata']);
    expect(repo.quarantined).toBe(0);

    // Further gameplay: saves of the suspended game are not written, a completion still stores its history entry.
    repo.enqueue([
      plataPut(3),
      { type: 'completeTask', record: { ...record(4), gameId: 'plata' }, history: history('t-9') },
    ]);
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    expect(await rawAll(name, 'games')).toEqual([original, record(2)]);
    expect(await rawAll(name, 'history')).toEqual([history('t-9')]);
    expect(await rawAll(name, 'quarantine')).toEqual([]);
    expect(repo.suspendedKeys).toEqual(['games:plata']);
    opened.close();
  });

  test('AC-10: recovery never lowers the level', async () => {
    const original = plataRecord({
      level: 9,
      activeTask: { ...(plataRecord().activeTask as object), level: 9, moduleId: 'check' },
    });
    const { opened } = await seeded([{ store: 'games', value: original }]);
    const notices: string[] = [];
    const repo = createRepository(opened.store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed,
      notify: (kind) => void notices.push(kind),
    });
    await restored.recovery;
    expect(restored.games.plata?.level).toBe(9);
    expect(restored.games.plata?.activeTask).toBeNull();
    expect(notices).toEqual(['read-failed']);
    opened.close();
  });

  test('AC-10: a record with v=2 is quarantined, shows unsupported-version and is never overwritten in the session', async () => {
    const future = { v: 2, gameId: 'pult', shape: 'from a newer app' };
    const { name, opened } = await seeded([
      { store: 'games', value: future },
      { store: 'games', value: plataRecord() },
    ]);
    const notices: string[] = [];
    const repo = createRepository(opened.store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed,
      notify: (kind) => void notices.push(kind),
    });
    await restored.recovery;
    expect(notices).toEqual(['unsupported-version']);
    expect(restored.games.pult?.level).toBe(1);
    expect(restored.games.plata).toEqual(plataRecord());
    expect(repo.suspendedKeys).toEqual(['games:pult']);
    expect(await rawAll(name, 'quarantine')).toEqual([
      {
        store: 'games',
        key: 'pult',
        raw: future,
        reason: 'unsupported-version',
        at: expect.any(String) as string,
      },
    ]);
    repo.enqueue([putGame(5)]);
    await repo.whenIdle();
    expect(await rawAll(name, 'games')).toContainEqual(future);
    expect(repo.suspendedKeys).toEqual(['games:pult']);
    opened.close();
  });

  test('AC-10: invalid history and app records are set aside; valid history stays', async () => {
    const badHistory = { ...history('t-bad'), outcome: 'interrupted' };
    const badApp = { v: 1, key: 'app', reducedMotionOverride: 'yes', lastActiveGameId: null };
    const { name, opened } = await seeded([
      { store: 'history', value: history('t-ok') },
      { store: 'history', value: badHistory },
      { store: 'app', value: badApp },
    ]);
    const notices: string[] = [];
    const repo = createRepository(opened.store);
    const restored = await repo.restore({
      modules: doubles,
      newSeed,
      notify: (kind) => void notices.push(kind),
    });
    await restored.recovery;
    expect(restored.history).toEqual([history('t-ok')]);
    expect(restored.app).toBeNull();
    expect(notices).toEqual(['read-failed']);
    const quarantine = (await rawAll(name, 'quarantine')) as Array<{
      store: string;
      key: unknown;
      raw: unknown;
    }>;
    expect(quarantine.map(({ store, key, raw }) => ({ store, key, raw }))).toEqual(
      expect.arrayContaining([
        { store: 'history', key: 't-bad', raw: badHistory },
        { store: 'app', key: 'app', raw: badApp },
      ]),
    );
    expect(await rawAll(name, 'history')).toHaveLength(2);
    opened.close();
  });
});

// T-902 (verification a2, D-2; AC-10, data-model.md "Notices" write-failed: "in-memory state kept; next write retried; nothing
// deleted"): a failed write is kept and replayed before the next write, in its original order; a replayed older put never
// overwrites a newer value of the same key; suspended keys stay untouched; `pendingWrites` counts the records waiting for a retry.
describe('retry of failed writes', () => {
  const appRecord = (lastActiveGameId: 'pult' | 'plata' | null): PersistOp => ({
    type: 'putApp',
    record: { v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId },
  });
  const plataPut = (level: number): PersistOp => ({
    type: 'putGame',
    record: { ...record(level), gameId: 'plata' },
  });

  /** Wraps a memory store: while `failing` is on every write rejects like an aborted transaction; every attempt is recorded. */
  function flaky(inner: RecordStore = createMemoryStore()) {
    const attempts: Array<{ readonly puts: readonly StorePut[]; readonly ok: boolean }> = [];
    const control = { failing: false };
    const store: RecordStore = {
      kind: inner.kind,
      getAll: (s) => inner.getAll(s),
      async write(puts) {
        attempts.push({ puts, ok: !control.failing });
        if (control.failing) throw new DOMException('simulated abort', 'AbortError');
        await inner.write(puts);
      },
    };
    return { store, attempts, control };
  }

  test('AC-10: a completion that failed to save is written with the next successful write (D-2)', async () => {
    const { store, control } = flaky();
    const failures: PersistOp[] = [];
    const repo = createRepository(store, { onError: (_error, op) => failures.push(op) });
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    expect(failures).toEqual([complete('t-1')]);
    control.failing = false;
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.history, 'AC-10: the history entry of the failed completion is kept').toEqual([
      history('t-1'),
    ]);
    expect(loaded.games, 'AC-10: the newer game record wins').toEqual([record(2)]);
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-10: several failed ops are replayed in their original order, before the next write', async () => {
    const { store, attempts, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([complete('t-1'), plataPut(3), appRecord('pult')]);
    await repo.whenIdle();
    control.failing = false;
    const before = attempts.length;
    repo.enqueue([putGame(4)]);
    await repo.whenIdle();
    const succeeded = attempts.slice(before).filter((a) => a.ok);
    expect(succeeded, 'one successful write carries the replay and the new op').toHaveLength(1);
    expect(succeeded[0]?.puts).toEqual([
      { store: 'history', value: history('t-1') },
      { store: 'games', value: { ...record(3), gameId: 'plata' } },
      { store: 'app', value: appRecord('pult').record },
      { store: 'games', value: record(4) },
    ]);
    const loaded = await repo.load();
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.games).toEqual(expect.arrayContaining([record(4), { ...record(3), gameId: 'plata' }]));
    expect(loaded.app).toEqual([appRecord('pult').record]);
  });

  test('AC-10: of two failed puts of one key only the newer is replayed', async () => {
    const { store, attempts, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([putGame(2), putGame(3)]);
    await repo.whenIdle();
    control.failing = false;
    const before = attempts.length;
    repo.enqueue([appRecord(null)]);
    await repo.whenIdle();
    const written = attempts.slice(before).flatMap((a) => (a.ok ? a.puts : []));
    expect(written).toEqual([
      { store: 'games', value: record(3) },
      { store: 'app', value: appRecord(null).record },
    ]);
    expect((await repo.load()).games).toEqual([record(3)]);
  });

  test('AC-10: a replayed older put never overwrites a newer value of the same key', async () => {
    const { store, attempts, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    const before = attempts.length;
    repo.enqueue([putGame(5)]);
    await repo.whenIdle();
    const written = attempts.slice(before).flatMap((a) => (a.ok ? a.puts : []));
    expect(
      written.filter((put) => put.store === 'games'),
      'the stale record(1) of the failed completion is not written',
    ).toEqual([{ store: 'games', value: record(5) }]);
    repo.enqueue([appRecord('pult')]);
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(5)]);
    expect(loaded.history).toEqual([history('t-1')]);
  });

  test('AC-10: an older failed put is dropped once a newer value of its key has been saved', async () => {
    const inner = createMemoryStore();
    const { store, control } = flaky(inner);
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([putGame(1), appRecord('pult')]);
    await repo.whenIdle();
    expect(repo.pendingWrites, 'two records wait for a retry').toBe(2);
    control.failing = false;
    repo.enqueue([putGame(6)]);
    await repo.whenIdle();
    expect(repo.pendingWrites).toBe(0);
    expect((await repo.load()).games).toEqual([record(6)]);
    expect((await repo.load()).app).toEqual([appRecord('pult').record]);
  });

  test('AC-10: pendingWrites counts the records waiting for a retry until they are saved', async () => {
    const { store, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    expect(repo.pendingWrites, 'history entry + game record wait for a retry').toBe(2);
    repo.enqueue([plataPut(2)]);
    await repo.whenIdle();
    expect(repo.pendingWrites, 'a later failed op adds its record').toBe(3);
    control.failing = false;
    repo.enqueue([appRecord(null)]);
    await repo.whenIdle();
    expect(repo.pendingWrites).toBe(0);
    const loaded = await repo.load();
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.games).toEqual(expect.arrayContaining([record(1), { ...record(2), gameId: 'plata' }]));
  });

  test('AC-10: each failed op is reported once; replays that fail again are not reported again', async () => {
    const { store, control } = flaky();
    const failures: PersistOp[] = [];
    const repo = createRepository(store, { onError: (_error, op) => failures.push(op) });
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    repo.enqueue([plataPut(2)]);
    await repo.whenIdle();
    expect(failures).toEqual([complete('t-1'), plataPut(2)]);
    control.failing = false;
    repo.enqueue([appRecord(null)]);
    await repo.whenIdle();
    expect(failures).toHaveLength(2);
  });

  // T-904 (Verifier a2 case L4): storage recovers and no later write comes; the app asks for a replay when the page is hidden.
  test('AC-10: replayKept writes the kept puts without a new op once storage works again', async () => {
    const { store, attempts, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    repo.replayKept();
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.history, 'AC-10: the failed completion is saved by the replay').toEqual([history('t-1')]);
    expect(loaded.games).toEqual([record(1)]);
    expect(repo.pendingWrites).toBe(0);
    const before = attempts.length;
    repo.replayKept();
    await repo.whenIdle();
    expect(attempts.length, 'nothing kept → no write').toBe(before);
  });

  test('AC-10: replayKept while storage still fails keeps the puts and reports nothing new', async () => {
    const { store, control } = flaky();
    const failures: PersistOp[] = [];
    const repo = createRepository(store, { onError: (_error, op) => failures.push(op) });
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    repo.replayKept();
    await repo.whenIdle();
    expect(repo.pendingWrites, 'both records still wait').toBe(2);
    expect(failures).toHaveLength(1);
    control.failing = false;
    repo.enqueue([putGame(3)]);
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.games).toEqual([record(3)]);
  });

  test('AC-10: replayKept runs after queued writes, so it never overwrites a newer value', async () => {
    const { store, control } = flaky();
    const repo = createRepository(store);
    control.failing = true;
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    repo.enqueue([putGame(4)]);
    repo.replayKept();
    await repo.whenIdle();
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(4)]);
    expect(loaded.history).toEqual([history('t-1')]);
  });

  test('AC-10: a value that can never be stored is not retried and does not block later writes', async () => {
    const { store, control } = flaky();
    const repo = createRepository(store);
    control.failing = false;
    const bad: PersistOp = { type: 'putGame', record: { ...record(2), settings: { fn: () => 1 } } };
    repo.enqueue([bad]);
    await repo.whenIdle();
    expect(repo.pendingWrites).toBe(0);
    repo.enqueue([appRecord('pult')]);
    await repo.whenIdle();
    expect((await repo.load()).app).toEqual([appRecord('pult').record]);
  });

  test('AC-10: a replay never touches a suspended key; nothing is deleted', async () => {
    const inner = createMemoryStore();
    const future = { v: 2, gameId: 'pult', shape: 'from a newer app' };
    await inner.write([{ store: 'games', value: future }]);
    const { store, attempts, control } = flaky(inner);
    const repo = createRepository(store);
    const restored = await repo.restore({
      modules: { plata: makeDoubleModule() },
      newSeed: () => 7,
      notify: () => undefined,
    });
    await restored.recovery;
    expect(repo.suspendedKeys).toEqual(['games:pult']);
    control.failing = true;
    repo.enqueue([complete('t-1'), plataPut(2)]);
    await repo.whenIdle();
    control.failing = false;
    const before = attempts.length;
    repo.enqueue([appRecord('plata')]);
    await repo.whenIdle();
    const written = attempts.slice(before).flatMap((a) => (a.ok ? a.puts : []));
    expect(written.some((put) => put.store === 'games' && keyOfGame(put.value) === 'pult')).toBe(false);
    const loaded = await repo.load();
    expect(loaded.games).toEqual(expect.arrayContaining([future, { ...record(2), gameId: 'plata' }]));
    expect(loaded.games).toHaveLength(2);
    expect(loaded.history).toEqual([history('t-1')]);
    expect(repo.suspendedKeys).toEqual(['games:pult']);
    expect(repo.pendingWrites).toBe(0);
  });

  const keyOfGame = (value: unknown): unknown => (value as { gameId?: unknown } | null)?.gameId;
});

// T-905 (verification a3, D-3; AC-10, data-model.md "Write journal"): kept puts are mirrored synchronously into a write journal that
// survives a real reload. The journal holds only puts not yet committed (updated when they are written or superseded). At boot
// `restore` validates the journal puts like stored records, writes the valid ones to the store in their original order and clears
// the journal only after that write has committed; invalid entries are set aside in `quarantine` (T-913, unusable-journal.test.ts);
// suspended keys are never written.
// T-920 (a): `restored.history` is oldest first by `completedAt`, entries of equal time by ascending `id` (the only tie order that is the
// same before and after a journal entry has moved into the store); the history screen shows it reversed, so newest first (AC-11).
describe('history order after a reload (T-920)', () => {
  const restoreOptions = { modules: {}, newSeed: () => 9, notify: () => undefined };
  const entryAt = (id: string, minute: number, level = 1): HistoryEntry => ({
    ...history(id),
    level,
    completedAt: `2026-12-27T10:${String(minute).padStart(2, '0')}:00.000Z`,
  });
  const put = (value: HistoryEntry): StorePut => ({ store: 'history', value });
  const ids = (entries: readonly HistoryEntry[]) => entries.map((entry) => entry.id);
  const journalOf = (entries: readonly HistoryEntry[]) => {
    let current: readonly unknown[] = entries.map(put);
    return {
      read: () => [...current],
      save: (puts: readonly unknown[]) => {
        current = [...puts];
      },
    };
  };

  // Completed in this order; sorted by id they would be a-third, k-second, m-fourth, z-first.
  const inTimeOrder = [
    entryAt('z-first', 1),
    entryAt('k-second', 2),
    entryAt('a-third', 3),
    entryAt('m-fourth', 4),
  ];

  /** Saves `entries` in IndexedDB, reopens the database and restores, with `journaled` left in the write journal. */
  async function reload(entries: readonly HistoryEntry[], journaled: readonly HistoryEntry[] = []) {
    const name = dbName();
    const first = await openRecordStore(name, indexedDB);
    await first.store.write(entries.map(put));
    first.close();
    const second = await openRecordStore(name, indexedDB);
    const repo = createRepository(second.store, { journal: journalOf(journaled) });
    const restored = await repo.restore(restoreOptions);
    await restored.recovery;
    second.close();
    return restored;
  }

  test('AC-9, AC-11: restored history is ordered by completion time, not by id', async () => {
    const restored = await reload(inTimeOrder);
    expect(ids(restored.history)).toEqual(['z-first', 'k-second', 'a-third', 'm-fourth']);
  });

  test('AC-9, AC-11: entries from the write journal take their place by completion time', async () => {
    const [first, second, third, fourth] = inTimeOrder as [
      HistoryEntry,
      HistoryEntry,
      HistoryEntry,
      HistoryEntry,
    ];
    // Journaled: one older than a stored entry, one already stored (committed, but the page never heard of it).
    const restored = await reload([first, third, fourth], [second, third]);
    expect(ids(restored.history)).toEqual(['z-first', 'k-second', 'a-third', 'm-fourth']);
  });

  test('AC-9, AC-11: entries of equal time are ordered by id, the same with and without the journal', async () => {
    const [a, b, c] = [entryAt('a', 5), entryAt('b', 5), entryAt('c', 5)];
    const older = entryAt('x', 1);
    const expected = ['x', 'a', 'b', 'c'];
    const journaled = await reload([b, c, older], [a]);
    expect.soft(ids(journaled.history), 'a journaled').toEqual(expected);
    const stored = await reload([c, b, a, older]);
    expect(ids(stored.history), 'all stored').toEqual(expected);
  });

  test('AC-9, AC-11: a completion after the reload is shown on top of the restored history', async () => {
    const restored = await reload(inTimeOrder);
    const modules = { plata: lifecycleStep(makeDoubleModule()) };
    const step: AppEvent = {
      type: 'INPUT',
      gameId: 'plata',
      input: { type: 'action', name: 'rep' },
      at: '2026-12-27T11:00:00.000Z',
    };
    const events: readonly AppEvent[] = [
      { type: 'HYDRATE', games: {}, history: restored.history, app: initialAppState().app },
      { type: 'OPEN', gameId: 'plata', moduleId: 'plata', fresh: { taskId: 'b-new', seed: 1 } },
      { type: 'START', gameId: 'plata' },
      { type: 'REMINDER_CLOSE' },
      step,
      step,
      step,
    ];
    const state = events.reduce((s, event) => appReducer(s, event, modules), initialAppState());
    expect(ids([...state.history].reverse()), 'as the history screen shows it').toEqual([
      'b-new',
      'm-fourth',
      'a-third',
      'k-second',
      'z-first',
    ]);
  });
});

describe('write journal (T-905)', () => {
  /** A journal in memory that records every save. */
  function memoryJournal(initial: unknown[] = []) {
    const state = { current: [...initial], saves: 0 };
    return {
      state,
      journal: {
        read: () => [...state.current],
        save(puts: readonly unknown[]) {
          state.current = structuredClone([...puts]);
          state.saves += 1;
        },
      },
    };
  }

  /** A memory store that rejects a write when `fails(puts)` says so; every attempt is recorded. */
  function failingWhen(
    fails: (puts: readonly StorePut[]) => boolean,
    inner: RecordStore = createMemoryStore(),
  ) {
    const attempts: Array<{ readonly puts: readonly StorePut[]; readonly ok: boolean }> = [];
    const store: RecordStore = {
      kind: inner.kind,
      getAll: (s) => inner.getAll(s),
      async write(puts) {
        const fail = fails(puts);
        attempts.push({ puts, ok: !fail });
        if (fail) throw new DOMException('simulated abort', 'AbortError');
        await inner.write(puts);
      },
    };
    return { store, attempts, inner };
  }

  const restoreOptions = { modules: {}, newSeed: () => 9, notify: () => undefined };
  const historyPut = (id: string): StorePut => ({ store: 'history', value: history(id) });
  const gamePut = (level: number): StorePut => ({ store: 'games', value: record(level) });

  test('AC-10: the puts of a failed write are in the journal as soon as the failure is handled, in order', async () => {
    const { journal, state } = memoryJournal();
    const control = { failing: true };
    const { store } = failingWhen(() => control.failing);
    const repo = createRepository(store, { journal });
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    expect(state.current).toEqual([historyPut('t-1'), gamePut(1)]);
    expect(repo.pendingWrites).toBe(2);
  });

  test('AC-10: once the kept puts are written by the next write, the journal is empty', async () => {
    const { journal, state } = memoryJournal();
    const control = { failing: true };
    const { store } = failingWhen(() => control.failing);
    const repo = createRepository(store, { journal });
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    expect(state.current).toEqual([]);
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-10: once replayKept has written the kept puts, the journal is empty', async () => {
    const { journal, state } = memoryJournal();
    const control = { failing: true };
    const { store } = failingWhen(() => control.failing);
    const repo = createRepository(store, { journal });
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    repo.replayKept();
    await repo.whenIdle();
    expect(state.current).toEqual([]);
  });

  test('AC-10: a kept put superseded by a newer committed put of its key leaves the journal', async () => {
    const { journal, state } = memoryJournal();
    const control = { failing: true };
    // After recovery, writes with the history entry still fail; the game record alone saves.
    const { store } = failingWhen((puts) => control.failing || puts.some((put) => put.store === 'history'));
    const repo = createRepository(store, { journal });
    repo.enqueue([complete('t-1')]);
    await repo.whenIdle();
    control.failing = false;
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    expect(state.current, 'only the history put is still not committed').toEqual([historyPut('t-1')]);
    expect(repo.pendingWrites).toBe(1);
  });

  test('AC-10: at boot the journal puts are written in their original order, restored, and the journal is cleared', async () => {
    const inner = createMemoryStore();
    await inner.write([historyPut('t-0'), historyPut('t-1')]);
    const { journal, state } = memoryJournal([historyPut('t-1'), gamePut(2), historyPut('t-2')]);
    const { store, attempts } = failingWhen(() => false, inner);
    const repo = createRepository(store, { journal });
    const restored = await repo.restore(restoreOptions);
    expect(attempts.map((a) => a.puts)).toEqual([[historyPut('t-1'), gamePut(2), historyPut('t-2')]]);
    expect(state.current).toEqual([]);
    expect(restored.games.pult).toEqual(record(2));
    expect(restored.history.map((h) => h.id).sort(), 'no duplicate of an entry already stored').toEqual([
      't-0',
      't-1',
      't-2',
    ]);
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(2)]);
    expect(loaded.history).toHaveLength(3);
    expect(repo.pendingWrites).toBe(0);
  });

  test('AC-10: the journal is cleared only after the boot write has committed', async () => {
    const store = manualStore();
    const { journal, state } = memoryJournal([historyPut('t-1'), gamePut(1)]);
    const repo = createRepository(store, { journal });
    const restoring = repo.restore(restoreOptions);
    await tick();
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]?.puts).toEqual([historyPut('t-1'), gamePut(1)]);
    expect(state.current, 'still journaled while the write is pending').toHaveLength(2);
    store.calls[0]?.resolve();
    await restoring;
    expect(state.current).toEqual([]);
  });

  test('AC-10: invalid journal entries are set aside and logged, never applied, and stored data is not deleted (T-913)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inner = createMemoryStore();
    await inner.write([historyPut('t-0'), gamePut(4)]);
    const { journal, state } = memoryJournal([
      'garbage',
      null,
      { store: 'games', value: { v: 1, gameId: 'nope' } },
      { store: 'games', value: { ...record(1), v: 2 } },
      { store: 'quarantine', value: { store: 'games', key: 'pult', raw: 1, reason: 'invalid', at: AT } },
      { store: 'nowhere', value: history('t-9') },
      { store: 'history', value: { ...history('t-8'), outcome: 'lost' } },
      historyPut('t-1'),
    ]);
    const { store, attempts } = failingWhen(() => false, inner);
    const repo = createRepository(store, { journal });
    const restored = await repo.restore(restoreOptions);
    await restored.recovery;
    expect(
      attempts.flatMap((a) => a.puts).filter((put) => put.store !== 'quarantine'),
      'only the valid entry is written to the saved records',
    ).toEqual([historyPut('t-1')]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('journal'));
    const loaded = await repo.load();
    expect(loaded.games).toEqual([record(4)]);
    expect(loaded.history).toEqual(expect.arrayContaining([history('t-0'), history('t-1')]));
    expect(loaded.history).toHaveLength(2);
    expect(restored.games.pult).toEqual(record(4));
    expect(state.current).toEqual([]);
    expect(repo.quarantined, 'every unusable journal entry is quarantined (T-913)').toBe(7);
    warn.mockRestore();
  });

  test('AC-10: a journal put to a suspended key is never written; the stored original stays', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inner = createMemoryStore();
    const future = { v: 2, gameId: 'pult', shape: 'from a newer app' };
    await inner.write([{ store: 'games', value: future }]);
    const { journal } = memoryJournal([gamePut(3), historyPut('t-1')]);
    const { store, attempts } = failingWhen(() => false, inner);
    const repo = createRepository(store, { journal });
    const restored = await repo.restore(restoreOptions);
    await restored.recovery;
    const written = attempts.flatMap((a) => a.puts).filter((put) => put.store !== 'quarantine');
    expect(written).toEqual([historyPut('t-1')]);
    expect((await repo.load()).games).toEqual([future]);
    expect(repo.suspendedKeys).toEqual(['games:pult']);
    expect(restored.games.pult?.level, 'the suspended key is not restored from the journal').not.toBe(3);
    warn.mockRestore();
  });

  test('AC-10: a failing boot write keeps the journal, counts it as pending and replays it with the next write', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const control = { failing: true };
    const { journal, state } = memoryJournal([historyPut('t-1'), gamePut(1)]);
    const { store } = failingWhen(() => control.failing);
    const repo = createRepository(store, { journal });
    const restored = await repo.restore(restoreOptions);
    expect(
      restored.history.map((h) => h.id),
      'kept in memory like any kept put',
    ).toEqual(['t-1']);
    expect(state.current).toEqual([historyPut('t-1'), gamePut(1)]);
    expect(repo.pendingWrites).toBe(2);
    control.failing = false;
    repo.enqueue([putGame(2)]);
    await repo.whenIdle();
    expect(state.current).toEqual([]);
    const loaded = await repo.load();
    expect(loaded.history).toEqual([history('t-1')]);
    expect(loaded.games).toEqual([record(2)]);
    warn.mockRestore();
  });

  // T-910 (final code review of 0f7cfdb, issue 2): the page that wrote the journal may never have reported the failure.
  test('AC-10: a failing boot replay sends one write-failed notice without waiting for it; the put stays kept and journaled (T-910)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { journal, state } = memoryJournal([gamePut(2)]);
    const { store, attempts } = failingWhen(() => true);
    const onError = vi.fn();
    const repo = createRepository(store, { journal, onError });
    const notices: string[] = [];
    const restoring = repo.restore({
      ...restoreOptions,
      // Like the app's notice port at boot: it settles only once the provider has mounted, which is after `restore`.
      notify: (kind) => {
        notices.push(kind);
        return new Promise<void>(() => undefined);
      },
    });
    const restored = await Promise.race([
      restoring,
      new Promise<'blocked'>((resolve) => setTimeout(resolve, 500, 'blocked')),
    ]);
    if (restored === 'blocked') throw new Error('AC-10: restore waits for the notice, the app never mounts');
    await restored.recovery;
    await repo.whenIdle();

    expect(attempts, 'precondition: the replay was tried once and failed').toEqual([
      { puts: [gamePut(2)], ok: false },
    ]);
    expect(restored.games.pult, 'the journaled record is in the restored state').toEqual(record(2));
    expect(repo.pendingWrites, 'the put stays kept').toBe(1);
    expect(state.current, 'the put stays journaled').toEqual([gamePut(2)]);
    expect(onError, 'no op failed, so only the notice reports it').not.toHaveBeenCalled();
    expect(notices, 'AC-10: exactly one write-failed notice').toEqual(['write-failed']);
    warn.mockRestore();
  });

  test('AC-10: a successful boot replay sends no notice (T-910)', async () => {
    const { journal, state } = memoryJournal([gamePut(2)]);
    const { store, attempts } = failingWhen(() => false);
    const repo = createRepository(store, { journal });
    const notify = vi.fn();
    const restored = await repo.restore({ ...restoreOptions, notify });
    await restored.recovery;
    await repo.whenIdle();
    expect(attempts).toEqual([{ puts: [gamePut(2)], ok: true }]);
    expect(state.current).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  test('AC-10: an empty journal writes nothing at boot', async () => {
    const { journal, state } = memoryJournal();
    const { store, attempts } = failingWhen(() => false);
    const repo = createRepository(store, { journal });
    await repo.restore(restoreOptions);
    expect(attempts).toEqual([]);
    expect(state.saves).toBe(0);
  });

  // T-906 (final code review; AC-10, AC-6): the journal is write-ahead. When a store write starts, the journal already holds exactly the
  // puts of that write plus the kept puts not in it, so a page that dies after the commit but before the continuation never leaves an
  // older value for the next boot to write over the committed one. It shrinks only after the commit and stays on failure.
  describe('write-ahead (T-906)', () => {
    /** A store whose writes the test settles; each call records what the journal held at the moment the write started. */
    function heldStore(state: { readonly current: readonly unknown[] }) {
      const inner = createMemoryStore();
      const calls: Array<{
        readonly puts: readonly StorePut[];
        readonly journaled: readonly unknown[];
        /** Commits the transaction without telling the page: the state a page that dies in that window leaves behind. */
        commitOnly(): Promise<void>;
        commit(): Promise<void>;
        fail(): void;
      }> = [];
      const store: RecordStore = {
        kind: inner.kind,
        getAll: (s) => inner.getAll(s),
        write: (puts) =>
          new Promise<void>((resolve, reject) => {
            calls.push({
              puts,
              journaled: [...state.current],
              commitOnly: () => inner.write(puts),
              commit: async () => {
                await inner.write(puts);
                resolve();
              },
              fail: () => {
                reject(new DOMException('simulated abort', 'AbortError'));
              },
            });
          }),
      };
      const call = (i: number) => {
        const found = calls[i];
        if (found === undefined) throw new Error(`store write ${String(i)} has not started`);
        return found;
      };
      return { store, inner, calls, call };
    }

    /** A repository with a held store and a journal, after `op` has failed to save. */
    async function afterFailed(op: PersistOp) {
      const { journal, state } = memoryJournal();
      const held = heldStore(state);
      const repo = createRepository(held.store, { journal });
      repo.enqueue([op]);
      await tick();
      held.call(0).fail();
      await repo.whenIdle();
      return { ...held, repo, state };
    }

    /** The next page: a new repository on the committed store and the journal the dead page left. */
    async function bootFrom(inner: RecordStore, left: readonly unknown[]) {
      const { journal, state } = memoryJournal([...left]);
      const repo = createRepository(inner, { journal });
      const restored = await repo.restore(restoreOptions);
      await restored.recovery;
      return { restored, loaded: await repo.load(), state };
    }

    const completeAt = (id: string, level: number): PersistOp => ({
      type: 'completeTask',
      record: record(level),
      history: history(id),
    });
    const sameSet = (puts: readonly StorePut[]) => [...puts].map((put) => JSON.stringify(put)).sort();
    const asSet = (entries: readonly unknown[]) => entries.map((entry) => JSON.stringify(entry)).sort();

    test('AC-10: a newer put replaces the kept put of its key in the journal before its write starts; a boot after the commit keeps the newer record', async () => {
      const { repo, state, inner, call } = await afterFailed(putGame(1));
      expect(state.current).toEqual([gamePut(1)]);
      repo.enqueue([putGame(2)]);
      await tick();
      expect(call(1).puts).toEqual([gamePut(2)]);
      expect.soft(call(1).journaled, 'journal when the newer write starts').toEqual([gamePut(2)]);
      await call(1).commitOnly();
      const next = await bootFrom(inner, state.current);
      expect.soft(next.loaded.games, 'stored record after the boot replay').toEqual([record(2)]);
      expect.soft(next.restored.games.pult, 'restored record').toEqual(record(2));
      expect(next.state.current).toEqual([]);
    });

    test('AC-6: a completion written together with a kept one: a boot after the commit keeps both history entries and the newer game record', async () => {
      const { repo, state, inner, call } = await afterFailed(completeAt('t-1', 1));
      repo.enqueue([completeAt('t-2', 2)]);
      await tick();
      const all = [historyPut('t-1'), historyPut('t-2'), gamePut(2)];
      expect(sameSet(call(1).puts)).toEqual(sameSet(all));
      expect.soft(asSet(call(1).journaled), 'journal when the combined write starts').toEqual(sameSet(all));
      await call(1).commitOnly();
      const next = await bootFrom(inner, state.current);
      expect.soft(next.loaded.games, 'stored record after the boot replay').toEqual([record(2)]);
      expect.soft(next.restored.games.pult, 'restored record').toEqual(record(2));
      expect(next.loaded.history.map((h) => (h as HistoryEntry).id).sort()).toEqual(['t-1', 't-2']);
    });

    test('AC-10: when the combined write fails and the new put is written alone, the journal holds it and the kept puts not in that write', async () => {
      const { repo, state, inner, call } = await afterFailed(complete('t-1'));
      repo.enqueue([putGame(2)]);
      await tick();
      call(1).fail();
      await tick();
      expect(call(2).puts, 'the new put alone').toEqual([gamePut(2)]);
      expect
        .soft(asSet(call(2).journaled), 'journal when the single write starts')
        .toEqual(sameSet([historyPut('t-1'), gamePut(2)]));
      await call(2).commitOnly();
      const next = await bootFrom(inner, state.current);
      expect.soft(next.loaded.games, 'stored record after the boot replay').toEqual([record(2)]);
      expect(next.loaded.history, 'the kept completion is not lost').toEqual([history('t-1')]);
    });

    test('AC-10: a write with nothing kept is journaled before it starts and leaves the journal only after its commit', async () => {
      const { journal, state } = memoryJournal();
      const { store, call } = heldStore(state);
      const repo = createRepository(store, { journal });
      repo.enqueue([complete('t-1')]);
      await tick();
      expect
        .soft(call(0).journaled, 'journal when the write starts')
        .toEqual([historyPut('t-1'), gamePut(1)]);
      expect.soft(state.current, 'still journaled while pending').toEqual([historyPut('t-1'), gamePut(1)]);
      await call(0).commit();
      await repo.whenIdle();
      expect(state.current, 'cleared after the commit').toEqual([]);
      expect(repo.pendingWrites).toBe(0);
    });

    test('AC-10: replayKept: the kept puts stay journaled until the replay commits; a boot after the commit restores them once', async () => {
      const { repo, state, inner, call } = await afterFailed(complete('t-1'));
      repo.replayKept();
      await tick();
      expect(call(1).journaled).toEqual([historyPut('t-1'), gamePut(1)]);
      await call(1).commitOnly();
      expect(state.current, 'not cleared before the page hears of the commit').toHaveLength(2);
      const next = await bootFrom(inner, state.current);
      expect(next.loaded.history).toEqual([history('t-1')]);
      expect(next.loaded.games).toEqual([record(1)]);
    });

    test('AC-10: replayKept followed by a newer put: once the newer write starts, the journal holds only the newer value', async () => {
      const { repo, state, inner, call } = await afterFailed(putGame(1));
      repo.replayKept();
      repo.enqueue([putGame(2)]);
      await tick();
      expect(call(1).puts).toEqual([gamePut(1)]);
      await call(1).commit();
      await tick();
      expect(call(2).puts).toEqual([gamePut(2)]);
      expect.soft(call(2).journaled, 'journal when the newer write starts').toEqual([gamePut(2)]);
      await call(2).commitOnly();
      const next = await bootFrom(inner, state.current);
      expect(next.loaded.games).toEqual([record(2)]);
    });

    test('AC-10: a value that can never be stored leaves the journal when its write fails; only the kept puts stay in it', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      // The real journal: its JSON drops the function, so a leftover entry would look like a valid, altered record at the next boot.
      const items = new Map<string, string>();
      const storage = {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, text: string) => void items.set(key, text),
        removeItem: (key: string) => void items.delete(key),
      } as unknown as Storage;
      const journal = createWriteJournal('k', () => storage);
      const control = { failing: false };
      const seen: unknown[][] = [];
      const store: RecordStore = {
        kind: 'memory',
        getAll: () => Promise.resolve([]),
        write: async (puts) => {
          seen.push(journal.read());
          structuredClone(puts);
          await Promise.resolve();
          if (control.failing) throw new DOMException('simulated abort', 'AbortError');
        },
      };
      const repo = createRepository(store, { journal });
      const unstorable = {
        type: 'putGame',
        record: { ...record(7), gameId: 'plata', settings: { bad: () => 1 } },
      } as unknown as PersistOp;

      repo.enqueue([unstorable]);
      await repo.whenIdle();
      expect(seen[0], 'journaled, altered, while the write is tried').toEqual([
        { store: 'games', value: { ...record(7), gameId: 'plata' } },
      ]);
      expect(journal.read(), 'nothing kept: the journal is empty').toEqual([]);

      control.failing = true;
      repo.enqueue([putGame(1)]);
      await repo.whenIdle();
      repo.enqueue([unstorable]);
      await repo.whenIdle();
      expect(journal.read(), 'only the kept put').toEqual([gamePut(1)]);
      expect(repo.pendingWrites).toBe(1);
      warn.mockRestore();
    });

    test('AC-10: a failed newer write stays journaled with its newer value, and the next boot saves it', async () => {
      const { repo, state, inner, call } = await afterFailed(putGame(1));
      repo.enqueue([putGame(2)]);
      await tick();
      call(1).fail();
      await repo.whenIdle();
      expect(state.current).toEqual([gamePut(2)]);
      expect(repo.pendingWrites).toBe(1);
      const next = await bootFrom(inner, state.current);
      expect(next.loaded.games).toEqual([record(2)]);
      expect(next.state.current).toEqual([]);
    });
  });
});
