// T-913 (advisory code review of a59fa62, finding 1; AC-10, AC-9): write-journal data that cannot be used at boot is kept on the
// device and reported, never dropped silently. Cases: an entry that fails validation, has a newer version or belongs to a suspended
// key; a journal that is not readable as a whole. The tests run the real journal over a fake `localStorage` and a real (fake-indexeddb)
// database, over several boots of one device.
import { describe, expect, test, vi } from 'vitest';

import type { NoticeKind } from '../../domain/app-state';
import type { HistoryEntry, PersistOp, StoredGameRecord } from '../../domain/persist-ops';
import { makeDoubleModule } from '../../domain/testing/doubles';
import { createWriteJournal, journalKey } from './journal';
import {
  createRepository,
  openRecordStore,
  type QuarantineEntry,
  type RecordStore,
  type StoreName,
  type StorePut,
} from './repository';

const AT = '2026-12-29T10:00:00.000Z';

const game = (level: number, gameId: 'plata' | 'pult' = 'plata'): StoredGameRecord => ({
  v: 1,
  gameId,
  level,
  seed: 11,
  generatorVersion: 1,
  activeTask: null,
  settings: {},
  updatedAt: AT,
});
const history = (id: string): HistoryEntry => ({
  v: 1,
  id,
  gameId: 'plata',
  moduleId: 'check',
  level: 4,
  seed: 11,
  generatorVersion: 1,
  completedAt: AT,
  outcome: 'completed',
});
const putGame = (level: number): PersistOp => ({ type: 'putGame', record: game(level) });

interface RawEntry {
  readonly store: StoreName;
  readonly value: unknown;
}

/** Level 6, but its task no longer passes the module's guards, e.g. after an app update. */
const INVALID_GAME: RawEntry = {
  store: 'games',
  value: {
    ...game(6),
    activeTask: {
      taskId: 'task-6',
      moduleId: 'plata',
      level: 6,
      seed: 3,
      generatorVersion: 1,
      challenge: { from: 'an older app' },
      taskState: { done: 2 },
      lifecycle: 'active',
      progress: { done: 2, total: 5 },
    },
  },
};
const INVALID_HISTORY: RawEntry = { store: 'history', value: { ...history('t-bad'), outcome: 'lost' } };
const NEWER_GAME: RawEntry = { store: 'games', value: { ...game(6), v: 2, shape: 'from a newer app' } };
const NEWER_APP: RawEntry = {
  store: 'app',
  value: { v: 2, key: 'app', reducedMotionOverride: true, lastActiveGameId: null },
};
const journalText = (entries: readonly unknown[], v = 1): string => JSON.stringify({ v, puts: entries });

let deviceCounter = 0;

