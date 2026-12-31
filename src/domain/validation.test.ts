// AC-9: saved records are checked before HYDRATE; a valid GameRecord (with its ActiveTask), HistoryEntry and AppRecord restore as-is.
// AC-10 / A-4: a record that fails validation is `invalid`, a task whose module is not registered is `unknown-module`, a record
// with `v > 1` is `unsupported-version`. The ActiveTask restore rule uses the module guards (data-model.md "ActiveTask"):
// `isChallenge && validate(challenge, settings) && isTaskState`. Recovery keeps the level and drops the task, with a new seed.
import { describe, expect, test } from 'vitest';

import type { AppRecord } from './app-state';
import type { ActiveTask } from './lifecycle';
import type { HistoryEntry } from './persist-ops';
import { makeDoubleModule } from './testing/doubles';
import {
  recoverGameRecord,
  validateAppRecord,
  validateGameRecord,
  validateHistoryEntry,
  type RestoreModules,
} from './validation';

const module = makeDoubleModule(); // id 'plata'; settings { disabled, holdSeconds }
const modules: RestoreModules = { plata: module };
const AT = '2026-12-27T10:00:00.000Z';

function task(overrides: Partial<ActiveTask> = {}): ActiveTask {
  return {
    taskId: 'task-abc',
    moduleId: 'plata',
    level: 2,
    seed: 42,
    generatorVersion: 1,
    challenge: { movements: ['flex'], reps: 4, holdSeconds: 2 },
    taskState: { done: 1 },
    lifecycle: 'paused',
    progress: { done: 1, total: 4 },
    ...overrides,
  };
}

function game(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    v: 1,
    gameId: 'plata',
    level: 2,
    seed: 42,
    generatorVersion: 1,
    activeTask: task(),
    settings: { disabled: [], holdSeconds: 2 },
    updatedAt: AT,
    ...overrides,
  };
}

const historyEntry: HistoryEntry = {
  v: 1,
  id: 'task-xyz',
  gameId: 'pult',
  moduleId: 'check',
  level: 3,
  seed: 7,
  generatorVersion: 1,
  completedAt: AT,
  outcome: 'completed',
};

const appRecord: AppRecord = { v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId: 'plata' };

