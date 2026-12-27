// AC-6: a completion is one atomic store write (history put + game save); repeated completions of one task id store one entry.
// AC-9: PersistOps are applied in order through a serial queue; `whenIdle` resolves only after pending writes; saved records load back.
import { describe, expect, test } from 'vitest';

import type { HistoryEntry, PersistOp, StoredGameRecord } from '../../domain/persist-ops';
import { createMemoryStore } from './memory-store';
import { createRepository, type RecordStore, type StorePut } from './repository';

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
