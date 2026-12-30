// Sorts the write journal of the previous page at boot (T-905, T-913; AC-10, data-model.md "Write journal"): entries that pass the
// validators of stored records are replayed, everything else is set aside in `quarantine`. Nothing is written here; the repository
// keeps `held` in the journal until the copies in `aside` have committed. Held entries carry a mark (T-915): once judged unusable, an
// entry is set aside at every later boot, even by an app version whose validators accept it, because newer saves may have landed since.
import {
  validateAppRecord,
  validateGameRecord,
  validateHistoryEntry,
  type InvalidReason,
  type RestoreModules,
  type Validated,
} from '../../domain/validation';
import { warn } from '../log';
import type { WriteJournal } from './journal';
import { keyOf, type QuarantineEntry, type StoreName, type StorePut } from './repository';

/** The mark of a journal entry judged unusable, around the entry as it was (data-model.md "Write journal"). */
interface UnusableEntry {
  readonly unusable: unknown;
}

const isMarked = (x: unknown): x is UnusableEntry =>
  typeof x === 'object' && x !== null && Object.keys(x).length === 1 && 'unusable' in x;

/** Journal data without a committed copy: single marked entries, or the whole journal when it is unreadable. */
export type HeldJournal = readonly UnusableEntry[] | 'unreadable';

export interface SortedJournal {
  /** Valid puts whose key is not suspended, in their original order. */
  readonly puts: readonly StorePut[];
  readonly aside: readonly QuarantineEntry[];
  readonly held: HeldJournal;
}

function validate(store: StoreName, value: unknown, modules: RestoreModules): Validated<unknown> {
  switch (store) {
    case 'games':
      return validateGameRecord(value, modules);
    case 'history':
      return validateHistoryEntry(value);
    case 'app':
      return validateAppRecord(value);
  }
}

const isStoreName = (x: unknown): x is StoreName => x === 'games' || x === 'history' || x === 'app';

export function sortJournal(
  journal: WriteJournal,
  modules: RestoreModules,
  isSuspended: (put: StorePut) => boolean,
  at: string,
): SortedJournal {
  const text = journal.unreadable?.() ?? null;
  if (text !== null) {
    warn('storage: unreadable write journal set aside');
    return {
      puts: [],
      aside: [{ store: 'journal', key: null, raw: text, reason: 'invalid', at }],
      held: 'unreadable',
    };
  }
  const puts: StorePut[] = [];
  const aside: QuarantineEntry[] = [];
  const held: UnusableEntry[] = [];
  for (const stored of journal.read()) {
    const marked = isMarked(stored);
    const entry = marked ? stored.unusable : stored;
    const { store, value } = (entry ?? {}) as { store?: unknown; value?: unknown };
    let reason: InvalidReason | 'suspended' = 'invalid';
    if (isStoreName(store)) {
      const verdict = validate(store, value, modules);
      if (verdict.ok) {
        const put: StorePut = { store, value: verdict.value };
        if (isSuspended(put)) reason = 'suspended';
        else if (!marked) {
          puts.push(put);
          continue;
        }
      } else reason = verdict.reason;
    }
    warn(`storage: write journal entry set aside (${reason})`);
    held.push({ unusable: entry });
    aside.push(
      isStoreName(store)
        ? { store, key: keyOf(store, value), raw: value, reason, at }
        : { store: 'journal', key: null, raw: entry, reason, at },
    );
  }
  return { puts, aside, held };
}
