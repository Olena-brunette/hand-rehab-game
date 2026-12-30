// App state and `appReducer` (plan "App state"; data-model.md "Session-only state", "Notices"; ADR 0009).
// Game events are delegated to the pure lifecycle machine; the dialog and consumed tokens live here, in app state, and
// the reducer adds the screen, the non-modal reminder (AC-5), the history summary and notices (AC-10).
// Rejected events return the very same state object, so `derivePersistOps` writes nothing for them.
import type { GameModule, InputEvent } from './game-module';
import type { GameId, LifecycleState, ModuleId, TaskId } from './ids';
import {
  transition,
  type Fresh,
  type GameRecord,
  type LifecycleEvent,
  type LifecycleModel,
} from './lifecycle';
import { derivePersistOps, type HistoryEntry } from './persist-ops';

export type ScreenName = 'station' | 'room' | 'game' | 'history' | 'settings';

export interface Screen {
  readonly name: ScreenName;
  /** The room or game shown; `null` on the station, history and settings. */
  readonly gameId: GameId | null;
}

/** data-model.md `AppRecord`. */
export interface AppRecord {
  readonly v: 1;
  readonly key: 'app';
  readonly reducedMotionOverride: boolean | null;
  readonly lastActiveGameId: GameId | null;
}

export type NoticeKind = 'storage-unavailable' | 'write-failed' | 'read-failed' | 'unsupported-version';

export interface Notices {
  readonly visible: readonly NoticeKind[];
  /** Kinds dismissed in this session; never shown again (AC-10). */
  readonly dismissed: ReadonlySet<NoticeKind>;
}

export interface AppState extends LifecycleModel {
  readonly screen: Screen;
  /** History entries loaded at boot plus completions of this session (one per taskId). */
  readonly history: readonly HistoryEntry[];
  readonly app: AppRecord;
  readonly reminderOpen: boolean;
  readonly notices: Notices;
}

/** One lifecycle step bound to a game module; erases the module's generic types. */
export type LifecycleStep = (model: LifecycleModel, event: LifecycleEvent) => LifecycleModel;

/** Modules registered in the current mode, keyed by module id. */
export type Modules = Readonly<Partial<Record<ModuleId, LifecycleStep>>>;

export function lifecycleStep<C, S, Settings>(module: GameModule<C, S, Settings>): LifecycleStep {
  return (model, event) => transition(model, event, module);
}

type DelegatedType =
  | 'START'
  | 'PAUSE'
  | 'RESUME'
  | 'REPEAT_REQUEST'
  | 'REPEAT_CONFIRMED'
  | 'REPEAT'
  | 'NEXT_LEVEL'
  | 'RESET_REQUEST'
  | 'RESET_CONFIRMED';

export type AppEvent =
  | Extract<LifecycleEvent, { readonly type: DelegatedType }>
  | { readonly type: 'OPEN'; readonly gameId: GameId; readonly moduleId: ModuleId; readonly fresh: Fresh }
  | { readonly type: 'INPUT'; readonly gameId: GameId; readonly input: InputEvent; readonly at: string }
  | { readonly type: 'COMPLETE'; readonly gameId: GameId; readonly taskId: TaskId; readonly at: string }
  | Extract<LifecycleEvent, { readonly type: 'DIALOG_CANCEL' }>
  | { readonly type: 'SHOW_ROOM'; readonly gameId: GameId }
  | { readonly type: 'SHOW_HISTORY' }
  | { readonly type: 'SHOW_SETTINGS' }
  /** The screen's «Назад». */
  | { readonly type: 'BACK' }
  /** «До станції». */
  | { readonly type: 'TO_STATION' }
  /** Browser/system Back (ADR 0009): cancels an open dialog, else acts as «Назад». */
  | { readonly type: 'NAV_BACK' }
  | { readonly type: 'REMINDER_CLOSE' }
  | {
      readonly type: 'HYDRATE';
      readonly games: Readonly<Partial<Record<GameId, GameRecord>>>;
      readonly history: readonly HistoryEntry[];
      readonly app: AppRecord;
    }
  | { readonly type: 'NOTICE'; readonly kind: NoticeKind }
  | { readonly type: 'NOTICE_DISMISS'; readonly kind: NoticeKind }
  /** In-app reduced-motion override; `null` follows the device again (AC-11, data-model.md `AppRecord`). */
  | { readonly type: 'SET_REDUCED_MOTION'; readonly override: boolean | null };

const STATION: Screen = { name: 'station', gameId: null };

export function initialAppState(): AppState {
  return {
    screen: STATION,
    games: {},
    history: [],
    app: { v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId: null },
    dialog: null,
    consumedTokens: new Set(),
    reminderOpen: false,
    notices: { visible: [], dismissed: new Set() },
  };
}

function lifecycleOf(state: LifecycleModel, gameId: GameId): LifecycleState | null {
  return state.games[gameId]?.activeTask?.lifecycle ?? null;
}

/** The reminder opens on START and on every pause; it closes when the task leaves active/paused or resumes (AC-5). */
function reminderAfter(open: boolean, before: LifecycleState | null, after: LifecycleState | null): boolean {
  if (before === after) return open;
  if (after === 'paused') return true;
  if (after === 'active') return before !== 'paused';
  return false;
}

function stepFor(
  state: AppState,
  gameId: GameId,
  modules: Modules,
  moduleId?: ModuleId,
): LifecycleStep | undefined {
  const id = state.games[gameId]?.activeTask?.moduleId ?? moduleId;
  return id === undefined ? undefined : modules[id];
}

