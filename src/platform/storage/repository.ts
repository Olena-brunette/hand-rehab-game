// The repository applies PersistOps (plan "Architecture") one at a time through a serial queue to a `RecordStore`
// (IndexedDB, or the memory store when IndexedDB cannot be used: `openRecordStore`). A completion is one store write, so history and game land atomically (AC-6).
// A failed write is reported through `onError` and the queue moves on; `whenIdle` resolves once every pending write has
// committed or failed (contracts/rehab-test-api.md `whenIdle`). Saved records load back for HYDRATE (AC-9).
// Retry (data-model.md "Notices" write-failed: "next write retried; nothing deleted", AC-10, T-902): the puts of a failed write are
// kept and replayed, in their original order, in the same transaction as the next write, ahead of its own puts. A kept put whose
// key a newer put has replaced is dropped, so a replay never overwrites a newer value. If that combined write fails, the next op
// is still tried on its own, so a kept put can never block later saves. Puts to suspended keys are never kept or replayed. A value
// that can never be stored (`DataCloneError`, `DataError`) is reported and not kept. `pendingWrites` = queued ops + kept puts.
// `replayKept` (T-904) queues a replay of the kept puts with no new op, for when no later write may come (the page is hidden);
// it runs after the writes already queued and does nothing when nothing is kept. A failing replay keeps the puts, unreported.
// `restore` validates them and runs safe recovery (data-model.md "Safe recovery order", A-4, AC-10): a failing record is replaced
// in memory at once and its key is suspended (no write reaches the original); the raw original is copied to `quarantine`; only after
// that transaction has committed is the notice dispatched, and only after the notice is in state is the key released. A failed
// quarantine write or a record with `v > 1` keeps the key suspended for the whole session.
import type { AppRecord, NoticeKind } from '../../domain/app-state';
import { GAME_IDS, type GameId, type Seed } from '../../domain/ids';
import type { GameRecord } from '../../domain/lifecycle';
import type { HistoryEntry, PersistOp } from '../../domain/persist-ops';
import {
  recoverGameRecord,
  validateAppRecord,
  validateGameRecord,
  validateHistoryEntry,
  type InvalidReason,
  type RestoreModules,
  type Validated,
} from '../../domain/validation';
import { warn } from '../log';
import { createIdbStore, openDb } from './idb';
import { createMemoryStore } from './memory-store';
import { DB_VERSION, upgrades } from './schema';

export type StoreName = 'games' | 'history' | 'app';

/** Key path of each store (data-model.md "Stores (schema v1)"). */
export const KEY_PATHS: Readonly<Record<StoreName, string>> = { games: 'gameId', history: 'id', app: 'key' };

/** data-model.md `QuarantineEntry`: the original value, unchanged, kept aside for a future export. */
export interface QuarantineEntry {
  readonly store: StoreName;
  readonly key: unknown;
  readonly raw: unknown;
  readonly reason: InvalidReason;
  readonly at: string;
}

export type StorePut =
  | { readonly store: StoreName; readonly value: unknown }
  | { readonly store: 'quarantine'; readonly value: QuarantineEntry };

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

export interface RestoreOptions {
  /** Modules registered in the current mode; their guards decide whether a saved task is restorable. */
  readonly modules: RestoreModules;
  /** A fresh seed for a recovered game (platform `newSeed`). */
  readonly newSeed: () => Seed;
  /** Dispatches a notice; the returned promise settles once the notice is in state. */
  readonly notify: (kind: NoticeKind) => void | Promise<void>;
  /** ISO-8601 time for quarantine entries. */
  readonly now?: () => string;
}

/** Validated records for HYDRATE; `recovery` settles when the quarantine and its notices are done. */
export interface Restored {
  readonly games: Readonly<Partial<Record<GameId, GameRecord>>>;
  readonly history: readonly HistoryEntry[];
  /** `null` when there is no valid saved app record (use the defaults). */
  readonly app: AppRecord | null;
  readonly recovery: Promise<void>;
}

export interface Repository {
  readonly backend: RecordStore['kind'];
  /** Queued ops plus the records of failed writes that wait for a retry (`storageHealth.pendingWrites`). */
  readonly pendingWrites: number;
  /** Keys `<store>:<key>` that no write may touch (safe recovery). */
  readonly suspendedKeys: readonly string[];
  /** Quarantine entries committed in this session. */
  readonly quarantined: number;
  enqueue(ops: readonly PersistOp[]): void;
  /** Queues a write of the kept puts alone (no new op); nothing when none are kept. */
  replayKept(): void;
  whenIdle(): Promise<void>;
  load(): Promise<RawSnapshot>;
  restore(options: RestoreOptions): Promise<Restored>;
}

const keyOf = (store: StoreName, value: unknown): unknown =>
  (value as Record<string, unknown> | null)?.[KEY_PATHS[store]];

const suspendKey = (store: StoreName, key: unknown): string => `${store}:${String(key)}`;

/** `<store>:<key>` of a put (quarantine entries have no key of their own and are never kept for a retry). */
const putKey = (put: StorePut): string =>
  put.store === 'quarantine' ? 'quarantine:' : suspendKey(put.store, keyOf(put.store, put.value));

/** Errors a retry cannot fix: the value itself cannot be stored (structured clone or key failure). */
const neverStorable = (error: unknown): boolean => {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'DataCloneError' || name === 'DataError';
};

const validGameId = (x: unknown): x is GameId =>
  typeof x === 'string' && (GAME_IDS as readonly string[]).includes(x);

