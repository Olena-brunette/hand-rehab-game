// The repository applies PersistOps (plan "Architecture") one at a time through a serial queue to a `RecordStore`
// (IndexedDB, or the memory store when IndexedDB cannot be used: `openRecordStore`). A completion is one store write, so history and game land atomically (AC-6).
// A failed write is reported through `onError` and the queue moves on; `whenIdle` resolves once every pending write has
// committed or failed (contracts/rehab-test-api.md `whenIdle`). Saved records load back for HYDRATE (AC-9).
import type { NoticeKind } from '../../domain/app-state';
import type { PersistOp } from '../../domain/persist-ops';
import { warn } from '../log';
import { createIdbStore, openDb } from './idb';
import { createMemoryStore } from './memory-store';
import { DB_VERSION, upgrades } from './schema';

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

/** The backend for a session and the notice to show when it is not IndexedDB (data-model.md "Notices"). */
export interface OpenedStore {
  readonly store: RecordStore;
  readonly notice: Extract<NoticeKind, 'storage-unavailable' | 'unsupported-version'> | null;
  /** Closes the database connection, if any. */
  close(): void;
}

function isVersionError(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === 'VersionError';
}

/**
 * Opens the database `name` at schema v1. No IndexedDB or a failing open → memory store + `storage-unavailable`; a database at a
 * newer version (`VersionError`) → memory store + `unsupported-version`, the database itself is never written or deleted (AC-10).
 */
export async function openRecordStore(name: string, factory: IDBFactory | undefined): Promise<OpenedStore> {
  const memory = (notice: OpenedStore['notice']): OpenedStore => ({
    store: createMemoryStore(),
    notice,
    close: () => undefined,
  });
  if (factory === undefined) {
    warn('storage: IndexedDB unavailable, using memory');
    return memory('storage-unavailable');
  }
  try {
    const db = await openDb(factory, name, DB_VERSION, upgrades);
    return {
      store: createIdbStore(db),
      notice: null,
      close: () => {
        db.close();
      },
    };
  } catch (error) {
    if (isVersionError(error)) {
      warn('storage: database version is newer than this app, using memory');
      return memory('unsupported-version');
    }
    warn('storage: IndexedDB open failed, using memory');
    return memory('storage-unavailable');
  }
}
