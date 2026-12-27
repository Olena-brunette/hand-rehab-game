// App state provider (plan "App state", "Architecture"): holds `appReducer` in `useReducer` and gives components state + `dispatch`.
// After every accepted transition the derived PersistOps go to the repository's serial queue; a failed write comes back as a
// `NOTICE` event (data-model.md "Notices"). Rejected events return the same state object, so they write nothing.
import {
  createContext,
  use,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import { appReducer, type AppEvent, type AppState, type Modules } from '../domain/app-state';
import { derivePersistOps } from '../domain/persist-ops';
import { createRepository, type RecordStore, type Repository } from '../platform/storage/repository';

export interface AppContextValue {
  readonly state: AppState;
  readonly dispatch: Dispatch<AppEvent>;
  readonly repository: Repository;
}

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  /** The backend for this mode: the memory store until T-071/T-075 bring IndexedDB. */
  readonly store: RecordStore;
  /** Game modules registered in this mode. */
  readonly modules: Modules;
  /** The state after boot `HYDRATE`. */
  readonly initialState: AppState;
  readonly children: ReactNode;
}

export function AppProvider({ store, modules, initialState, children }: AppProviderProps) {
  const [state, dispatch] = useReducer(
    (current: AppState, event: AppEvent) => appReducer(current, event, modules),
    initialState,
  );
  const [repository] = useState(() =>
    createRepository(store, {
      onError: () => {
        dispatch({ type: 'NOTICE', kind: 'write-failed' });
      },
    }),
  );

  const previous = useRef(state);
  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before === state) return;
    repository.enqueue(derivePersistOps(before, state, new Date().toISOString()));
  }, [state, repository]);

  return <AppContext value={{ state, dispatch, repository }}>{children}</AppContext>;
}

/** State, `dispatch` and the repository of the enclosing `AppProvider`. */
export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (value === null) throw new Error('useApp must be used inside AppProvider');
  return value;
}