/** One device: its database and its `localStorage` outlive every `boot`. */
async function device(options: { stored: readonly StorePut[]; journal: string; watch: readonly unknown[] }) {
  const name = `unusable-journal-${String(++deviceCounter)}`;
  const key = journalKey(name);
  const opened = await openRecordStore(name, indexedDB);
  await opened.store.write(options.stored);
  const items = new Map<string, string>([[key, options.journal]]);
  const committed: QuarantineEntry[] = [];
  /**
   * `copy`: no copy can be made in any place. `full`: `localStorage` accepts nothing at all, not even a new journal. `database`: no
   * copy and no write to the database. `maxJournal`: the longest text `localStorage` accepts. `dies`: the page is gone right after its
   * next commit, before it hears of it.
   */
  const control: { fails: 'copy' | 'full' | 'database' | null; maxJournal: number; dies: boolean } = {
    fails: null,
    maxJournal: Infinity,
    dies: false,
  };
  /** Moments when a watched value was nowhere on the device. */
  const lost: string[] = [];

  /**
   * Copies of `raw` outside the journal. T-913 leaves open where the raw text of an unreadable journal goes, so this accepts a
   * quarantine entry whose `raw` is the text, or another `localStorage` item that is the text or holds it as a JSON string.
   * If the implementation keeps it elsewhere, extend this helper (and `rawTextCopies` in e2e/storage-failure.spec.ts), not the tests.
   */
  function copiesOf(raw: unknown): number {
    let copies = committed.filter((entry) => JSON.stringify(entry.raw) === JSON.stringify(raw)).length;
    for (const [itemKey, text] of items) {
      if (itemKey === key || typeof raw !== 'string') continue;
      copies += text === raw ? 1 : text.split(JSON.stringify(raw)).length - 1;
    }
    return copies;
  }
  /** Whether the journal itself still holds `raw`: its whole text, or the value of one of its entries. */
  function inJournal(raw: unknown): boolean {
    const text = items.get(key);
    if (text === undefined) return false;
    return typeof raw === 'string' ? text === raw : text.includes(JSON.stringify(raw));
  }
  function check(when: string): void {
    for (const raw of options.watch) if (!inJournal(raw) && copiesOf(raw) === 0) lost.push(when);
  }

  const storage: Storage = {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    clear: () => {
      items.clear();
      check('clear');
    },
    getItem: (itemKey) => items.get(itemKey) ?? null,
    setItem: (itemKey, value) => {
      const refused = control.fails === 'full' || (control.fails !== null && itemKey !== key);
      if (refused || value.length > control.maxJournal) throw new DOMException('full', 'QuotaExceededError');
      items.set(itemKey, value);
      check(`setItem ${itemKey}`);
    },
    removeItem: (itemKey) => {
      items.delete(itemKey);
      check(`removeItem ${itemKey}`);
    },
  };

  const store: RecordStore = {
    kind: 'indexeddb',
    getAll: (s) => opened.store.getAll(s),
    async write(puts) {
      const copies = puts.flatMap((put) => (put.store === 'quarantine' ? [put.value] : []));
      if (control.fails === 'database' || (control.fails !== null && copies.length > 0))
        throw new DOMException('full', 'QuotaExceededError');
      await opened.store.write(puts);
      committed.push(...structuredClone(copies));
      if (control.dies) await new Promise<never>(() => undefined);
    },
  };

  /** Reads `from` over a separate connection, bypassing the app. */
  function raw(from: StoreName | 'quarantine'): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        const db = request.result;
        const read = db.transaction(from, 'readonly').objectStore(from).getAll();
        read.onsuccess = () => {
          db.close();
          resolve(read.result as unknown[]);
        };
        read.onerror = () => {
          reject(read.error ?? new Error('read failed'));
        };
      };
      request.onerror = () => {
        reject(request.error ?? new Error('open failed'));
      };
    });
  }

  /** A page load: a new repository on the same device. `atOnce` ops are queued before recovery has settled. */
  async function boot(atOnce: readonly PersistOp[] = [], plata = makeDoubleModule()) {
    const notices: NoticeKind[] = [];
    /** Notices about unusable data that came before all of it had a committed copy. */
    const early: NoticeKind[] = [];
    const onError = vi.fn();
    const repo = createRepository(store, { onError, journal: createWriteJournal(key, () => storage) });
    const restored = await repo.restore({
      modules: { plata },
      newSeed: () => 7,
      now: () => AT,
      notify: (kind) => {
        notices.push(kind);
        if (kind !== 'write-failed' && !options.watch.every((value) => copiesOf(value) > 0)) early.push(kind);
      },
    });
    repo.enqueue(atOnce);
    await restored.recovery;
    await repo.whenIdle();
    return { repo, restored, notices, early, onError };
  }

  const journalLength = (): number => items.get(key)?.length ?? 0;
  return { boot, raw, control, lost, copiesOf, inJournal, journalLength };
}

const quarantined = async (on: { raw(from: 'quarantine'): Promise<unknown[]> }) =>
  ((await on.raw('quarantine')) as QuarantineEntry[]).map(({ store, key, raw }) => ({ store, key, raw }));

const STORED: readonly StorePut[] = [
  { store: 'games', value: game(5) },
  { store: 'history', value: history('t-4') },
];

