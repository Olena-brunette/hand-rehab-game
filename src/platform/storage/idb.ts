// Own thin promise wrapper over IndexedDB (ADR 0005): open with upgrade steps, one multi-store transaction that resolves only on
// `complete`, and `getAll`. A failed put (clone or key error) aborts the whole transaction, so a batch lands all-or-nothing (AC-6).
// A database at a newer version rejects with `VersionError` and is not touched (AC-10). On `versionchange` the connection closes,
// so another tab can upgrade; later writes then fail and are reported as write-failed.
import type { RecordStore } from './repository';
import type { SchemaStoreName, UpgradeStep } from './schema';

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

/** Opens `name` at `version`, running `upgrades[oldVersion + 1 … version]` in the upgrade transaction. */
export function openDb(
  factory: IDBFactory,
  name: string,
  version: number,
  upgrades: readonly UpgradeStep[],
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(name, version);
    } catch (error) {
      reject(toError(error, 'indexedDB.open failed'));
      return;
    }
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (tx === null) return;
      for (let v = event.oldVersion + 1; v <= version; v += 1) upgrades[v]?.(db, tx);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };
    request.onerror = (event) => {
      event.preventDefault();
      reject(toError(request.error, 'indexedDB.open failed'));
    };
  });
}

/** Runs `fn` in one transaction over `stores`; resolves on `complete`, rejects on abort or error (nothing is written then). */
export function runTx(
  db: IDBDatabase,
  stores: readonly SchemaStoreName[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction([...stores], mode);
    } catch (error) {
      reject(toError(error, 'transaction failed'));
      return;
    }
    let failure: unknown = null;
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = (event) => {
      event.preventDefault();
      failure ??= tx.error;
    };
    tx.onabort = () => {
      reject(toError(failure ?? tx.error, 'transaction aborted'));
    };
    try {
      fn(tx);
    } catch (error) {
      failure = error;
      tx.abort();
    }
  });
}

/** All records of `store`, read in their own transaction. */
export function getAll(db: IDBDatabase, store: SchemaStoreName): Promise<unknown[]> {
  let result: unknown[] = [];
  return runTx(db, [store], 'readonly', (tx) => {
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => {
      result = request.result as unknown[];
    };
  }).then(() => result);
}

/** A `RecordStore` on an open database: each `write` is one readwrite transaction over the stores it touches. */
export function createIdbStore(db: IDBDatabase): RecordStore {
  return {
    kind: 'indexeddb',
    write(puts) {
      const stores = [...new Set(puts.map((put) => put.store))];
      if (stores.length === 0) return Promise.resolve();
      return runTx(db, stores, 'readwrite', (tx) => {
        for (const put of puts) tx.objectStore(put.store).put(put.value);
      });
    },
    getAll(store) {
      return getAll(db, store);
    },
  };
}
