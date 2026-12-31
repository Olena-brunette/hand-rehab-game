// AC-9: the memory store keeps records by their key path and returns copies, so a save reads back the same records.
// AC-6: a write batch is all-or-nothing and `put` by key is idempotent (a history entry with the same id is stored once).
import { describe, expect, test } from 'vitest';

import { createMemoryStore } from './memory-store';

const game = (level: number) => ({
  v: 1,
  gameId: 'pult',
  level,
  seed: 7,
  generatorVersion: 1,
  activeTask: null,
  settings: {},
});
const entry = { v: 1, id: 'task-1', gameId: 'pult', moduleId: 'check', level: 1, outcome: 'completed' };
const app = { v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId: 'pult' };

describe('createMemoryStore', () => {
  test('AC-9: records written to each store read back equal', async () => {
    const store = createMemoryStore();
    await store.write([
      { store: 'games', value: game(2) },
      { store: 'history', value: entry },
      { store: 'app', value: app },
    ]);
    expect(await store.getAll('games')).toEqual([game(2)]);
    expect(await store.getAll('history')).toEqual([entry]);
    expect(await store.getAll('app')).toEqual([app]);
    expect(store.kind).toBe('memory');
  });

  test('AC-9: a put with an existing key replaces that record only', async () => {
    const store = createMemoryStore();
    await store.write([{ store: 'games', value: game(1) }]);
    await store.write([{ store: 'games', value: { ...game(1), gameId: 'plata' } }]);
    await store.write([{ store: 'games', value: game(3) }]);
    const games = await store.getAll('games');
    expect(games).toHaveLength(2);
    expect(games).toContainEqual(game(3));
    expect(games).toContainEqual({ ...game(1), gameId: 'plata' });
  });

  test('AC-6: the same history id written twice is stored once', async () => {
    const store = createMemoryStore();
    await store.write([{ store: 'history', value: entry }]);
    await store.write([{ store: 'history', value: entry }]);
    expect(await store.getAll('history')).toHaveLength(1);
  });

  test('AC-9: stored values are copies, isolated from the caller', async () => {
    const store = createMemoryStore();
    const value = { ...game(1), settings: { a: 1 } };
    await store.write([{ store: 'games', value }]);
    value.settings.a = 2;
    const [read] = (await store.getAll('games')) as Array<{ settings: { a: number } }>;
    expect(read?.settings.a).toBe(1);
    if (read !== undefined) read.settings.a = 3;
    expect(await store.getAll('games')).toEqual([{ ...game(1), settings: { a: 1 } }]);
  });

  test('AC-6: a batch that cannot be stored is rejected and writes nothing', async () => {
    const store = createMemoryStore();
    await expect(
      store.write([
        { store: 'history', value: entry },
        { store: 'games', value: { ...game(1), settings: { fn: () => 1 } } },
      ]),
    ).rejects.toThrow();
    expect(await store.getAll('history')).toEqual([]);
    expect(await store.getAll('games')).toEqual([]);
  });
});