describe('write-journal data that cannot be used at boot (T-913)', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);

  const entryCases = [
    { name: 'an entry that fails validation', entry: INVALID_GAME, key: 'plata', notice: 'read-failed' },
    {
      name: 'a game entry of a newer version',
      entry: NEWER_GAME,
      key: 'plata',
      notice: 'read-failed',
    },
    { name: 'an app entry of a newer version', entry: NEWER_APP, key: 'app', notice: 'read-failed' },
  ] as const;

  for (const { name, entry, key, notice } of entryCases) {
    test(`AC-10, AC-9: ${name} is set aside unchanged and reported once; saved data is restored as it was`, async () => {
      const on = await device({ stored: STORED, journal: journalText([entry]), watch: [entry.value] });
      const first = await on.boot();

      expect(await quarantined(on), 'AC-10: the raw value is kept in quarantine').toEqual([
        { store: entry.store, key, raw: entry.value },
      ]);
      expect(on.lost, 'AC-10: it leaves the journal only after the copy has committed').toEqual([]);
      expect(on.inJournal(entry.value), 'it has left the journal').toBe(false);
      expect(first.notices).toEqual([notice]);
      expect(first.early, 'the notice comes after the copy').toEqual([]);
      expect(first.restored.games, 'AC-9: state comes from the saved record').toEqual({ plata: game(5) });
      expect(first.restored.history).toEqual([history('t-4')]);
      expect(first.restored.app).toBeNull();
      expect(await on.raw('games'), 'the saved records are unchanged').toEqual([game(5)]);
      expect(await on.raw('history')).toEqual([history('t-4')]);
      expect(await on.raw('app')).toEqual([]);

      const second = await on.boot();
      expect(second.notices, 'a later boot does not report it again').toEqual([]);
      expect(await quarantined(on), 'a later boot does not copy it again').toHaveLength(1);
      expect(second.restored.games).toEqual({ plata: game(5) });
    });
  }

  test('AC-10: a valid entry on a suspended key is set aside with the unreadable record; one read-failed; later saves are not replaced by it', async () => {
    const corrupt = { ...game(5), level: 'corrupt' };
    const journaled: RawEntry = { store: 'games', value: game(6) };
    const on = await device({
      stored: [{ store: 'games', value: corrupt }],
      journal: journalText([journaled]),
      watch: [journaled.value],
    });
    const first = await on.boot();

    const rows = await quarantined(on);
    expect(rows, 'AC-10: the journaled value is kept').toContainEqual({
      store: 'games',
      key: 'plata',
      raw: journaled.value,
    });
    expect(rows, 'the unreadable record is kept as before').toContainEqual({
      store: 'games',
      key: 'plata',
      raw: corrupt,
    });
    expect(rows).toHaveLength(2);
    expect(on.lost, 'AC-10: it leaves the journal only after the copy has committed').toEqual([]);
    expect(first.notices, 'one notice for both').toEqual(['read-failed']);
    expect(first.restored.games.plata?.level, 'never applied to the state').not.toBe(6);
    expect(await on.raw('games'), 'the saved record is unchanged').toEqual([corrupt]);

    first.repo.enqueue([putGame(2)]);
    await first.repo.whenIdle();
    const second = await on.boot();
    expect(second.restored.games.plata, 'AC-9: the newer save stays').toEqual(game(2));
    expect(second.notices).toEqual([]);
    expect(await quarantined(on)).toHaveLength(2);
  });

  test('AC-10, AC-9: valid entries next to unusable ones are replayed; each kind of notice is shown once', async () => {
    const unusable = [INVALID_GAME, NEWER_APP, INVALID_HISTORY];
    const on = await device({
      stored: STORED,
      journal: journalText([
        { store: 'history', value: history('t-5') },
        INVALID_GAME,
        NEWER_APP,
        INVALID_HISTORY,
        { store: 'games', value: game(3, 'pult') },
      ]),
      watch: unusable.map((entry) => entry.value),
    });
    const first = await on.boot();

    expect(first.restored.games).toEqual({ plata: game(5), pult: game(3, 'pult') });
    expect(first.restored.history.map((h) => h.id).sort()).toEqual(['t-4', 't-5']);
    expect(await on.raw('games')).toEqual([game(5), game(3, 'pult')]);
    expect(await on.raw('history')).toEqual([history('t-4'), history('t-5')]);
    const rows = await quarantined(on);
    expect(rows, 'AC-10: every unusable entry is kept').toHaveLength(3);
    expect(rows).toEqual(
      expect.arrayContaining([
        { store: 'games', key: 'plata', raw: INVALID_GAME.value },
        { store: 'app', key: 'app', raw: NEWER_APP.value },
        { store: 'history', key: 't-bad', raw: INVALID_HISTORY.value },
      ]),
    );
    expect(on.lost).toEqual([]);
    expect(first.notices).toEqual(['read-failed']);

    const second = await on.boot();
    expect(second.notices).toEqual([]);
    expect(await quarantined(on)).toHaveLength(3);
  });

  test('AC-10: after an invalid entry was set aside its game is saved as usual', async () => {
    const on = await device({
      stored: STORED,
      journal: journalText([INVALID_GAME]),
      watch: [INVALID_GAME.value],
    });
    // Queued at once, as a player who starts before recovery has settled, and again later.
    const { repo } = await on.boot([{ type: 'completeTask', record: game(6), history: history('t-5') }]);
    repo.enqueue([putGame(7)]);
    await repo.whenIdle();
    expect(on.lost, 'AC-10: the raw value is on the device at every moment').toEqual([]);
    expect(await on.raw('games')).toEqual([game(7)]);
    expect(await on.raw('history')).toEqual([history('t-4'), history('t-5')]);
    expect(on.copiesOf(INVALID_GAME.value)).toBe(1);
  });

  test('AC-10: restore does not wait for the notice: the app mounts, then shows it', async () => {
    const name = `unusable-journal-${String(++deviceCounter)}`;
    const opened = await openRecordStore(name, indexedDB);
    const notices: NoticeKind[] = [];
    let entries: unknown[] = [INVALID_GAME];
    const repo = createRepository(opened.store, {
      journal: createWriteJournal('k', () => {
        // Only `getItem`, `setItem` and `removeItem` are needed here.
        return {
          getItem: () => (entries.length === 0 ? null : journalText(entries)),
          setItem: (_key: string, text: string) => {
            entries = (JSON.parse(text) as { puts: unknown[] }).puts;
          },
          removeItem: () => {
            entries = [];
          },
        } as unknown as Storage;
      }),
    });
    const restoring = repo.restore({
      modules: { plata: makeDoubleModule() },
      newSeed: () => 7,
      // Like the app's notice port at boot: it settles only once the provider has mounted, which is after `restore`.
      notify: (kind) => {
        notices.push(kind);
        return new Promise<void>(() => undefined);
      },
    });
    const outcome = await Promise.race([
      restoring.then(() => 'restored'),
      new Promise<string>((resolve) => setTimeout(resolve, 500, 'blocked')),
    ]);
    expect(outcome, 'AC-10: restore must not wait for the provider').toBe('restored');
    await vi.waitFor(() => {
      expect(notices).toEqual(['read-failed']);
    });
    opened.close();
  });

  const texts = [
    {
      name: 'truncated JSON',
      text: journalText([{ store: 'games', value: game(6) }]).slice(0, -20),
      notice: 'read-failed',
    },
    { name: 'puts is not a list', text: '{"v":1,"puts":"x"}', notice: 'read-failed' },
    {
      name: 'journal format v: 2',
      text: journalText([{ store: 'games', value: game(6) }], 2),
      notice: 'read-failed',
    },
  ] as const;

  for (const { name, text, notice } of texts) {
    test(`AC-10, AC-9: an unreadable journal (${name}): its raw text is kept through the next saves and reported once`, async () => {
      const on = await device({ stored: STORED, journal: text, watch: [text] });
      const first = await on.boot([putGame(6)]);

      expect(on.lost, 'AC-10: the raw text is on the device at every moment').toEqual([]);
      expect(on.copiesOf(text), 'AC-10: one copy of the raw text').toBe(1);
      expect(first.notices).toEqual([notice]);
      expect(first.early, 'the notice comes after the copy').toEqual([]);
      expect(first.restored.games, 'AC-9: state comes from the saved record').toEqual({ plata: game(5) });
      expect(await on.raw('games'), 'the ordinary save lands').toEqual([game(6)]);
      expect(await on.raw('history')).toEqual([history('t-4')]);

      const second = await on.boot([putGame(7)]);
      expect(second.notices, 'a later boot does not report it again').toEqual([]);
      expect(on.copiesOf(text), 'a later boot does not copy it again').toBe(1);
      expect(second.restored.games).toEqual({ plata: game(6) });
      expect(await on.raw('games')).toEqual([game(7)]);
    });
  }

  /** What every failed copy must satisfy, then the next healthy boot, then a silent one. */
  async function expectKeptUntilHealthy(
    on: Awaited<ReturnType<typeof device>>,
    unusable: unknown,
    notice: NoticeKind,
  ): Promise<void> {
    const first = await on.boot();
    expect(first.notices, 'AC-10: the failed copy is reported').toContain('write-failed');
    expect(new Set(first.notices).size, 'each kind at most once').toBe(first.notices.length);
    expect(on.inJournal(unusable), 'AC-10: it stays in the journal').toBe(true);

    first.repo.enqueue([putGame(6)]);
    first.repo.replayKept();
    await first.repo.whenIdle();
    expect(on.inJournal(unusable), 'AC-10: it stays through the next save').toBe(true);
    expect(await on.raw('games'), 'the app keeps saving').toContainEqual(game(6));
    expect(on.lost).toEqual([]);

    on.control.fails = null;
    const healthy = await on.boot();
    expect(on.copiesOf(unusable), 'AC-10: the next healthy boot sets it aside').toBe(1);
    expect(on.lost).toEqual([]);
    expect([...first.notices, ...healthy.notices], 'the player has seen the reason').toContain(notice);
    expect(
      healthy.notices.filter((kind) => kind !== notice),
      'nothing else to report',
    ).toEqual([]);
    expect(healthy.notices.length).toBeLessThanOrEqual(1);
    expect(healthy.restored.games.plata, 'AC-9: the save of the session before').toEqual(game(6));

    const last = await on.boot();
    expect(last.notices).toEqual([]);
    expect(on.copiesOf(unusable)).toBe(1);
  }

  for (const fails of ['copy', 'full'] as const) {
    const how = fails === 'copy' ? 'the copy fails' : 'the copy fails and localStorage is full';

    test(`AC-10: ${how}: an unusable entry stays in the journal with write-failed until a healthy boot`, async () => {
      const on = await device({
        stored: STORED,
        journal: journalText([INVALID_GAME]),
        watch: [INVALID_GAME.value],
      });
      on.control.fails = fails;
      await expectKeptUntilHealthy(on, INVALID_GAME.value, 'read-failed');
    });

    test(`AC-10: ${how}: an unreadable journal stays as it is with write-failed until a healthy boot`, async () => {
      const text = texts[0].text;
      const on = await device({ stored: STORED, journal: text, watch: [text] });
      on.control.fails = fails;
      await expectKeptUntilHealthy(on, text, 'read-failed');
    });
  }

  test('AC-10, AC-9: the copy fails: a valid entry next to the unusable one is still restored and saved', async () => {
    const on = await device({
      stored: STORED,
      journal: journalText([{ store: 'history', value: history('t-5') }, INVALID_GAME]),
      watch: [INVALID_GAME.value],
    });
    on.control.fails = 'copy';
    const first = await on.boot();
    expect(first.restored.history.map((h) => h.id).sort()).toEqual(['t-4', 't-5']);
    expect(first.restored.games).toEqual({ plata: game(5) });
    expect(first.notices.filter((kind) => kind === 'write-failed')).toEqual(['write-failed']);
    first.repo.enqueue([putGame(6)]);
    await first.repo.whenIdle();
    expect(await on.raw('history'), 'AC-9: the valid entry reached the database').toEqual([
      history('t-4'),
      history('t-5'),
    ]);
    expect(on.inJournal(INVALID_GAME.value), 'AC-10: the unusable entry stays').toBe(true);
    expect(on.lost).toEqual([]);
  });

  // T-915: an entry once judged unusable stays unusable, whatever a later app version thinks of it.
  test('AC-10, AC-9: an unusable entry whose copy failed is never replayed over a newer save, even once the guards accept it', async () => {
    const on = await device({
      stored: STORED,
      journal: journalText([INVALID_GAME]),
      watch: [INVALID_GAME.value],
    });
    on.control.fails = 'copy';
    const first = await on.boot();
    first.repo.enqueue([putGame(9)]);
    await first.repo.whenIdle();
    expect(await on.raw('games'), 'setup: the newer save has committed').toEqual([game(9)]);
    expect(on.inJournal(INVALID_GAME.value), 'setup: the entry is still held in the journal').toBe(true);

    // The app is updated: its guards accept the old task again.
    on.control.fails = null;
    const accepting = {
      ...makeDoubleModule(),
      isChallenge: (x: unknown): x is never => x !== undefined,
      isTaskState: (x: unknown): x is never => x !== undefined,
      validate: () => true,
    };
    const updated = await on.boot([], accepting);
    expect(updated.restored.games.plata, 'AC-9: the newer save is restored').toEqual(game(9));
    expect(await on.raw('games'), 'AC-9: the newer save stays in the database').toEqual([game(9)]);
    expect(await quarantined(on), 'AC-10: the entry is set aside with its original value').toEqual([
      { store: 'games', key: 'plata', raw: INVALID_GAME.value },
    ]);
    expect(updated.notices, 'AC-10: the player is told').toEqual(['read-failed']);
    expect(on.lost).toEqual([]);

    const last = await on.boot([], accepting);
    expect(last.notices, 'a later boot does not report it again').toEqual([]);
    expect(last.restored.games.plata).toEqual(game(9));
    expect(await quarantined(on)).toHaveLength(1);
  });

  test('AC-10, AC-9: when localStorage accepts only a shorter journal, the unusable entry stays alone: no older put is replayed over a newer save', async () => {
    const on = await device({
      stored: STORED,
      journal: journalText([INVALID_GAME]),
      watch: [INVALID_GAME.value],
    });
    on.control.fails = 'database';
    const first = await on.boot();
    first.repo.enqueue([putGame(6)]);
    await first.repo.whenIdle();
    expect(on.inJournal(game(6)), 'setup: the failed save waits in the journal').toBe(true);

    // The journal with the next save is as long as this one, so it is refused; the page dies before it hears of the commit.
    on.control.fails = 'copy';
    on.control.maxJournal = on.journalLength() - 1;
    on.control.dies = true;
    first.repo.enqueue([putGame(7)]);
    await vi.waitFor(async () => {
      expect(await on.raw('games'), 'setup: the newer save has committed').toEqual([game(7)]);
    });
    expect(on.inJournal(INVALID_GAME.value), 'AC-10: the unusable entry stays').toBe(true);
    expect(on.inJournal(game(6)), 'AC-9: the older put is gone').toBe(false);
    expect(on.inJournal(game(7)), 'the refused put is not in the journal').toBe(false);

    Object.assign(on.control, { fails: null, maxJournal: Infinity, dies: false });
    const next = await on.boot();
    expect(next.restored.games.plata, 'AC-9: the newer save is restored').toEqual(game(7));
    expect(await on.raw('games')).toEqual([game(7)]);
    expect(await quarantined(on)).toEqual([{ store: 'games', key: 'plata', raw: INVALID_GAME.value }]);
    expect(next.notices).toEqual(['read-failed']);
    expect(on.lost).toEqual([]);
  });

  for (const when of ['its copy failed', 'the page died right after its copy'] as const) {
    test(`AC-10, AC-9: an unusable entry is marked at once: ${when}, no save follows, and a version that accepts it does not replay it`, async () => {
      const on = await device({
        stored: STORED,
        journal: journalText([INVALID_GAME]),
        watch: [INVALID_GAME.value],
      });
      if (when === 'its copy failed') {
        on.control.fails = 'copy';
        await on.boot();
      } else {
        on.control.dies = true;
        void on.boot();
        await vi.waitFor(() => {
          expect(on.copiesOf(INVALID_GAME.value), 'setup: the copy has committed').toBe(1);
        });
      }
      expect(on.inJournal(INVALID_GAME.value), 'setup: the entry is still in the journal').toBe(true);

      Object.assign(on.control, { fails: null, dies: false });
      const updated = await on.boot([], {
        ...makeDoubleModule(),
        isChallenge: (x: unknown): x is never => x !== undefined,
        isTaskState: (x: unknown): x is never => x !== undefined,
        validate: () => true,
      });
      expect(updated.restored.games.plata, 'AC-9: the saved record is restored').toEqual(game(5));
      expect(await on.raw('games')).toEqual([game(5)]);
      expect(await quarantined(on), 'AC-10: set aside with its original value').toContainEqual({
        store: 'games',
        key: 'plata',
        raw: INVALID_GAME.value,
      });
      expect(updated.notices).toEqual(['read-failed']);
      expect(on.inJournal(INVALID_GAME.value), 'it has left the journal').toBe(false);
      expect(on.lost).toEqual([]);
    });
  }
});
