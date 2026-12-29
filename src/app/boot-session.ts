// Boot decision for one session (plan "Boot", data-model.md "Notices"; T-909, AC-9, AC-10): restore the saved records of `store` and
// keep saving to it, or, when they cannot be read, leave that database and its write journal alone.
// Saved data that was never read must not be replaced by defaults, neither directly nor through the journal at the next boot. So a
// failed `restore` drops the repository (it has nothing queued) and the session runs from the initial state on `fallbackStore`, without
// a journal, with one `storage-unavailable` notice. The next boot tries the database again.
// `restore` can also fail after the records were read (a module guard that throws). The state is then just as unknown, so the decision
// is the same. A journal replay that has already committed by then only saved the player's own puts; one that failed stays journaled.
import {
  appReducer,
  initialAppState,
  type AppState,
  type Modules,
  type NoticeKind,
} from '../domain/app-state';
import type { Seed } from '../domain/ids';
import type { RestoreModules } from '../domain/validation';
import { warn } from '../platform/log';
import type { WriteJournal } from '../platform/storage/journal';
import { createRepository, type RecordStore, type Repository } from '../platform/storage/repository';

export interface SessionOptions {
  /** The store of this mode's saved data. */
  readonly store: RecordStore;
  /** Its write journal; only for a store that outlives the page. */
  readonly journal?: WriteJournal | undefined;
  /** An empty store for a session whose saved data cannot be read. */
  readonly fallbackStore: () => RecordStore;
  readonly modules: Modules;
  readonly restoreModules: RestoreModules;
  readonly newSeed: () => Seed;
  /** Dispatches a notice; settles once it is in state. */
  readonly notify: (kind: NoticeKind) => Promise<void>;
}

export interface Session {
  /** The only repository the session may write to. */
  readonly repository: Repository;
  /** The state after boot `HYDRATE`. */
  readonly initialState: AppState;
}

export async function startSession(options: SessionOptions): Promise<Session> {
  const { store, journal, fallbackStore, modules, restoreModules, newSeed, notify } = options;
  const base = initialAppState();
  const onError = (): void => {
    void notify('write-failed');
  };
  try {
    const repository = createRepository(store, { onError, ...(journal === undefined ? {} : { journal }) });
    // Recovery notices arrive once the quarantine has committed; the notice port holds them until the provider connects.
    const restored = await repository.restore({ modules: restoreModules, newSeed, notify });
    const initialState = appReducer(
      base,
      { type: 'HYDRATE', games: restored.games, history: restored.history, app: restored.app ?? base.app },
      modules,
    );
    return { repository, initialState };
  } catch (error) {
    warn(
      `boot: saved data could not be read, this session is not saved: ${error instanceof Error ? error.message : String(error)}`,
    );
    void notify('storage-unavailable');
    return {
      repository: createRepository(fallbackStore(), { onError }),
      initialState: appReducer(base, { type: 'HYDRATE', games: {}, history: [], app: base.app }, modules),
    };
  }
}
