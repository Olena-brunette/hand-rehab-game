// The pure lifecycle machine of the common frame (contracts/game-module.md "Lifecycle state machine"; data-model.md
// "Idempotency rules"). Every event that does not match the table (wrong state, stale taskId, consumed token) returns the
// very same model object, so `derivePersistOps` writes nothing. Randomness (task ids, seeds) is supplied by the caller in
// `fresh`, keeping this module deterministic.
import type { GameModule, InputEvent, Progress } from './game-module';
import type { GameId, LifecycleState, ModuleId, Seed, TaskId } from './ids';

/** A generated task instance (data-model.md `ActiveTask`). */
export interface ActiveTask {
  readonly taskId: TaskId;
  readonly moduleId: ModuleId;
  readonly level: number;
  readonly seed: Seed;
  readonly generatorVersion: number;
  readonly challenge: unknown;
  readonly taskState: unknown;
  readonly lifecycle: LifecycleState;
  readonly progress: Progress;
}

/** One record per game (data-model.md `GameRecord`); `updatedAt` is stamped when the record is persisted. */
export interface GameRecord {
  readonly v: 1;
  readonly gameId: GameId;
  readonly level: number;
  readonly seed: Seed;
  readonly generatorVersion: number;
  readonly activeTask: ActiveTask | null;
  readonly settings: Readonly<Record<string, unknown>>;
}

export interface LifecycleDialog {
  readonly kind: 'repeat' | 'reset';
  readonly gameId: GameId;
  readonly token: string;
}

export interface LifecycleModel {
  readonly games: Readonly<Partial<Record<GameId, GameRecord>>>;
  readonly dialog: LifecycleDialog | null;
  /** Dialog tokens already confirmed or cancelled (AC-8). */
  readonly consumedTokens: ReadonlySet<string>;
}

/** Fresh random values from the platform (`newTaskId`, `newSeed`). */
export interface Fresh {
  readonly taskId: TaskId;
  readonly seed: Seed;
}

export type PauseReason = 'player' | 'hidden' | 'input-lost';
export type CancelVia = 'button' | 'escape' | 'backdrop' | 'close' | 'back';

export type LifecycleEvent =
  | { readonly type: 'OPEN'; readonly gameId: GameId; readonly fresh: Fresh }
  | { readonly type: 'START'; readonly gameId: GameId }
  | { readonly type: 'INPUT'; readonly gameId: GameId; readonly input: InputEvent }
  | { readonly type: 'COMPLETE'; readonly gameId: GameId; readonly taskId: TaskId }
  | { readonly type: 'PAUSE'; readonly gameId: GameId; readonly reason: PauseReason }
  | { readonly type: 'RESUME'; readonly gameId: GameId }
  | { readonly type: 'REPEAT_REQUEST'; readonly gameId: GameId; readonly token: string }
  | { readonly type: 'REPEAT_CONFIRMED'; readonly gameId: GameId; readonly token: string }
  | { readonly type: 'REPEAT'; readonly gameId: GameId; readonly taskId: TaskId; readonly fresh: Fresh }
  | { readonly type: 'NEXT_LEVEL'; readonly gameId: GameId; readonly taskId: TaskId; readonly fresh: Fresh }
  | { readonly type: 'LEAVE'; readonly gameId: GameId }
  | { readonly type: 'NAV_BACK'; readonly gameId: GameId }
  | { readonly type: 'RESET_REQUEST'; readonly gameId: GameId; readonly token: string }
  | {
      readonly type: 'RESET_CONFIRMED';
      readonly gameId: GameId;
      readonly token: string;
      readonly fresh: Fresh;
    }
  | { readonly type: 'DIALOG_CANCEL'; readonly via: CancelVia }
  | { readonly type: 'RESTORE'; readonly gameId: GameId };

export function emptyLifecycle(): LifecycleModel {
  return { games: {}, dialog: null, consumedTokens: new Set() };
}

function settingsFor<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  record: GameRecord | undefined,
): Settings {
  const settings = record?.settings;
  return module.isSettings(settings) ? settings : module.defaultSettings;
}

function newTask<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  gameId: GameId,
  level: number,
  seed: Seed,
  taskId: TaskId,
  settings: Settings,
): ActiveTask {
  const challenge = module.generate(gameId, level, seed, settings, module.generatorVersion);
  const taskState = module.initialTaskState(challenge);
  return {
    taskId,
    moduleId: module.id,
    level,
    seed,
    generatorVersion: module.generatorVersion,
    challenge,
    taskState,
    lifecycle: 'ready',
    progress: module.progress(challenge, taskState),
  };
}

function withGame(model: LifecycleModel, record: GameRecord): LifecycleModel {
  return { ...model, games: { ...model.games, [record.gameId]: record } };
}

function withTask(model: LifecycleModel, record: GameRecord, task: ActiveTask): LifecycleModel {
  return withGame(model, { ...record, activeTask: task });
}

function consume(model: LifecycleModel, token: string): ReadonlySet<string> {
  return new Set([...model.consumedTokens, token]);
}

