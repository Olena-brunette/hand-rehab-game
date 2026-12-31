// T-905 (verification a3, D-3; AC-10, data-model.md "Write journal"): the write journal keeps the puts of failed writes in
// `localStorage` synchronously, so they survive a real reload. The player and test-mode databases use separate keys. A missing or
// throwing `localStorage` (private mode, quota) never throws out of the journal: it falls back to no journal.
import { describe, expect, test, vi } from 'vitest';

import { createWriteJournal, journalKey } from './journal';

/** A minimal `Storage` in memory; `fail` makes every method throw like a blocked or full storage. */
function fakeStorage(fail: { get?: boolean; set?: boolean; remove?: boolean } = {}) {
  const items = new Map<string, string>();
  const storage = {
    get length() {
      return items.size;
    },
    key: (i: number) => [...items.keys()][i] ?? null,
    clear: () => {
      items.clear();
    },
    getItem(key: string) {
      if (fail.get === true) throw new DOMException('denied', 'SecurityError');
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (fail.set === true) throw new DOMException('full', 'QuotaExceededError');
      items.set(key, value);
    },
    removeItem(key: string) {
      if (fail.remove === true) throw new DOMException('denied', 'SecurityError');
      items.delete(key);
    },
  } satisfies Storage;
  return { storage, items };
}

const PUT_A = { store: 'history', value: { v: 1, id: 't-1' } };
const PUT_B = { store: 'games', value: { v: 1, gameId: 'plata', level: 2 } };

describe('write journal', () => {
  test('AC-10: the player and test-mode databases use separate journal keys', () => {
    expect(journalKey('kosmichna-maisternia')).not.toBe(journalKey('kosmichna-maisternia-sim'));
    expect(journalKey('kosmichna-maisternia')).toContain('kosmichna-maisternia');
  });

  test('AC-10: save stores the puts synchronously, in order; read returns them', () => {
    const { storage, items } = fakeStorage();
    const journal = createWriteJournal('k', () => storage);
    journal.save([PUT_A, PUT_B]);
    expect(items.get('k'), 'written in the same task, no await').toBeDefined();
    expect(createWriteJournal('k', () => storage).read()).toEqual([PUT_A, PUT_B]);
  });

  test('AC-10: saving no puts removes the journal; another key is untouched', () => {
    const { storage, items } = fakeStorage();
    const journal = createWriteJournal('k', () => storage);
    createWriteJournal('other', () => storage).save([PUT_B]);
    journal.save([PUT_A]);
    journal.save([]);
    expect(items.has('k')).toBe(false);
    expect(journal.read()).toEqual([]);
    expect(createWriteJournal('other', () => storage).read()).toEqual([PUT_B]);
  });

  test('AC-10: an unreadable journal reads as empty and is logged, never thrown', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { storage, items } = fakeStorage();
    const journal = createWriteJournal('k', () => storage);
    for (const raw of ['{not json', '42', '{"v":2,"puts":[]}', '{"v":1,"puts":"x"}']) {
      items.set('k', raw);
      expect(journal.read(), raw).toEqual([]);
    }
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test('AC-10: no localStorage, or a throwing one, falls back to no journal without throwing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const missing = createWriteJournal('k', () => undefined);
    expect(() => {
      missing.save([PUT_A]);
    }).not.toThrow();
    expect(missing.read()).toEqual([]);

    const throwingGetter = createWriteJournal('k', () => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(() => {
      throwingGetter.save([PUT_A]);
    }).not.toThrow();
    expect(throwingGetter.read()).toEqual([]);

    const blocked = fakeStorage({ get: true, set: true, remove: true });
    const all = createWriteJournal('k', () => blocked.storage);
    expect(() => {
      all.save([PUT_A]);
      all.save([]);
    }).not.toThrow();
    expect(all.read()).toEqual([]);
    warn.mockRestore();
  });

  test('AC-10: when an update cannot be stored (quota), the older journal is removed, so it never replays a stale value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fail: { set?: boolean } = {};
    const { storage, items } = fakeStorage(fail);
    const journal = createWriteJournal('k', () => storage);
    journal.save([PUT_A]);
    fail.set = true;
    journal.save([PUT_A, PUT_B]);
    expect(items.has('k')).toBe(false);
    warn.mockRestore();
  });
});