/** Runs one lifecycle event for `gameId`; returns `state` itself when it is rejected. */
function delegate(
  state: AppState,
  gameId: GameId,
  event: LifecycleEvent,
  modules: Modules,
  at?: string,
  moduleId?: ModuleId,
): AppState {
  const step = stepFor(state, gameId, modules, moduleId);
  if (step === undefined) return state;
  const after = step(state, event);
  if (after === state) return state;
  const next: AppState = {
    ...state,
    games: after.games,
    dialog: after.dialog,
    consumedTokens: after.consumedTokens,
    reminderOpen: reminderAfter(state.reminderOpen, lifecycleOf(state, gameId), lifecycleOf(after, gameId)),
  };
  if (at === undefined) return next;
  const known = new Set(state.history.map((entry) => entry.id));
  const completed = derivePersistOps(state, next, at).flatMap((op) =>
    op.type === 'completeTask' && !known.has(op.history.id) ? [op.history] : [],
  );
  return completed.length === 0 ? next : { ...next, history: [...state.history, ...completed] };
}

/** «Назад» / «До станції»: every screen is one step from the station; the game frame leaves its task first. */
function toStation(state: AppState, modules: Modules): AppState {
  const { screen } = state;
  if (state.dialog !== null || screen.name === 'station') return state;
  const left =
    screen.name === 'game' && screen.gameId !== null
      ? delegate(state, screen.gameId, { type: 'LEAVE', gameId: screen.gameId }, modules)
      : state;
  return { ...left, screen: STATION, reminderOpen: false };
}

function show(state: AppState, screen: Screen): AppState {
  if (state.dialog !== null || state.screen.name !== 'station') return state;
  return { ...state, screen };
}

function restored(record: GameRecord): GameRecord {
  const task = record.activeTask;
  return task?.lifecycle === 'active' ? { ...record, activeTask: { ...task, lifecycle: 'paused' } } : record;
}

export function appReducer(state: AppState, event: AppEvent, modules: Modules): AppState {
  switch (event.type) {
    case 'SHOW_ROOM':
      return show(state, { name: 'room', gameId: event.gameId });
    case 'SHOW_HISTORY':
      return show(state, { name: 'history', gameId: null });
    case 'SHOW_SETTINGS':
      return show(state, { name: 'settings', gameId: null });
    case 'BACK':
    case 'TO_STATION':
      return toStation(state, modules);
    case 'NAV_BACK':
      return state.dialog === null
        ? toStation(state, modules)
        : appReducer(state, { type: 'DIALOG_CANCEL', via: 'back' }, modules);

    case 'OPEN': {
      if (state.dialog !== null || (state.screen.name !== 'station' && state.screen.name !== 'room'))
        return state;
      if (stepFor(state, event.gameId, modules, event.moduleId) === undefined) return state;
      const opened = delegate(
        state,
        event.gameId,
        { type: 'OPEN', gameId: event.gameId, fresh: event.fresh },
        modules,
        undefined,
        event.moduleId,
      );
      return { ...opened, screen: { name: 'game', gameId: event.gameId }, reminderOpen: false };
    }

    case 'INPUT':
      if (state.reminderOpen) return state;
      // A confirm dialog covers the field: actions behind it are not credited; lost tracking still pauses (constitution I).
      if (state.dialog !== null && event.input.type === 'action') return state;
      return delegate(
        state,
        event.gameId,
        { type: 'INPUT', gameId: event.gameId, input: event.input },
        modules,
        event.at,
      );
    case 'COMPLETE':
      return delegate(
        state,
        event.gameId,
        { type: 'COMPLETE', gameId: event.gameId, taskId: event.taskId },
        modules,
        event.at,
      );

    case 'DIALOG_CANCEL':
      return state.dialog === null ? state : delegate(state, state.dialog.gameId, event, modules);

    case 'REMINDER_CLOSE':
      return state.reminderOpen ? { ...state, reminderOpen: false } : state;

    case 'HYDRATE': {
      const games: Partial<Record<GameId, GameRecord>> = {};
      for (const [gameId, record] of Object.entries(event.games) as [GameId, GameRecord | undefined][])
        if (record !== undefined) games[gameId] = restored(record);
      return {
        ...state,
        screen: STATION,
        games,
        history: event.history,
        app: event.app,
        dialog: null,
        reminderOpen: false,
      };
    }

    case 'NOTICE': {
      const { visible, dismissed } = state.notices;
      if (dismissed.has(event.kind) || visible.includes(event.kind)) return state;
      return { ...state, notices: { visible: [...visible, event.kind], dismissed } };
    }
    case 'NOTICE_DISMISS': {
      const { visible, dismissed } = state.notices;
      if (!visible.includes(event.kind)) return state;
      return {
        ...state,
        notices: {
          visible: visible.filter((kind) => kind !== event.kind),
          dismissed: new Set([...dismissed, event.kind]),
        },
      };
    }

    case 'SET_REDUCED_MOTION':
      if (state.app.reducedMotionOverride === event.override) return state;
      return { ...state, app: { ...state.app, reducedMotionOverride: event.override } };

    case 'START': {
      // The started game becomes the preferred «Продовжити ремонт» target (data-model.md `lastActiveGameId`, AC-2).
      const started = delegate(state, event.gameId, event, modules);
      if (started === state || started.app.lastActiveGameId === event.gameId) return started;
      return { ...started, app: { ...started.app, lastActiveGameId: event.gameId } };
    }

    default:
      return delegate(state, event.gameId, event, modules);
  }
}
