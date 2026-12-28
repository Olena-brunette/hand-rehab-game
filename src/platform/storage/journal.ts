// Write journal (T-905, verification a3 D-3; T-906; AC-10, data-model.md "Write journal"). The repository keeps the puts of failed
// writes for a retry; an IndexedDB write started while the page is going away may never commit, so the kept puts and the puts about to
// be written are also set here, synchronously, in `localStorage`, before each write starts (write-ahead). At the next boot the
// repository validates them and writes them to IndexedDB before the first state read. A put leaves the journal once the page hears of
// its commit, so the journal may repeat a committed put but never holds an older value; saving an empty list removes it.
// Each database has its own key (`journalKey`), so the player and test-mode (`?input=sim`) journals never mix.
// No `localStorage`, or one that throws (private mode, quota): every method fails soft and logs, so storage works as without a
// journal. If an update cannot be stored, the older journal is removed, so a stale put is never replayed over a newer value.
import { warn } from '../log';

const FORMAT_VERSION = 1;

/** The `localStorage` key of the journal of the database `dbName`. */
export function journalKey(dbName: string): string {
  return `${dbName}:write-journal`;
}

export interface WriteJournal {
  /** The journaled puts, oldest first, as stored (unvalidated); empty when there are none or the journal is unreadable. */
  read(): unknown[];
  /** Replaces the journal with `puts`, synchronously; an empty list removes it. */
  save(puts: readonly unknown[]): void;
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

  return {
    read() {
      const target = open();
      if (target === undefined) return [];
      let text: string | null;
      try {
        text = target.getItem(key);
      } catch (error) {
        warn(`write journal: cannot read (${describe(error)})`);
        return [];
      }
      if (text === null) return [];
      try {
        const parsed: unknown = JSON.parse(text);
        const puts = (parsed as { v?: unknown; puts?: unknown } | null)?.puts;
        if ((parsed as { v?: unknown } | null)?.v === FORMAT_VERSION && Array.isArray(puts))
          return puts as unknown[];
      } catch {
        // falls through to the warning below
      }
      warn('write journal: unreadable, ignored');
      return [];
    },
    save(puts) {
      const target = open();
      if (target === undefined) return;
      if (puts.length === 0) {
        remove(target);
        return;
      }
      try {
        target.setItem(key, JSON.stringify({ v: FORMAT_VERSION, puts }));
      } catch (error) {
        warn(`write journal: cannot save ${String(puts.length)} record(s) (${describe(error)})`);
        remove(target);
      }
    },
  };
}
