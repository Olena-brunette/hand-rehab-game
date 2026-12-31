// Hide/minimise (plan "Key mechanisms" → Hide/minimise; contracts/game-module.md row PAUSE('hidden'); AC-7).
// `visibilitychange` → hidden and `pagehide` pause the shown task if it is active. Every hide runs inside `flush`, which the app
// shell implements so the transition and its write are committed synchronously, before the page may be frozen or discarded.
import type { AppEvent, AppState } from '../domain/app-state';

/** `PAUSE('hidden')` for the task on the game frame when it is active; otherwise nothing. */
export function hiddenEvent(state: AppState): AppEvent | null {
  const { screen } = state;
  if (screen.name !== 'game' || screen.gameId === null) return null;
  if (state.games[screen.gameId]?.activeTask?.lifecycle !== 'active') return null;
  return { type: 'PAUSE', gameId: screen.gameId, reason: 'hidden' };
}

export interface VisibilityDeps {
  /** Receives `visibilitychange` (the document). */
  readonly doc: EventTarget & { readonly visibilityState: string };
  /** Receives `pagehide` (the window). */
  readonly win: EventTarget;
  readonly getState: () => AppState;
  readonly dispatch: (event: AppEvent) => void;
  /** Runs `apply` and commits its result and pending writes now. */
  readonly flush: (apply: () => void) => void;
}

/** Registers the listeners; returns the disposer. */
export function installVisibility({ doc, win, getState, dispatch, flush }: VisibilityDeps): () => void {
  const onHide = (): void => {
    flush(() => {
      const event = hiddenEvent(getState());
      if (event !== null) dispatch(event);
    });
  };
  const onVisibility = (): void => {
    if (doc.visibilityState === 'hidden') onHide();
  };
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onHide);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onHide);
  };
}
