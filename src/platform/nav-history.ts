// Browser/system Back mirroring (ADR 0009; plan "Key mechanisms" → Browser/system Back). The reducer owns the screen; this module
// mirrors it into history with at most two app entries (base `depth: 0` = station, one screen entry `depth: 1`) and turns an
// unexpected `popstate` into `NAV_BACK`. No URL argument is ever passed, so the path and `?input=sim` never change (AC-14).
import type { AppEvent, Screen } from '../domain/app-state';

export type NavOp = 'push' | 'replace' | 'back' | 'none';

/** The pure diff of the previous and next screen. */
export function navOps(prev: Screen, next: Screen): NavOp {
  if (prev.name === next.name && prev.gameId === next.gameId) return 'none';
  if (prev.name === 'station') return 'push';
  if (next.name === 'station') return 'back';
  return 'replace';
}

/** The part of `window.history` the module uses. */
export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
  replaceState(data: unknown, unused: string): void;
  back(): void;
}

export interface NavHistoryDeps {
  readonly history: HistoryLike;
  /** Receives `popstate` (the window). */
  readonly target: EventTarget;
}

export interface NavHistory {
  /** Starts listening; returns history to the base entry if the app shows the station. Idempotent. */
  connect(dispatch: (event: AppEvent) => void, screen: Screen): void;
  disconnect(): void;
  /** Applies one accepted transition. */
  sync(prev: Screen, next: Screen): void;
}

type Depth = 0 | 1;

const entry = (depth: Depth): { km: 1; depth: Depth } => ({ km: 1, depth });

function depthOf(state: unknown): Depth | null {
  if (typeof state !== 'object' || state === null) return null;
  const { km, depth } = state as { km?: unknown; depth?: unknown };
  return km === 1 && (depth === 0 || depth === 1) ? depth : null;
}

export function createNavHistory({ history, target }: NavHistoryDeps): NavHistory {
  let dispatch: ((event: AppEvent) => void) | null = null;
  let screen: Screen = { name: 'station', gameId: null };
  // Where history is now, from the app's point of view.
  let depth: Depth = depthOf(history.state) ?? 0;
  let expectPop = false;
  let booted = false;

  const goBack = (): void => {
    expectPop = true;
    depth = 0;
    history.back();
  };

  const onPop = (event: Event): void => {
    const landed = depthOf((event as PopStateEvent).state) ?? 0;
    if (expectPop) {
      expectPop = false;
      depth = 0;
      return;
    }
    depth = landed;
    if (screen.name === 'station') {
      // Forward never reopens a screen.
      if (landed === 1) goBack();
      return;
    }
    if (landed === 0) dispatch?.({ type: 'NAV_BACK' });
  };

  return {
    connect(nextDispatch, current) {
      if (dispatch === null) target.addEventListener('popstate', onPop);
      dispatch = nextDispatch;
      screen = current;
      if (!booted) {
        booted = true;
        if (depthOf(history.state) === 1) goBack();
        else history.replaceState(entry(0), '');
        return;
      }
      if (current.name === 'station' && depth === 1 && !expectPop) goBack();
    },
    disconnect() {
      if (dispatch !== null) target.removeEventListener('popstate', onPop);
      dispatch = null;
    },
    sync(prev, next) {
      screen = next;
      const want: Depth = next.name === 'station' ? 0 : 1;
      if (want === 1 && depth === 0) {
        // station → screen, or Back only cancelled a dialog and the screen stayed: (re-)push the screen entry.
        history.pushState(entry(1), '');
        depth = 1;
      } else if (want === 0 && depth === 1) {
        goBack();
      } else if (want === 1 && navOps(prev, next) === 'replace') {
        history.replaceState(entry(1), '');
      }
    },
  };
}