function putsFor(op: PersistOp): StorePut[] {
  switch (op.type) {
    case 'putGame':
      return [{ store: 'games', value: op.record }];
    case 'completeTask':
      return [
        { store: 'history', value: op.history },
        { store: 'games', value: op.record },
      ];
    case 'putApp':
      return [{ store: 'app', value: op.record }];
  }
}

const targetOf = (op: PersistOp): string => (op.type === 'putApp' ? 'app' : op.record.gameId);

export function createRepository(store: RecordStore, options: RepositoryOptions = {}): Repository {
  let tail: Promise<void> = Promise.resolve();
  let pending = 0;
  let quarantined = 0;
  const suspended = new Set<string>();

  const isSuspended = (put: StorePut): boolean =>
    put.store !== 'quarantine' && suspended.has(suspendKey(put.store, keyOf(put.store, put.value)));

  /** Puts that failed to save, oldest first, at most one per key; replayed with the next write. */
  let retry: StorePut[] = [];

  const allowedOf = (puts: readonly StorePut[]): StorePut[] => puts.filter((put) => !isSuspended(put));

  /** The kept puts whose key is not replaced by `newer`. */
  const notReplacedBy = (kept: readonly StorePut[], newer: readonly StorePut[]): StorePut[] => {
    const keys = new Set(newer.map(putKey));
    return kept.filter((put) => !keys.has(putKey(put)));
  };

  async function apply(op: PersistOp): Promise<void> {
    const puts = putsFor(op);
    const allowed = allowedOf(puts);
    if (allowed.length < puts.length) warn(`write skipped: ${targetOf(op)} is suspended`);
    const replay = allowedOf(notReplacedBy(retry, allowed));
    try {
      if (replay.length > 0) {
        try {
          await store.write([...replay, ...allowed]);
          retry = [];
          return;
        } catch {
          warn(`retry failed: ${String(replay.length)} record(s) kept for the next write`);
        }
      }
      if (allowed.length > 0) await store.write(allowed);
      retry = replay;
    } catch (error) {
      warn(`write failed: ${op.type} ${targetOf(op)}`);
      retry = neverStorable(error) ? replay : [...replay, ...allowed];
      options.onError?.(error, op);
    } finally {
      pending -= 1;
    }
  }

  /** Writes the kept puts that are still allowed; on failure they stay kept (already reported when they first failed). */
  async function replay(): Promise<void> {
    const kept = allowedOf(retry);
    if (kept.length === 0) return;
    try {
      await store.write(kept);
      retry = [];
    } catch {
      warn(`retry failed: ${String(kept.length)} record(s) kept for the next write`);
    }
  }

  /** Steps 2–4 of the safe recovery order; runs in the write queue so later writes see the key states it leaves. */
  async function recover(entries: readonly QuarantineEntry[], options: RestoreOptions): Promise<void> {
    const kinds = new Set<NoticeKind>(
      entries.map((entry) =>
        entry.reason === 'unsupported-version' ? 'unsupported-version' : 'read-failed',
      ),
    );
    let committed = false;
    try {
      await store.write(entries.map((value) => ({ store: 'quarantine', value })));
      committed = true;
      quarantined += entries.length;
    } catch {
      warn('storage: quarantine write failed, keys stay suspended');
    }
    for (const kind of kinds) await options.notify(kind);
    if (!committed) {
      await options.notify('write-failed');
      return;
    }
    for (const entry of entries)
      if (entry.reason !== 'unsupported-version') suspended.delete(suspendKey(entry.store, entry.key));
  }

  async function load(): Promise<RawSnapshot> {
    const [games, history, app] = await Promise.all([
      store.getAll('games'),
      store.getAll('history'),
      store.getAll('app'),
    ]);
    return { games, history, app };
  }

  async function restore(options: RestoreOptions): Promise<Restored> {
    const raw = await load();
    const at = (options.now ?? (() => new Date().toISOString()))();
    const entries: QuarantineEntry[] = [];
    const setAside = <T>(name: StoreName, value: unknown, verdict: Validated<T>): T | null => {
      if (verdict.ok) return verdict.value;
      const key = keyOf(name, value);
      suspended.add(suspendKey(name, key));
      entries.push({ store: name, key, raw: value, reason: verdict.reason, at });
      warn(`storage: ${name} record set aside (${verdict.reason})`);
      return null;
    };

    const games: Partial<Record<GameId, GameRecord>> = {};
    for (const value of raw.games) {
      const record = setAside('games', value, validateGameRecord(value, options.modules));
      const gameId = keyOf('games', value);
      if (record !== null) games[record.gameId] = record;
      else if (validGameId(gameId)) games[gameId] = recoverGameRecord(value, gameId, options.newSeed());
    }
    const history: HistoryEntry[] = [];
    for (const value of raw.history) {
      const entry = setAside('history', value, validateHistoryEntry(value));
      if (entry !== null) history.push(entry);
    }
    let app: AppRecord | null = null;
    for (const value of raw.app) app = setAside('app', value, validateAppRecord(value)) ?? app;

    let recovery: Promise<void> = Promise.resolve();
    if (entries.length > 0) {
      pending += 1;
      recovery = tail
        .then(() => recover(entries, options))
        .finally(() => {
          pending -= 1;
        });
      tail = recovery.catch(() => undefined);
    }
    return { games, history, app, recovery };
  }

  return {
    backend: store.kind,
    get pendingWrites() {
      return pending + retry.length;
    },
    get suspendedKeys() {
      return [...suspended];
    },
    get quarantined() {
      return quarantined;
    },
    restore,
    enqueue(ops) {
      for (const op of ops) {
        pending += 1;
        tail = tail.then(() => apply(op));
      }
    },
    replayKept() {
      tail = tail.then(replay);
    },
    whenIdle() {
      return tail;
    },
    load,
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
