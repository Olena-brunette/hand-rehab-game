// The repository applies PersistOps (plan "Architecture") one at a time through a serial queue to a `RecordStore`
// (the memory store now, IndexedDB in T-071). A completion is one store write, so history and game land atomically (AC-6).
// A failed write is reported through `onError` and the queue moves on; `whenIdle` resolves once every pending write has
// committed or failed (contracts/rehab-test-api.md `whenIdle`). Saved records load back for HYDRATE (AC-9).
import type { PersistOp } from '../../domain/persist-ops';
import { warn } from '../log';

export type StoreName = 'games' | 'history' | 'app';

/** Key path of each store (data-model.md "Stores (schema v1)"). */
export const KEY_PATHS: Readonly<Record<StoreName, string>> = { games: 'gameId', history: 'id', app: 'key' };

export interface StorePut {
  readonly store: StoreName;
  readonly value: unknown;
}

/** A store backend. `write` applies all puts in one transaction: all of them or none. */
export interface RecordStore {
  readonly kind: 'indexeddb' | 'memory';
  write(puts: readonly StorePut[]): Promise<void>;
  getAll(store: StoreName): Promise<unknown[]>;
}

/** Raw records as stored; validation happens before HYDRATE. */
export interface RawSnapshot {
  readonly games: unknown[];
  readonly history: unknown[];
  readonly app: unknown[];
}

export interface RepositoryOptions {
  readonly onError?: (error: unknown, op: PersistOp) => void;
}

export interface Repository {
  readonly backend: RecordStore['kind'];
  readonly pendingWrites: number;
  enqueue(ops: readonly PersistOp[]): void;
  whenIdle(): Promise<void>;
  load(): Promise<RawSnapshot>;
}

function putsFor(op: PersistOp): StorePut[] {
  switch (op.type) {
    case 'putGame':
      return [{ store: 'games', value: op.record }];
    case 'completeTask':
      return [
        { store: 'history', value: op.history },
        { store: 'games', value: op.record },
      ];
  }
}

export function createRepository(store: RecordStore, options: RepositoryOptions = {}): Repository {
  let tail: Promise<void> = Promise.resolve();
  let pending = 0;

  async function apply(op: PersistOp): Promise<void> {
    try {
      await store.write(putsFor(op));
    } catch (error) {
      warn(`write failed: ${op.type} ${op.record.gameId}`);
      options.onError?.(error, op);
    } finally {
      pending -= 1;
    }
  }

  return {
    backend: store.kind,
    get pendingWrites() {
      return pending;
    },
    enqueue(ops) {
      for (const op of ops) {
        pending += 1;
        tail = tail.then(() => apply(op));
      }
    },
    whenIdle() {
      return tail;
    },
    async load() {
      const [games, history, app] = await Promise.all([
        store.getAll('games'),
        store.getAll('history'),
        store.getAll('app'),
      ]);
      return { games, history, app };
    },
  };
}