/** Applies one event; returns the same object when the event does not apply. */
export function transition<C, S, Settings>(
  model: LifecycleModel,
  event: LifecycleEvent,
  module: GameModule<C, S, Settings>,
): LifecycleModel {
  if (event.type === 'DIALOG_CANCEL') {
    if (model.dialog === null) return model;
    return { ...model, dialog: null, consumedTokens: consume(model, model.dialog.token) };
  }
  if (event.type === 'NAV_BACK') {
    if (model.dialog !== null) return transition(model, { type: 'DIALOG_CANCEL', via: 'back' }, module);
    return transition(model, { type: 'LEAVE', gameId: event.gameId }, module);
  }

  const record = model.games[event.gameId];

  if (event.type === 'OPEN') {
    if (record?.activeTask != null) return model;
    const level = record?.level ?? 1;
    const seed = record?.seed ?? event.fresh.seed;
    const settings = settingsFor(module, record);
    const task = newTask(module, event.gameId, level, seed, event.fresh.taskId, settings);
    const base: GameRecord = record ?? {
      v: 1,
      gameId: event.gameId,
      level,
      seed,
      generatorVersion: module.generatorVersion,
      activeTask: null,
      settings: {},
    };
    return withTask(model, { ...base, generatorVersion: module.generatorVersion }, task);
  }

  if (event.type === 'RESET_REQUEST') {
    if (model.dialog !== null || model.consumedTokens.has(event.token)) return model;
    return { ...model, dialog: { kind: 'reset', gameId: event.gameId, token: event.token } };
  }
  if (event.type === 'RESET_CONFIRMED') {
    const dialog = model.dialog;
    if (dialog?.kind !== 'reset' || dialog.gameId !== event.gameId || dialog.token !== event.token)
      return model;
    if (model.consumedTokens.has(event.token)) return model;
    const settings = settingsFor(module, record);
    const task = newTask(module, event.gameId, 1, event.fresh.seed, event.fresh.taskId, settings);
    const reset: GameRecord = {
      v: 1,
      gameId: event.gameId,
      level: 1,
      seed: event.fresh.seed,
      generatorVersion: module.generatorVersion,
      activeTask: task,
      settings: record?.settings ?? {},
    };
    return { ...withGame(model, reset), dialog: null, consumedTokens: consume(model, event.token) };
  }

  const task = record?.activeTask;
  if (record === undefined || task === null || task === undefined) return model;
  const challenge = task.challenge;
  const state = task.taskState;
  if (!module.isChallenge(challenge) || !module.isTaskState(state, challenge)) return model;
  const set = (lifecycle: LifecycleState): LifecycleModel => withTask(model, record, { ...task, lifecycle });

  switch (event.type) {
    case 'START':
      return task.lifecycle === 'ready' || task.lifecycle === 'interrupted' ? set('active') : model;

    case 'INPUT': {
      if (task.lifecycle !== 'active') return model;
      if (event.input.type === 'tracking') return event.input.status === 'lost' ? set('paused') : model;
      const next = module.reduce(challenge, state, event.input);
      if (next === state) return model;
      const lifecycle = module.isComplete(challenge, next) ? 'completed' : 'active';
      return withTask(model, record, {
        ...task,
        taskState: next,
        progress: module.progress(challenge, next),
        lifecycle,
      });
    }

    case 'COMPLETE':
      return task.lifecycle === 'active' && task.taskId === event.taskId ? set('completed') : model;

    case 'PAUSE':
      return task.lifecycle === 'active' ? set('paused') : model;

    case 'RESUME':
      return task.lifecycle === 'paused' ? set('active') : model;

    case 'RESTORE':
      return task.lifecycle === 'active' ? set('paused') : model;

    case 'LEAVE':
      return task.lifecycle === 'active' || task.lifecycle === 'paused' ? set('interrupted') : model;

    case 'REPEAT_REQUEST':
      if (task.lifecycle !== 'active' && task.lifecycle !== 'paused') return model;
      if (model.dialog !== null || model.consumedTokens.has(event.token)) return model;
      return { ...model, dialog: { kind: 'repeat', gameId: event.gameId, token: event.token } };

    case 'REPEAT_CONFIRMED': {
      const dialog = model.dialog;
      if (dialog?.kind !== 'repeat' || dialog.gameId !== event.gameId || dialog.token !== event.token)
        return model;
      if (task.lifecycle !== 'active' && task.lifecycle !== 'paused') return model;
      const initial = module.initialTaskState(challenge);
      const restarted = withTask(model, record, {
        ...task,
        taskState: initial,
        progress: module.progress(challenge, initial),
        lifecycle: 'ready',
      });
      return { ...restarted, dialog: null, consumedTokens: consume(model, event.token) };
    }

    case 'REPEAT': {
      if (task.lifecycle !== 'completed' || task.taskId !== event.taskId) return model;
      const settings = settingsFor(module, record);
      const again = newTask(module, event.gameId, task.level, task.seed, event.fresh.taskId, settings);
      return withTask(model, record, again);
    }

    case 'NEXT_LEVEL': {
      if (task.lifecycle !== 'completed' || task.taskId !== event.taskId) return model;
      const level = record.level + 1;
      const settings = settingsFor(module, record);
      const next = newTask(module, event.gameId, level, event.fresh.seed, event.fresh.taskId, settings);
      return withGame(model, {
        ...record,
        level,
        seed: event.fresh.seed,
        generatorVersion: module.generatorVersion,
        activeTask: next,
      });
    }
  }
}
