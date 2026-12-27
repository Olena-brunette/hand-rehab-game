// IndexedDB schema (data-model.md "Stores (schema v1)", "Migrations"; ADR 0005). `upgrades[v]` brings a database from version
// `v - 1` to `v`; version 0 is the empty database, so index 0 is a no-op. Record-level `migrateRecord` is an identity for `v: 1`;
// any other version is unsupported until a migration exists (AC-10).

export const DB_VERSION = 1;

/** Every store of schema v1, including the write-only `quarantine`. */
export type SchemaStoreName = 'games' | 'history' | 'app' | 'quarantine';

export type UpgradeStep = (db: IDBDatabase, tx: IDBTransaction) => void;

function createV1(db: IDBDatabase): void {
  db.createObjectStore('games', { keyPath: 'gameId' });
  db.createObjectStore('history', { keyPath: 'id' }).createIndex('byGame', 'gameId');
  db.createObjectStore('app', { keyPath: 'key' });
  db.createObjectStore('quarantine', { autoIncrement: true });
}

export const upgrades: readonly UpgradeStep[] = [
  () => undefined,
  (db) => {
    createV1(db);
  },
];

export type MigrateResult =
  | { readonly ok: true; readonly record: unknown }
  | { readonly ok: false; readonly reason: 'unsupported-version' };

/** Brings a raw record of `store` to the current record version; v1 is the only version so far. */
export function migrateRecord(_store: 'games' | 'history' | 'app', raw: unknown): MigrateResult {
  const v = (raw as { v?: unknown } | null)?.v;
  return v === 1 ? { ok: true, record: raw } : { ok: false, reason: 'unsupported-version' };
}
