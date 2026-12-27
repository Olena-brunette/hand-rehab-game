// AC-6: a completion is one atomic store write (history put + game save); repeated completions of one task id store one entry.
// AC-9: PersistOps are applied in order through a serial queue; `whenIdle` resolves only after pending writes; saved records load back.
// AC-9/AC-10 (IndexedDB, fake-indexeddb): saved records survive a reopen; a write abort is reported (write-failed) and the queue goes on;
// an open failure falls back to the memory store (storage-unavailable); a database at a newer version (VersionError) falls back to
// the memory store (unsupported-version) and is left untouched.
import { describe, expect, test } from 'vitest';

import type { HistoryEntry, PersistOp, StoredGameRecord } from '../../domain/persist-ops';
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
