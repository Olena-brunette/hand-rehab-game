// AC-9: schema v1 creates the four stores and the `byGame` index; records saved through the IndexedDB store read back after the
// database is reopened, and reopening with the same code is a no-op upgrade (data-model.md "Migrations").
// AC-6: a completion batch (history + game) is one atomic transaction and `put` by id is idempotent.
// AC-10: `migrateRecord` is an identity for `v: 1` and reports any other version as unsupported.
import { describe, expect, test } from 'vitest';

import { createIdbStore, openDb } from './idb';
import { KEY_PATHS } from './repository';
import { DB_VERSION, migrateRecord, upgrades } from './schema';

let counter = 0;
const uniqueName = () => `idb-test-${String(++counter)}-${String(Date.now())}`;

const game = (level: number) => ({
  v: 1,
  gameId: 'pult',
  level,
  seed: 7,
  generatorVersion: 1,
  activeTask: null,
  settings: {},
  updatedAt: '2026-12-27T10:00:00.000Z',
});
const entry = (id: string) => ({
  v: 1,
  id,
  gameId: 'pult',
  moduleId: 'check',
  level: 1,
  seed: 7,
  generatorVersion: 1,
  completedAt: '2026-12-27T10:00:00.000Z',
  outcome: 'completed',
});
const app = { v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId: 'pult' };

const open = (name: string) => openDb(indexedDB, name, DB_VERSION, upgrades);

describe('schema v1', () => {
  test('AC-9: creates games, history, app and quarantine with their key paths and the byGame index', async () => {
    const db = await open(uniqueName());
    expect(db.version).toBe(1);
    expect([...db.objectStoreNames].sort()).toEqual(['app', 'games', 'history', 'quarantine']);
    const tx = db.transaction(['games', 'history', 'app', 'quarantine'], 'readonly');
    expect(tx.objectStore('games').keyPath).toBe(KEY_PATHS.games);
    expect(tx.objectStore('history').keyPath).toBe(KEY_PATHS.history);
    expect(tx.objectStore('app').keyPath).toBe(KEY_PATHS.app);
    expect(tx.objectStore('quarantine').autoIncrement).toBe(true);
    const index = tx.objectStore('history').index('byGame');
    expect(index.keyPath).toBe('gameId');
    db.close();
  });

  test('AC-9: reopening a v1 database with the same code keeps its records (no-op upgrade)', async () => {
    const name = uniqueName();
    const first = await open(name);
    await createIdbStore(first).write([{ store: 'games', value: game(2) }]);
    first.close();
    const second = await open(name);
    expect(second.version).toBe(1);
    expect(await createIdbStore(second).getAll('games')).toEqual([game(2)]);
    second.close();
  });

  test('AC-10: migrateRecord is an identity for v 1 and reports other versions as unsupported', () => {
    expect(migrateRecord('games', game(1))).toEqual({ ok: true, record: game(1) });
    expect(migrateRecord('history', { ...entry('a'), v: 2 })).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
  });
});

describe('createIdbStore', () => {
  test('AC-9: save → reopen → the same records in every store', async () => {
    const name = uniqueName();
    const db = await open(name);
    const store = createIdbStore(db);
    expect(store.kind).toBe('indexeddb');
    await store.write([
      { store: 'history', value: entry('t-1') },
      { store: 'games', value: game(3) },
    ]);
    await store.write([{ store: 'app', value: app }]);
    db.close();

    const reopened = createIdbStore(await open(name));
    expect(await reopened.getAll('games')).toEqual([game(3)]);
    expect(await reopened.getAll('history')).toEqual([entry('t-1')]);
    expect(await reopened.getAll('app')).toEqual([app]);
  });

  test('AC-6: the same completion written twice stores one history entry', async () => {
    const store = createIdbStore(await open(uniqueName()));
    const batch = [
      { store: 'history' as const, value: entry('t-1') },
      { store: 'games' as const, value: game(1) },
    ];
    await store.write(batch);
    await store.write(batch);
    expect(await store.getAll('history')).toEqual([entry('t-1')]);
    expect(await store.getAll('games')).toEqual([game(1)]);
  });

  test('AC-6: a batch whose game put fails is rejected and writes no history either', async () => {
    const store = createIdbStore(await open(uniqueName()));
    await expect(
      store.write([
        { store: 'history', value: entry('t-1') },
        { store: 'games', value: { ...game(1), settings: { fn: () => 1 } } },
      ]),
    ).rejects.toThrow();
    expect(await store.getAll('history')).toEqual([]);
    expect(await store.getAll('games')).toEqual([]);
  });
});
