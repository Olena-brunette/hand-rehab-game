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
// it runs after the writes already queued and does nothing when nothing is kept. If it fails the puts stay kept, with no new report (see `replay`).
// Write journal (T-905, D-3; write-ahead since T-906): with a `journal`, synchronously before each store write of an op or a replay the
// journal is set to the puts of that write plus the kept puts not in it; after the commit, or a failure, it goes back to the kept puts.
// So it never holds an older value of a key than a write that may have committed, even if the page dies before it hears of the
// commit, and it survives a real reload. At boot `restore` validates the journal puts with the same validators as stored records,
// sets invalid ones and those of suspended keys aside (below), writes the rest in their original order in one transaction and clears the
// journal only after that write has committed; the restored state includes them. If that write fails they stay kept (and journaled)
// for the next write, and `restore` sends `write-failed` (T-910): the page that wrote the journal may never have seen a failure.
// Unusable journal data (T-913, journal-recovery.ts): unusable entries, or the text of an unreadable journal, are copied to `quarantine`
// in the recovery transaction and stay in the journal (`held`) through every update until it has committed; then `read-failed` is sent.
// If the copy fails they stay for the next boot and `write-failed` is sent. They never suspend or release a key. Unusable entries are
// marked in the journal as soon as they are judged, before any later save, so no later boot replays them (T-915).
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
import { log, warn } from '../log';
import { createIdbStore, openDb } from './idb';
import type { WriteJournal } from './journal';
import { sortJournal, type HeldJournal } from './journal-recovery';
import { createMemoryStore } from './memory-store';
import { DB_VERSION, upgrades } from './schema';

export type StoreName = 'games' | 'history' | 'app';

/** Key path of each store (data-model.md "Stores (schema v1)"). */
export const KEY_PATHS: Readonly<Record<StoreName, string>> = { games: 'gameId', history: 'id', app: 'key' };

/** data-model.md `QuarantineEntry`: the original value, unchanged, kept aside for a future export. */
export interface QuarantineEntry {
  /** `journal`: write-journal data that belongs to no store (`key` is `null`), e.g. the text of an unreadable journal (T-913). */
  readonly store: StoreName | 'journal';
  readonly key: unknown;
  readonly raw: unknown;
  /** `suspended`: a valid journal entry whose stored record was itself unusable (T-913). */
  readonly reason: InvalidReason | 'suspended';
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
  /** Holds the puts being written and the kept puts so they survive a reload (T-905, T-906); omit it for a store that does not outlive the page. */
  readonly journal?: WriteJournal;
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

export const keyOf = (store: StoreName, value: unknown): unknown =>
  (value as Record<string, unknown> | null)?.[KEY_PATHS[store]];

const suspendKey = (store: QuarantineEntry['store'], key: unknown): string => `${store}:${String(key)}`;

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

/**
 * Oldest first (T-920). `completedAt` is always `toISOString()` output, so text order is time order. Equal times go by `id`: the only
 * tie order that stays the same once a journaled entry has moved into the store, which reads by `id`.
 */
const byCompletion = (a: HistoryEntry, b: HistoryEntry): number => {
  if (a.completedAt !== b.completedAt) return a.completedAt < b.completedAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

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

  /** What the journal was last set to: the kept puts, plus the puts of the write in flight (T-906). */
  let journaled: readonly StorePut[] = [];

  /** Unusable journal data that has no committed copy yet; it stays in the journal (T-913). */
  let held: HeldJournal = [];

  function saveJournal(): void {
    // An unreadable journal cannot take entries, so nothing is journaled until its text has been copied.
    if (held === 'unreadable') return;
    if (held.length === 0) options.journal?.save(journaled);
    else options.journal?.save(journaled, held);
  }

  /** Sets the journal in the same task; no journal write when nothing changes. */
  function mirror(puts: readonly StorePut[]): void {
    const unchanged = puts.length === journaled.length && puts.every((put, i) => put === journaled[i]);
    journaled = puts;
    if (!unchanged) saveJournal();
  }

  /** Sets the kept puts once a write has settled; the journal then holds exactly them (T-905). */
  function keep(next: StorePut[]): void {
    retry = next;
    mirror(next);
  }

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
    // Write-ahead (T-906): covers the combined write and, if that fails, the write of `allowed` alone.
    mirror([...replay, ...allowed]);
    try {
      if (replay.length > 0) {
        try {
          await store.write([...replay, ...allowed]);
          keep([]);
          return;
        } catch {
          warn(`retry failed: ${String(replay.length)} record(s) kept for the next write`);
        }
      }
      if (allowed.length > 0) await store.write(allowed);
      keep(replay);
    } catch (error) {
      warn(`write failed: ${op.type} ${targetOf(op)}`);
      keep(neverStorable(error) ? replay : [...replay, ...allowed]);
      options.onError?.(error, op);
    } finally {
      pending -= 1;
    }
  }

