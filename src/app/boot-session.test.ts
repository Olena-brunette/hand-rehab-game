// AC-9, AC-10 (T-909, final code review of 0f7cfdb, issue 1): saved data that cannot be read at boot is never overwritten in that
// session, neither in its database nor in its write journal; a healthy boot keeps saving to both.
import { describe, expect, test, vi } from 'vitest';

import { initialAppState, type NoticeKind } from '../domain/app-state';
import type { PersistOp, StoredGameRecord } from '../domain/persist-ops';
import { createWriteJournal, type WriteJournal } from '../platform/storage/journal';
import { createMemoryStore } from '../platform/storage/memory-store';
import type { RecordStore, StoreName, StorePut } from '../platform/storage/repository';
import { startSession } from './boot-session';

const AT = '2026-12-27T10:00:00.000Z';

const record = (level: number): StoredGameRecord => ({
  v: 1,
  gameId: 'plata',
  level,
  seed: 11,
  generatorVersion: 1,
  activeTask: null,
  settings: {},
  updatedAt: AT,
});
const history = (id: string, level: number) => ({
  v: 1 as const,
  id,
  gameId: 'plata' as const,
  moduleId: 'check' as const,
  level,
  seed: 11,
  generatorVersion: 1,
  completedAt: AT,
  outcome: 'completed' as const,
});
/** What the shell writes for a completion made from the default state. */
const PLAY: readonly PersistOp[] = [
  { type: 'putGame', record: record(1) },
  { type: 'completeTask', record: record(2), history: history('t-new', 1) },
  { type: 'putApp', record: { v: 1, key: 'app', reducedMotionOverride: false, lastActiveGameId: 'plata' } },
];

/** An IndexedDB-like store with Плата saved at level 5; reads of `unreadable` reject, every write is recorded. */
async function savedStore(unreadable: StoreName | null = null, games: unknown = record(5)) {
  const inner = createMemoryStore();
  await inner.write([
    { store: 'games', value: games },
    { store: 'history', value: history('t-4', 4) },
  ]);
  const writes: (readonly StorePut[])[] = [];
  const store: RecordStore = {
    kind: 'indexeddb',
    write: (puts) => {
      writes.push(puts);
      return inner.write(puts);
    },
    getAll: (name) =>
      name === unreadable ? Promise.reject(new Error(`cannot read ${name}`)) : inner.getAll(name),
  };
  return { store, inner, writes };
}

/** A journal that holds a completion the previous page could not save. */
function savedJournal() {
  let puts: readonly unknown[] = [
    { store: 'history', value: history('t-5', 5) },
    { store: 'games', value: record(5) },
  ];
  const save = vi.fn((next: readonly unknown[]) => {
    puts = next;
  });
  const journal: WriteJournal = { read: () => [...puts], save };
  return { journal, save };
}

function start(store: RecordStore, journal: WriteJournal, fallbackStore = createMemoryStore) {
  const notices: NoticeKind[] = [];
  const session = startSession({
    store,
    journal,
    fallbackStore,
    modules: {},
    restoreModules: {},
    newSeed: () => 7,
    notify: (kind) => {
      notices.push(kind);
      return Promise.resolve();
    },
  });
  return { session, notices };
}

