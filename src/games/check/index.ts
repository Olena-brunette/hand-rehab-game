// The test-only check module (A-1, AC-4, AC-14; contracts/game-module.md "Check module").
// Registered only in test mode: three `step` actions complete it. No movements, no ease, no skip.
import type { GameModule, InputEvent, Progress } from '../../domain/game-module';
import type { MovementId } from '../../domain/ids';
import { CheckField } from './CheckField';

const STEPS = 3;
const VARIANTS = 1000;

export interface CheckChallenge {
  readonly steps: typeof STEPS;
  readonly variant: number;
}

export interface CheckTaskState {
  readonly done: number;
}

/** The check module has no settings. */
export type CheckSettings = Readonly<Record<string, never>>;

export type CheckModule = GameModule<CheckChallenge, CheckTaskState, CheckSettings>;

const NO_MOVEMENTS: ReadonlySet<MovementId> = new Set();

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function isChallenge(x: unknown): x is CheckChallenge {
  if (!isRecord(x)) return false;
  const variant = x['variant'];
  return (
    x['steps'] === STEPS &&
    typeof variant === 'number' &&
    Number.isInteger(variant) &&
    variant >= 0 &&
    variant < VARIANTS
  );
}

function isTaskState(x: unknown, challenge: CheckChallenge): x is CheckTaskState {
  if (!isRecord(x)) return false;
  const done = x['done'];
  return typeof done === 'number' && Number.isInteger(done) && done >= 0 && done <= challenge.steps;
}

function isStep(input: InputEvent): boolean {
  return input.type === 'action' && input.name === 'step';
}

export const checkModule: CheckModule = {
  id: 'check',
  generatorVersion: 1,
  nameKey: { key: 'check.name' },
  generate: (_gameId, _level, seed) => ({ steps: STEPS, variant: seed % VARIANTS }),
  validate: (challenge) => isChallenge(challenge),
  movementsOf: () => [],
  disabledMovements: () => NO_MOVEMENTS,
  isChallenge,
  isTaskState,
  initialTaskState: () => ({ done: 0 }),
  reduce: (challenge, state, input) =>
    isStep(input) && state.done < challenge.steps ? { done: state.done + 1 } : state,
  progress: (challenge, state): Progress => ({ done: state.done, total: challenge.steps }),
  isComplete: (challenge, state) => state.done >= challenge.steps,
  taskText: () => ({ key: 'check.task' }),
  defaultSettings: {},
  isSettings: (x): x is CheckSettings => isRecord(x),
  Field: CheckField,
};
