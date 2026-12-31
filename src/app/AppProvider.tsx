// App state provider (plan "App state", "Architecture"): holds `appReducer` in `useReducer` and gives components state + `dispatch`.
// After every accepted transition the derived PersistOps go to the repository's serial queue; a failed write comes back as a
// `NOTICE` event (data-model.md "Notices"). Rejected events return the same state object, so they write nothing.
// The same effect mirrors the screen into browser history (ADR 0009); hiding the page pauses an active task (AC-7) and replays
// the kept puts of failed writes (AC-10, T-904).
// Boot (plan "Boot") creates the repository on the mode's store and restores the saved records before the first render; notices
// from storage (open, safe recovery, failed writes) reach the state through a `NoticePort` the provider connects to.
// Reduced motion (AC-11, AC-13): the effective value `override ?? device preference` is mirrored to `<html data-reduced-motion>`
// and given to components as `reducedMotion`.
import {
  createContext,
  use,
  useEffect,
  useReducer,
  useRef,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

import { appReducer, type AppEvent, type AppState, type Modules, type NoticeKind } from '../domain/app-state';
import type { ModuleId } from '../domain/ids';
import { derivePersistOps } from '../domain/persist-ops';
import type { InputSource } from '../platform/input/input-source';
import type { NavHistory } from '../platform/nav-history';
import {
  applyReducedMotion,
  deviceReducedMotion,
  effectiveReducedMotion,
  subscribeDeviceReducedMotion,
} from '../platform/reduced-motion';
import type { Repository } from '../platform/storage/repository';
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
  /** Effective reduced motion: the in-app override, else the device preference (AC-11). */
  readonly reducedMotion: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Carries storage notices into the app state; notices sent before the provider connects wait in a queue. */
export interface NoticePort {
  /** Dispatches `NOTICE`; settles once the notice is in state (repository `RestoreOptions.notify`). */
  notify(kind: NoticeKind): Promise<void>;
  /** Called by the provider; returns the disconnect. */
  connect(dispatch: Dispatch<AppEvent>): () => void;
}

export function createNoticePort(): NoticePort {
  let target: Dispatch<AppEvent> | null = null;
  let queue: { kind: NoticeKind; resolve: () => void }[] = [];

  function drain(): void {
    if (target === null) return;
    const send = target;
    const items = queue;
    queue = [];
    for (const { kind, resolve } of items) {
      // Committed synchronously, so the notice is in state when the promise settles.
      flushSync(() => {
        send({ type: 'NOTICE', kind });
      });
      resolve();
    }
  }

  return {
    notify(kind) {
      return new Promise((resolve) => {
        queue.push({ kind, resolve });
        drain();
      });
    },
    connect(dispatch) {
      target = dispatch;
      // Outside the effect that connects, since flushSync may not run inside a React lifecycle.
      const timer = setTimeout(drain, 0);
      return () => {
        clearTimeout(timer);
        if (target === dispatch) target = null;
      };
    },
  };
}

export interface AppProviderProps {
  /** The repository on this mode's store, created at boot (its `restore` produced `initialState`). */
  readonly repository: Repository;
  /** Storage notices for this mount (the repository's `onError` and `restore` notify through it). */
  readonly notices: NoticePort;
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

const subscribeDevice = (onChange: () => void): (() => void) =>
  subscribeDeviceReducedMotion(window, onChange);
const readDevice = (): boolean => deviceReducedMotion(window);
const readDeviceOnServer = (): boolean => false;

export function AppProvider({
  repository,
  notices,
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

  useEffect(() => notices.connect(dispatch), [notices]);

  const deviceReduce = useSyncExternalStore(subscribeDevice, readDevice, readDeviceOnServer);
  const reducedMotion = effectiveReducedMotion(state.app.reducedMotionOverride, deviceReduce);
  useEffect(() => {
    applyReducedMotion(document.documentElement, reducedMotion);
  }, [reducedMotion]);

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
        // Commit the pause and run the persistence effect synchronously, before the page may be frozen; then replay the puts
        // of failed writes, since no later write may come (AC-10, T-904).
        flush: (apply) => {
          flushSync(apply);
          repository.replayKept();
        },
      }),
    [repository],
  );

  return (
    <AppContext value={{ state, dispatch, repository, frameModules, input, testMode, reducedMotion }}>
      {children}
    </AppContext>
  );
}

/** State, `dispatch` and the repository of the enclosing `AppProvider`. */
export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (value === null) throw new Error('useApp must be used inside AppProvider');
  return value;
}
