// Test-double game modules that prove the shared contract helpers (AC-4, FR-11; contracts/game-module.md
// "Shared contract tests"). `compliantModule` follows every generator and ease rule; each violating double breaks exactly one.
import type { GameModule, Progress } from '../game-module';
import type { MovementId } from '../ids';

export const FLEX: MovementId = 'flex';
export const SPREAD: MovementId = 'spread';
const MOVEMENTS: readonly MovementId[] = [FLEX, SPREAD];

/** Settings of the double: switched-off movements and one difficulty dimension (seconds to hold a pose). */
export interface DoubleSettings {
  readonly disabled: readonly MovementId[];
  readonly holdSeconds: number;
}

export interface DoubleChallenge {
  readonly movements: readonly MovementId[];
  readonly reps: number;
  readonly holdSeconds: number;
}

export interface DoubleTaskState {
  readonly done: number;
}

export type DoubleModule = GameModule<DoubleChallenge, DoubleTaskState, DoubleSettings>;

export type Violation =
  | 'generates-disabled'
  | 'fallback-disabled'
  | 'ease-raises-level'
  | 'ease-harder-settings'
  | 'ease-reenables-movement'
  | 'ease-raises-total';

const MAX_REPS = 10;
const MIN_HOLD = 1;
const MAX_HOLD = 5;
const MAX_RETRIES = 3;

function isMovementList(x: unknown): x is readonly MovementId[] {
  return Array.isArray(x) && x.every((m) => typeof m === 'string' && MOVEMENTS.includes(m));
}

function isSettings(x: unknown): x is DoubleSettings {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  const hold = s['holdSeconds'];
  return (
    isMovementList(s['disabled']) &&
    MOVEMENTS.some((m) => !(s['disabled'] as readonly MovementId[]).includes(m)) &&
    typeof hold === 'number' &&
    Number.isInteger(hold) &&
    hold >= MIN_HOLD &&
    hold <= MAX_HOLD
  );
}

function repsFor(level: number): number {
  return Math.min(2 + level, MAX_REPS);
}

function permitted(settings: DoubleSettings): readonly MovementId[] {
  return MOVEMENTS.filter((m) => !settings.disabled.includes(m));
}

/** Builds a double; with `violation` set, that single rule is broken and everything else stays compliant. */
export function makeDoubleModule(violation?: Violation): DoubleModule {
  const pickFrom = (settings: DoubleSettings): readonly MovementId[] =>
    violation === 'generates-disabled' ? MOVEMENTS : permitted(settings);

  const validate = (challenge: DoubleChallenge, settings: DoubleSettings): boolean =>
    challenge.movements.length > 0 &&
    challenge.movements.every((m) => !settings.disabled.includes(m)) &&
    challenge.reps >= 1 &&
    challenge.reps <= MAX_REPS &&
    challenge.holdSeconds === settings.holdSeconds;

  const generate = (
    _gameId: unknown,
    level: number,
    seed: number,
    settings: DoubleSettings,
  ): DoubleChallenge => {
    // The 'ease-raises-total' double makes a shorter hold cost more repetitions, so its easing enlarges the task.
    const reps =
      violation === 'ease-raises-total'
        ? Math.min(repsFor(level) + (MAX_HOLD - settings.holdSeconds), MAX_REPS)
        : repsFor(level);
    // Every seventh seed simulates exhausted retries, so the fallback template is exercised.
    const retries = seed % 7 === 0 ? MAX_RETRIES : 0;
    if (retries < MAX_RETRIES) {
      const pool = pickFrom(settings);
      const movement = pool[seed % pool.length] ?? FLEX;
      return { movements: [movement], reps, holdSeconds: settings.holdSeconds };
    }
    const fallback = violation === 'fallback-disabled' ? [FLEX] : [permitted(settings)[0] ?? FLEX];
    return { movements: fallback, reps, holdSeconds: settings.holdSeconds };
  };

  const progress = (challenge: DoubleChallenge, state: DoubleTaskState): Progress => ({
    done: state.done,
    total: challenge.reps,
  });

  const easeApply = (
    level: number,
    settings: DoubleSettings,
  ): { level: number; settings: DoubleSettings } => {
    const easier = { level: Math.max(1, level - 1), settings };
    switch (violation) {
      case 'ease-raises-level':
        return { level: level + 1, settings };
      case 'ease-harder-settings':
        return { level: easier.level, settings: { ...settings, holdSeconds: settings.holdSeconds + 1 } };
      case 'ease-reenables-movement':
        return { level: easier.level, settings: { ...settings, disabled: [] } };
      case 'ease-raises-total':
        return {
          level,
          settings: { ...settings, holdSeconds: Math.max(MIN_HOLD, settings.holdSeconds - 1) },
        };
      default:
        return easier;
    }
  };

  return {
    id: 'plata',
    generatorVersion: 1,
    nameKey: { key: 'app.title' },
    generate,
    validate,
    movementsOf: (challenge) => challenge.movements,
    disabledMovements: (settings) => new Set(settings.disabled),
    isChallenge: (x): x is DoubleChallenge => {
      if (typeof x !== 'object' || x === null) return false;
      const c = x as Record<string, unknown>;
      return (
        isMovementList(c['movements']) &&
        typeof c['reps'] === 'number' &&
        typeof c['holdSeconds'] === 'number'
      );
    },
    isTaskState: (x, challenge): x is DoubleTaskState => {
      if (typeof x !== 'object' || x === null) return false;
      const done = (x as Record<string, unknown>)['done'];
      return typeof done === 'number' && Number.isInteger(done) && done >= 0 && done <= challenge.reps;
    },
    initialTaskState: () => ({ done: 0 }),
    reduce: (challenge, state, input) =>
      input.type === 'action' && input.name === 'rep' && state.done < challenge.reps
        ? { done: state.done + 1 }
        : state,
    progress,
    isComplete: (challenge, state) => state.done >= challenge.reps,
    taskText: () => ({ key: 'app.title' }),
    defaultSettings: { disabled: [], holdSeconds: 2 },
    isSettings,
    ease: {
      available: (level, settings) => level > 1 || settings.holdSeconds > MIN_HOLD,
      apply: easeApply,
      notHarder: (before, after) => after.holdSeconds <= before.holdSeconds,
    },
    Field: () => null,
  };
}
