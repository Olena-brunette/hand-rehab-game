// Write journal (T-905, verification a3 D-3; T-906; AC-10, data-model.md "Write journal"). The repository keeps the puts of failed
// writes for a retry; an IndexedDB write started while the page is going away may never commit, so the kept puts and the puts about to
// be written are also set here, synchronously, in `localStorage`, before each write starts (write-ahead). At the next boot the
// repository validates them and writes them to IndexedDB before the first state read. A put leaves the journal once the page hears of
// its commit, so the journal may repeat a committed put but never holds an older value; saving an empty list removes it.
// Each database has its own key (`journalKey`), so the player and test-mode (`?input=sim`) journals never mix.
// No `localStorage`, or one that throws (private mode, quota): every method fails soft and logs, so storage works as without a
// journal. If an update cannot be stored, the older journal is removed, so a stale put is never replayed over a newer value.
// Data that could not be used at boot and has no committed copy yet (`held`, T-913) is the exception: no failed update removes it.
// Its entries come marked as `{ unusable: entry }` (T-915, journal-recovery.ts); this module stores and returns them as they are.
import { warn } from '../log';

const FORMAT_VERSION = 1;

/** The `localStorage` key of the journal of the database `dbName`. */
export function journalKey(dbName: string): string {
  return `${dbName}:write-journal`;
}

export interface WriteJournal {
  /** The journaled puts, oldest first, as stored (unvalidated); empty when there are none or the journal is unreadable. */
  read(): unknown[];
  /**
   * Replaces the journal with `held` and `puts`, synchronously; nothing to store removes it. `held` are entries of this journal that
   * must not be lost: if the update cannot be stored they stay, alone if possible, else with the older journal as it was.
   */
  save(puts: readonly unknown[], held?: readonly unknown[]): void;
  /** The raw text of a journal that cannot be read as a whole (broken or of another format version); else `null`. */
  unreadable?(): string | null;
}

/** The browser's `localStorage`, or `undefined` when there is none or reading it throws. */
export function browserStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

const describe = (error: unknown): string => {
  const name = (error as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : String(error);
};

export function createWriteJournal(key: string, storage: () => Storage | undefined): WriteJournal {
  function open(): Storage | undefined {
    try {
      return storage();
    } catch {
      return undefined;
    }
  }

  function remove(target: Storage): void {
    try {
      target.removeItem(key);
    } catch (error) {
      warn(`write journal: cannot remove (${describe(error)})`);
    }
  }

  /** The stored text and its puts (`null` when the text is not a journal of this format); `null` when there is none. */
  function load(): { readonly text: string; readonly puts: unknown[] | null } | null {
    let text: string | null;
    try {
      text = open()?.getItem(key) ?? null;
    } catch (error) {
      warn(`write journal: cannot read (${describe(error)})`);
      return null;
    }
    if (text === null) return null;
    try {
      const parsed = JSON.parse(text) as { v?: unknown; puts?: unknown } | null;
      if (parsed?.v === FORMAT_VERSION && Array.isArray(parsed.puts))
        return { text, puts: parsed.puts as unknown[] };
    } catch {
      // not JSON: unreadable
    }
    return { text, puts: null };
  }

  return {
    read() {
      const stored = load();
      if (stored?.puts === null) warn('write journal: unreadable');
      return stored?.puts ?? [];
    },
    unreadable() {
      const stored = load();
      return stored?.puts === null ? stored.text : null;
    },
    save(puts, held = []) {
      const target = open();
      if (target === undefined) return;
      const store = (entries: readonly unknown[]): void => {
        target.setItem(key, JSON.stringify({ v: FORMAT_VERSION, puts: entries }));
      };
      if (puts.length === 0 && held.length === 0) {
        remove(target);
        return;
      }
      try {
        store([...held, ...puts]);
      } catch (error) {
        warn(`write journal: cannot save ${String(puts.length)} record(s) (${describe(error)})`);
        if (held.length === 0) {
          remove(target);
          return;
        }
        try {
          store(held);
        } catch {
          warn('write journal: left as it was, it holds data without a copy');
        }
      }
    },
  };
}