describe('validateGameRecord', () => {
  test('AC-9: a valid record with a restorable task is accepted unchanged', () => {
    const raw = game();
    expect(validateGameRecord(raw, modules)).toEqual({ ok: true, value: raw });
  });

  test('AC-9: a valid record without a task is accepted without consulting any module', () => {
    const raw = game({ activeTask: null, gameId: 'vantazhnyi' });
    expect(validateGameRecord(raw, {})).toEqual({ ok: true, value: raw });
  });

  test.each([
    ['not an object', 'nope'],
    ['null', null],
    ['v missing', game({ v: undefined })],
    ['v zero', game({ v: 0 })],
    ['unknown gameId', game({ gameId: 'tetris' })],
    ['level 0', game({ level: 0 })],
    ['fractional level', game({ level: 1.5 })],
    ['negative seed', game({ seed: -1 })],
    ['seed above 2^32-1', game({ seed: 2 ** 32 })],
    ['generatorVersion 0', game({ generatorVersion: 0 })],
    ['settings is an array', game({ settings: [] })],
    ['settings missing', game({ settings: undefined })],
    ['activeTask not an object', game({ activeTask: 'x' })],
    ['empty taskId', game({ activeTask: task({ taskId: '' }) })],
    ['task level differs from record level', game({ activeTask: task({ level: 3 }) })],
    ['unknown lifecycle', game({ activeTask: task({ lifecycle: 'running' as never }) })],
    ['progress done > total', game({ activeTask: task({ progress: { done: 5, total: 4 } }) })],
    ['progress total 0', game({ activeTask: task({ progress: { done: 0, total: 0 } }) })],
    ['moduleId not a module id', game({ activeTask: task({ moduleId: 'zzz' as never }) })],
  ])('AC-10: %s → invalid', (_name, raw) => {
    expect(validateGameRecord(raw, modules)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: the challenge fails the module isChallenge guard → invalid', () => {
    const raw = game({ activeTask: task({ challenge: { movements: 'flex' } }) });
    expect(validateGameRecord(raw, modules)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: the challenge needs a movement the saved settings disable (module validate) → invalid', () => {
    const raw = game({ settings: { disabled: ['flex'], holdSeconds: 2 } });
    expect(validateGameRecord(raw, modules)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: the task state fails the module isTaskState guard → invalid', () => {
    const raw = game({ activeTask: task({ taskState: { done: 9 } }) });
    expect(validateGameRecord(raw, modules)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: a guard that throws makes the record invalid instead of crashing', () => {
    const throwing: RestoreModules = {
      plata: {
        ...module,
        isChallenge: () => {
          throw new Error('boom');
        },
      },
    };
    expect(validateGameRecord(game(), throwing)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: a task of a module that is not registered → unknown-module', () => {
    const raw = game({ activeTask: task({ moduleId: 'check' }) });
    expect(validateGameRecord(raw, modules)).toEqual({ ok: false, reason: 'unknown-module' });
  });

  test.each([2, 7])('AC-10: record version v=%i → unsupported-version, whatever its shape', (v) => {
    expect(validateGameRecord({ v, anything: true }, modules)).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
  });
});

describe('recoverGameRecord', () => {
  test('AC-10: recovery keeps the saved level, drops the task and uses the new seed', () => {
    const raw = game({ level: 4, activeTask: task({ level: 4, challenge: 'broken' }) });
    expect(recoverGameRecord(raw, 'plata', 999)).toEqual({
      v: 1,
      gameId: 'plata',
      level: 4,
      seed: 999,
      generatorVersion: 1,
      activeTask: null,
      settings: { disabled: [], holdSeconds: 2 },
    });
  });

  test('AC-10: recovery never lowers the level; an unreadable level falls back to 1', () => {
    expect(recoverGameRecord(game({ level: 12, activeTask: 'x' }), 'plata', 5).level).toBe(12);
    expect(recoverGameRecord(game({ level: 'high' }), 'plata', 5).level).toBe(1);
    expect(recoverGameRecord(null, 'pult', 5)).toEqual({
      v: 1,
      gameId: 'pult',
      level: 1,
      seed: 5,
      generatorVersion: 1,
      activeTask: null,
      settings: {},
    });
  });
});

describe('validateHistoryEntry', () => {
  test('AC-9: a valid entry is accepted unchanged', () => {
    expect(validateHistoryEntry(historyEntry)).toEqual({ ok: true, value: historyEntry });
  });

  test.each([
    ['empty id', { ...historyEntry, id: '' }],
    ['unknown gameId', { ...historyEntry, gameId: 'x' }],
    ['unknown moduleId', { ...historyEntry, moduleId: 'x' }],
    ['level 0', { ...historyEntry, level: 0 }],
    ['outcome other than completed', { ...historyEntry, outcome: 'interrupted' }],
    ['completedAt missing', { ...historyEntry, completedAt: undefined }],
    ['v missing', { ...historyEntry, v: undefined }],
  ])('AC-10: %s → invalid', (_name, raw) => {
    expect(validateHistoryEntry(raw)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: v=2 → unsupported-version', () => {
    expect(validateHistoryEntry({ ...historyEntry, v: 2 })).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
  });
});

describe('validateAppRecord', () => {
  test('AC-9: a valid record is accepted unchanged', () => {
    expect(validateAppRecord(appRecord)).toEqual({ ok: true, value: appRecord });
    const followDevice = { ...appRecord, reducedMotionOverride: true, lastActiveGameId: null };
    expect(validateAppRecord(followDevice)).toEqual({ ok: true, value: followDevice });
  });

  test.each([
    ['wrong key', { ...appRecord, key: 'other' }],
    ['reducedMotionOverride not boolean or null', { ...appRecord, reducedMotionOverride: 'yes' }],
    ['unknown lastActiveGameId', { ...appRecord, lastActiveGameId: 'x' }],
  ])('AC-10: %s → invalid', (_name, raw) => {
    expect(validateAppRecord(raw)).toEqual({ ok: false, reason: 'invalid' });
  });

  test('AC-10: v=3 → unsupported-version', () => {
    expect(validateAppRecord({ ...appRecord, v: 3 })).toEqual({ ok: false, reason: 'unsupported-version' });
  });
});