  /** Writes the kept puts that are still allowed; on failure they stay kept, silently: this session has already reported them (`onError` or `replayJournal`). */
  async function replay(): Promise<void> {
    const kept = allowedOf(retry);
    if (kept.length === 0) return;
    // Already write-ahead: between writes the journal holds exactly the kept puts.
    try {
      await store.write(kept);
      keep([]);
    } catch {
      warn(`retry failed: ${String(kept.length)} record(s) kept for the next write`);
    }
  }

  /**
   * Boot replay of the journal (T-905): the valid puts not on a suspended key, in their original order (the last put of a key wins),
   * written in one transaction through the queue. The journal is cleared after the commit; on failure the puts stay kept and journaled
   * and `write-failed` is sent (T-910).
   * Returns the puts to merge into the restored state and the unusable data to set aside (T-913).
   */
  async function replayJournal(
    { modules, notify }: RestoreOptions,
    at: string,
  ): Promise<{ puts: readonly StorePut[]; aside: readonly QuarantineEntry[] }> {
    if (options.journal === undefined) return { puts: [], aside: [] };
    const sorted = sortJournal(options.journal, modules, isSuspended, at);
    const { aside } = sorted;
    held = sorted.held;
    let puts: StorePut[] = [];
    for (const put of sorted.puts) puts = [...notReplacedBy(puts, [put]), put];
    if (puts.length === 0) {
      // Marks the unusable entries now (T-915); with puts to replay, `mirror` below does it.
      if (held.length > 0) saveJournal();
      return { puts, aside };
    }
    pending += 1;
    const step = tail.then(async () => {
      mirror(puts);
      try {
        await store.write(puts);
        keep([]);
        log(`storage: ${String(puts.length)} journaled record(s) saved`);
      } catch {
        warn(`retry failed: ${String(puts.length)} journaled record(s) kept for the next write`);
        keep(puts);
        // Not awaited: at boot it settles only once the provider has mounted, which is after `restore`.
        void notify('write-failed');
      } finally {
        pending -= 1;
      }
    });
    tail = step;
    await step;
    return { puts, aside };
  }

  /**
   * Steps 2–4 of the safe recovery order for stored `entries` and for the journal data `aside` (T-913); runs in the write queue so
   * later writes see the key states it leaves.
   */
  async function recover(
    entries: readonly QuarantineEntry[],
    aside: readonly QuarantineEntry[],
    { notify }: RestoreOptions,
  ): Promise<void> {
    const kinds = new Set<NoticeKind>(
      entries.map((entry) =>
        entry.reason === 'unsupported-version' ? 'unsupported-version' : 'read-failed',
      ),
    );
    let committed = false;
    try {
      await store.write([...entries, ...aside].map((value) => ({ store: 'quarantine', value })));
      committed = true;
      quarantined += entries.length + aside.length;
    } catch {
      warn('storage: quarantine write failed, keys stay suspended and journal data stays journaled');
    }
    if (committed && aside.length > 0) {
      held = [];
      saveJournal();
      kinds.add('read-failed');
    }
    for (const kind of kinds) await notify(kind);
    if (!committed) {
      await notify('write-failed');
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

    // T-905: the journal puts of the previous page, validated, written before the state is used, then merged into it.
    const { puts, aside } = await replayJournal(options, at);
    for (const put of puts) {
      if (put.store === 'games') {
        const record = put.value as GameRecord;
        games[record.gameId] = record;
      } else if (put.store === 'history') {
        const entry = put.value as HistoryEntry;
        const at = history.findIndex((h) => h.id === entry.id);
        if (at >= 0) history[at] = entry;
        else history.push(entry);
      } else if (put.store === 'app') app = put.value as AppRecord;
    }
    history.sort(byCompletion);

    let recovery: Promise<void> = Promise.resolve();
    if (entries.length > 0 || aside.length > 0) {
      pending += 1;
      recovery = tail
        .then(() => recover(entries, aside, options))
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