describe('startSession', () => {
  for (const unreadable of ['games', 'history', 'app'] as const) {
    test(`AC-10: ${unreadable} cannot be read: nothing is written to the store or its journal, one storage-unavailable`, async () => {
      const { store, inner, writes } = await savedStore(unreadable);
      const { journal, save } = savedJournal();
      const { session, notices } = start(store, journal);
      const { repository, initialState } = await session;

      expect(initialState.games).toEqual(initialAppState().games);
      expect(initialState.history).toEqual([]);
      expect(initialState.app).toEqual(initialAppState().app);
      expect(repository.backend).toBe('memory');

      repository.enqueue(PLAY);
      repository.replayKept();
      await repository.whenIdle();
      expect((await repository.load()).games, 'the session itself keeps working').toEqual([record(2)]);
      expect(writes).toEqual([]);
      expect(save).not.toHaveBeenCalled();
      expect(notices).toEqual(['storage-unavailable']);

      // The next, healthy boot finds the saved level, the saved completion and the journaled one.
      const next = start({ ...store, getAll: (name) => inner.getAll(name) }, journal);
      const restored = (await next.session).initialState;
      expect(restored.games.plata?.level, 'AC-9').toBe(5);
      expect(restored.history.map((entry) => entry.id).sort(), 'AC-9').toEqual(['t-4', 't-5']);
      expect(next.notices).toEqual([]);
    });
  }

  // T-913: unusable journal data is set aside only by a boot that could read the saved records.
  for (const { name, text, notice } of [
    {
      name: 'an invalid entry',
      text: JSON.stringify({ v: 1, puts: [{ store: 'games', value: { ...record(6), level: 'corrupt' } }] }),
      notice: 'read-failed',
    },
    { name: 'truncated JSON', text: '{"v":1,"puts":[{"store":"games","val', notice: 'read-failed' },
    { name: 'format v: 2', text: '{"v":2,"puts":[]}', notice: 'read-failed' },
  ] as const) {
    test(`AC-10: saved data cannot be read and the journal is unusable (${name}): the journal is untouched; the next healthy boot reports it (T-913)`, async () => {
      const { store, inner, writes } = await savedStore('games');
      const items = new Map<string, string>([['k', text]]);
      const setItem = vi.fn((key: string, value: string) => {
        items.set(key, value);
      });
      const removeItem = vi.fn((key: string) => {
        items.delete(key);
      });
      const storage = {
        getItem: (key: string) => items.get(key) ?? null,
        setItem,
        removeItem,
      } as unknown as Storage;
      const journal = createWriteJournal('k', () => storage);
      const { session, notices } = start(store, journal);
      const { repository } = await session;
      repository.enqueue(PLAY);
      repository.replayKept();
      await repository.whenIdle();
      expect([...items]).toEqual([['k', text]]);
      expect(setItem).not.toHaveBeenCalled();
      expect(removeItem).not.toHaveBeenCalled();
      expect(writes).toEqual([]);
      expect(notices).toEqual(['storage-unavailable']);

      const next = start({ ...store, getAll: (from) => inner.getAll(from) }, journal);
      const healthy = await next.session;
      await healthy.repository.whenIdle();
      expect(next.notices, 'AC-10: reported by the healthy boot').toEqual([notice]);
      expect(healthy.initialState.games.plata?.level, 'AC-9').toBe(5);
      expect(await inner.getAll('games'), 'the saved record is unchanged').toEqual([record(5)]);
    });
  }

  test('AC-10: a failed write of the fallback session is reported and still leaves the unread data and journal alone', async () => {
    const { store, writes } = await savedStore('games');
    const { journal, save } = savedJournal();
    const failing: RecordStore = {
      ...createMemoryStore(),
      write: () => Promise.reject(new Error('write failed')),
    };
    const { session, notices } = start(store, journal, () => failing);
    const { repository } = await session;
    repository.enqueue(PLAY.slice(0, 1));
    repository.replayKept();
    await repository.whenIdle();
    expect(notices).toEqual(['storage-unavailable', 'write-failed']);
    expect(writes).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });

  test('AC-10: a restore that fails after the records were read is treated the same way', async () => {
    const { store, writes } = await savedStore();
    const { save } = savedJournal();
    const journal: WriteJournal = {
      read: () => {
        throw new Error('unexpected');
      },
      save,
    };
    const { session, notices } = start(store, journal);
    const { repository, initialState } = await session;
    repository.enqueue(PLAY);
    await repository.whenIdle();
    expect(initialState.games).toEqual(initialAppState().games);
    expect(repository.backend).toBe('memory');
    expect(writes).toEqual([]);
    expect(save).not.toHaveBeenCalled();
    expect(notices).toEqual(['storage-unavailable']);
  });

  test('AC-10: a journal replay that fails to save shows write-failed; the session stays on its store with the journaled data (T-910)', async () => {
    const { store, inner } = await savedStore();
    const { journal } = savedJournal();
    const journaled = journal.read();
    const failing: RecordStore = { ...store, write: () => Promise.reject(new Error('write failed')) };
    const fallbackStore = vi.fn(createMemoryStore);
    const { session, notices } = start(failing, journal, fallbackStore);
    const { repository, initialState } = await session;
    expect(repository.backend).toBe('indexeddb');
    expect(fallbackStore).not.toHaveBeenCalled();
    expect(initialState.history.map((entry) => entry.id).sort()).toEqual(['t-4', 't-5']);
    expect(journal.read(), 'the unsaved completion stays journaled').toEqual(journaled);
    expect(await inner.getAll('history'), 'the saved data is unchanged').toEqual([history('t-4', 4)]);
    expect(notices).toEqual(['write-failed']);
  });

  test('AC-9: a healthy restore keeps the store and the journal', async () => {
    const { store, inner } = await savedStore();
    const { journal, save } = savedJournal();
    const fallbackStore = vi.fn(createMemoryStore);
    const { session, notices } = start(store, journal, fallbackStore);
    const { repository, initialState } = await session;
    expect(initialState.games.plata?.level).toBe(5);
    expect(initialState.history).toHaveLength(2);
    expect(repository.backend).toBe('indexeddb');
    save.mockClear();
    repository.enqueue([{ type: 'putGame', record: record(6) }]);
    await repository.whenIdle();
    expect(await inner.getAll('games')).toEqual([record(6)]);
    expect(save.mock.calls).toEqual([[[{ store: 'games', value: record(6) }]], [[]]]);
    expect(fallbackStore).not.toHaveBeenCalled();
    expect(notices).toEqual([]);
  });

  test('AC-10: an invalid record is still set aside in the same store with read-failed', async () => {
    const raw = { ...record(5), level: 'corrupt' };
    const { store, writes } = await savedStore(null, raw);
    const { session, notices } = start(store, { read: () => [], save: () => undefined });
    const { repository } = await session;
    await repository.whenIdle();
    expect(repository.backend).toBe('indexeddb');
    expect(repository.quarantined).toBe(1);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject([{ store: 'quarantine', value: { store: 'games', key: 'plata', raw } }]);
    expect(notices).toEqual(['read-failed']);
  });
});
