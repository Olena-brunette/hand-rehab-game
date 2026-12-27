// In-memory `RecordStore`: used when IndexedDB is unavailable (data-model.md "Notices": storage-unavailable) and until T-071.
// Records are kept by their key path as structured clones, so callers never share objects with the store (AC-9). A batch is
// cloned in full before anything is stored, so a value that cannot be cloned rejects the whole batch (AC-6). Quarantine entries
// (safe recovery, AC-10) are appended and never read back, like the autoIncrement IndexedDB store.
import { KEY_PATHS, type RecordStore, type StoreName } from './repository';

export function createMemoryStore(): RecordStore {
  const stores: Record<StoreName, Map<unknown, unknown>> = {
    games: new Map(),
    history: new Map(),
    app: new Map(),
  };
  const quarantine: unknown[] = [];

  return {
    kind: 'memory',
    write(puts) {
      try {
        const staged = puts.map((put) => {
          const value: unknown = structuredClone(put.value);
          if (put.store === 'quarantine') return { map: null, key: null, value };
          const key = (value as Record<string, unknown> | null)?.[KEY_PATHS[put.store]];
          if (key === undefined)
            throw new TypeError(`missing key ${KEY_PATHS[put.store]} for store ${put.store}`);
          return { map: stores[put.store], key, value };
        });
        for (const { map, key, value } of staged) {
          if (map === null) quarantine.push(value);
          else map.set(key, value);
        }
        return Promise.resolve();
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
    getAll(store) {
      return Promise.resolve([...stores[store].values()].map((value) => structuredClone(value)));
    },
  };
}
