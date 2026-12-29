// Sorts the write journal of the previous page at boot (T-905, T-913; AC-10, data-model.md "Write journal"): entries that pass the
// validators of stored records are replayed, everything else is set aside in `quarantine`. Nothing is written here; the repository
// keeps `held` in the journal until the copies in `aside` have committed.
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

/** Journal data without a committed copy: single raw entries, or the whole journal when it is unreadable. */
export type HeldJournal = readonly unknown[] | 'unreadable';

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
  const held: unknown[] = [];
  for (const entry of journal.read()) {
    const { store, value } = (entry ?? {}) as { store?: unknown; value?: unknown };
    let reason: InvalidReason | 'suspended' = 'invalid';
    if (isStoreName(store)) {
      const verdict = validate(store, value, modules);
      if (verdict.ok) {
        const put: StorePut = { store, value: verdict.value };
        if (!isSuspended(put)) {
          puts.push(put);
          continue;
        }
        reason = 'suspended';
      } else reason = verdict.reason;
    }
    warn(`storage: write journal entry set aside (${reason})`);
    held.push(entry);
    aside.push(
      isStoreName(store)
        ? { store, key: keyOf(store, value), raw: value, reason, at }
        : { store: 'journal', key: null, raw: entry, reason, at },
    );
  }
  return { puts, aside, held };
}
