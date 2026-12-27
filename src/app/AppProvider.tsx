// App state provider (plan "App state", "Architecture"): holds `appReducer` in `useReducer` and gives components state + `dispatch`.
// After every accepted transition the derived PersistOps go to the repository's serial queue; a failed write comes back as a
// `NOTICE` event (data-model.md "Notices"). Rejected events return the same state object, so they write nothing.
// The same effect mirrors the screen into browser history (ADR 0009); hiding the page pauses an active task (AC-7).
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
import { flushSync } from 'react-dom';

import { appReducer, type AppEvent, type AppState, type Modules } from '../domain/app-state';
import type { ModuleId } from '../domain/ids';
import { derivePersistOps } from '../domain/persist-ops';
import type { InputSource } from '../platform/input/input-source';
import type { NavHistory } from '../platform/nav-history';
import { createRepository, type RecordStore, type Repository } from '../platform/storage/repository';
import { installVisibility } from '../platform/visibility';
import type { FrameModule } from '../view/frame/GameFrame';

/** Frame views of the registered game modules, keyed by module id. */
export type FrameModules = Readonly<Partial<Record<ModuleId, FrameModule>>>;

export interface AppContextValue {
  readonly state: AppState;
  readonly dispatch: Dispatch<AppEvent>;
  readonly repository: Repository;
  readonly frameModules: FrameModules;
  /** The mode's input source; null when input comes only from the field's own controls. */
  readonly input: InputSource | null;
  /** Test mode (`?input=sim`, dev build): the frame shows the test-mode marker. */
  readonly testMode: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  /** The backend for this mode: the memory store until T-071/T-075 bring IndexedDB. */
  readonly store: RecordStore;
  /** Game modules registered in this mode. */
  readonly modules: Modules;
  /** The state after boot `HYDRATE`. */
  readonly initialState: AppState;
  /** Frame views of the registered modules (same ids as `modules`). */
  readonly frameModules?: FrameModules;
  readonly input?: InputSource | null;
  readonly testMode?: boolean;
  /** Browser-history mirroring (ADR 0009), created once at boot; none in tests that render without a browser. */
  readonly nav?: NavHistory | null;
  readonly children: ReactNode;
}

const NO_FRAME_MODULES: FrameModules = {};

export function AppProvider({
  store,
  modules,
  initialState,
  frameModules = NO_FRAME_MODULES,
  input = null,
  testMode = false,
  nav = null,
  children,
}: AppProviderProps) {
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
    nav?.sync(before.screen, state.screen);
  }, [state, repository, nav]);

  useEffect(() => {
    if (nav === null) return undefined;
    nav.connect(dispatch, previous.current.screen);
    return () => {
      nav.disconnect();
    };
  }, [nav]);

  useEffect(
    () =>
      installVisibility({
        doc: document,
        win: window,
        getState: () => previous.current,
        dispatch,
        // Commit the pause and run the persistence effect synchronously, before the page may be frozen.
        flush: (apply) => {
          flushSync(apply);
        },
      }),
    [],
  );

  return (
    <AppContext value={{ state, dispatch, repository, frameModules, input, testMode }}>{children}</AppContext>
  );
}

/** State, `dispatch` and the repository of the enclosing `AppProvider`. */
export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (value === null) throw new Error('useApp must be used inside AppProvider');
  return value;
}
