// Validators for saved records (data-model.md "Stores (schema v1)", "ActiveTask"; A-4, AC-9, AC-10). Pure: every check reads the
// raw value only. A record with `v > 1` is `unsupported-version` whatever its shape; a task of a module that is not registered is
// `unknown-module`; anything else that does not match the schema, or fails the module guards of the ActiveTask restore rule
// (`isChallenge && validate(challenge, settings) && isTaskState`), is `invalid`. `recoverGameRecord` builds the in-memory
// replacement used by safe recovery: same level (never lowered), no task, a new seed.
import type { AppRecord } from './app-state';
import { GAME_IDS, type GameId, type LifecycleState, type ModuleId, type Seed } from './ids';
import type { GameRecord } from './lifecycle';
import type { HistoryEntry } from './persist-ops';

export type InvalidReason = 'invalid' | 'unsupported-version' | 'unknown-module';

export type Validated<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: InvalidReason };

/** The module guards the restore rule needs; any `GameModule` satisfies it. */
export interface RestoreGuards {
  readonly defaultSettings: unknown;
  isSettings(x: unknown): boolean;
  isChallenge(x: unknown): boolean;
  validate(challenge: unknown, settings: unknown): boolean;
  isTaskState(x: unknown, challenge: unknown): boolean;
}

/** Modules registered in the current mode, keyed by module id. */
export type RestoreModules = Readonly<Partial<Record<ModuleId, RestoreGuards>>>;

const MAX_SEED = 2 ** 32 - 1;
const LIFECYCLES: readonly LifecycleState[] = ['ready', 'active', 'paused', 'completed', 'interrupted'];
const MODULE_IDS: readonly string[] = [...GAME_IDS, 'check'];

type Fields = Readonly<Record<string, unknown>>;

function isObject(x: unknown): x is Fields {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

const isInt = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const isNonEmptyString = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isGameId = (x: unknown): x is GameId =>
  typeof x === 'string' && (GAME_IDS as readonly string[]).includes(x);
const isModuleId = (x: unknown): x is ModuleId => typeof x === 'string' && MODULE_IDS.includes(x);
const isSeed = (x: unknown): x is Seed => isInt(x, 0, MAX_SEED);

const INVALID = { ok: false, reason: 'invalid' } as const;
const UNSUPPORTED = { ok: false, reason: 'unsupported-version' } as const;

/** `'ok'` for v1, `'unsupported'` for a newer integer version, else `'invalid'`. */
function versionOf(raw: unknown): 'ok' | 'unsupported' | 'invalid' {
  if (!isObject(raw)) return 'invalid';
  const v = raw['v'];
  if (v === 1) return 'ok';
  return isInt(v, 2) ? 'unsupported' : 'invalid';
}

function isProgress(x: unknown): boolean {
  if (!isObject(x)) return false;
  const { done, total } = x;
  return isInt(done, 0) && isInt(total, 1) && done <= total;
}

/** The ActiveTask restore rule; the guards of a module may throw, which counts as a failed check. */
function taskVerdict(task: unknown, record: Fields, modules: RestoreModules): 'ok' | InvalidReason {
  if (!isObject(task)) return 'invalid';
  const structural =
    isNonEmptyString(task['taskId']) &&
    isModuleId(task['moduleId']) &&
    task['level'] === record['level'] &&
    isSeed(task['seed']) &&
    isInt(task['generatorVersion'], 1) &&
    LIFECYCLES.includes(task['lifecycle'] as LifecycleState) &&
    isProgress(task['progress']);
  if (!structural) return 'invalid';
  const module = modules[task['moduleId'] as ModuleId];
  if (module === undefined) return 'unknown-module';
  try {
    const settings = module.isSettings(record['settings']) ? record['settings'] : module.defaultSettings;
    const challenge = task['challenge'];
    const restorable =
      module.isChallenge(challenge) &&
      module.validate(challenge, settings) &&
      module.isTaskState(task['taskState'], challenge);
    return restorable ? 'ok' : 'invalid';
  } catch {
    return 'invalid';
  }
}

export function validateGameRecord(raw: unknown, modules: RestoreModules): Validated<GameRecord> {
  const version = versionOf(raw);
  if (version === 'unsupported') return UNSUPPORTED;
  if (version === 'invalid' || !isObject(raw)) return INVALID;
  const structural =
    isGameId(raw['gameId']) &&
    isInt(raw['level'], 1) &&
    isSeed(raw['seed']) &&
    isInt(raw['generatorVersion'], 1) &&
    isObject(raw['settings']) &&
    (raw['updatedAt'] === undefined || typeof raw['updatedAt'] === 'string');
  if (!structural) return INVALID;
  if (raw['activeTask'] !== null) {
    const verdict = taskVerdict(raw['activeTask'], raw, modules);
    if (verdict !== 'ok') return { ok: false, reason: verdict };
  }
  return { ok: true, value: raw as unknown as GameRecord };
}

export function validateHistoryEntry(raw: unknown): Validated<HistoryEntry> {
  const version = versionOf(raw);
  if (version === 'unsupported') return UNSUPPORTED;
  if (version === 'invalid' || !isObject(raw)) return INVALID;
  const valid =
    isNonEmptyString(raw['id']) &&
    isGameId(raw['gameId']) &&
    isModuleId(raw['moduleId']) &&
    isInt(raw['level'], 1) &&
    isSeed(raw['seed']) &&
    isInt(raw['generatorVersion'], 1) &&
    typeof raw['completedAt'] === 'string' &&
    raw['outcome'] === 'completed';
  return valid ? { ok: true, value: raw as unknown as HistoryEntry } : INVALID;
}

export function validateAppRecord(raw: unknown): Validated<AppRecord> {
  const version = versionOf(raw);
  if (version === 'unsupported') return UNSUPPORTED;
  if (version === 'invalid' || !isObject(raw)) return INVALID;
  const override = raw['reducedMotionOverride'];
  const last = raw['lastActiveGameId'];
  const valid =
    raw['key'] === 'app' &&
    (override === null || typeof override === 'boolean') &&
    (last === null || isGameId(last));
  return valid ? { ok: true, value: raw as unknown as AppRecord } : INVALID;
}

/**
 * The in-memory replacement for a record that failed validation (data-model.md "Restore rule"): the saved level is kept when it
 * is readable (recovery never lowers it), the task is dropped so the next OPEN generates a new one of that level with `seed`.
 */
export function recoverGameRecord(raw: unknown, gameId: GameId, seed: Seed): GameRecord {
  const fields = isObject(raw) ? raw : {};
  const level = fields['level'];
  const generatorVersion = fields['generatorVersion'];
  const settings = fields['settings'];
  return {
    v: 1,
    gameId,
    level: isInt(level, 1) ? level : 1,
    seed,
    generatorVersion: isInt(generatorVersion, 1) ? generatorVersion : 1,
    activeTask: null,
    settings: isObject(settings) ? settings : {},
  };
}
