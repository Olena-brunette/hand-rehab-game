// AC-4, AC-14 (A-1): the test-only check module honours the GameModule contract (contracts/game-module.md "Check module").
// Three `step` actions complete the task; progress is `done/3`; no movements, no ease, no skip.
import { describe, expect, test } from 'vitest';

import type { InputEvent } from '../../domain/game-module';
import { assertGeneratorContract } from '../../domain/testing/generator-contract';
import { checkModule, type CheckChallenge, type CheckTaskState } from './index';

const STEP: InputEvent = { type: 'action', name: 'step' };

function newTask(seed = 1234): { challenge: CheckChallenge; state: CheckTaskState } {
  const challenge = checkModule.generate('plata', 1, seed, checkModule.defaultSettings, 1);
  return { challenge, state: checkModule.initialTaskState(challenge) };
}

describe('checkModule', () => {
  test('AC-4: passes the shared generator contract (1000 seeds, levels 1, 2, 10, 100)', () => {
    expect(() => {
      assertGeneratorContract(checkModule, {
        seeds: 1000,
        levels: [1, 2, 10, 100],
        settingsSamples: [{}],
      });
    }).not.toThrow();
  });

  test('AC-14: is the test-only check module with generator version 1 and dictionary texts', () => {
    expect(checkModule.id).toBe('check');
    expect(checkModule.generatorVersion).toBe(1);
    expect(checkModule.nameKey).toEqual({ key: 'check.name' });
    const { challenge, state } = newTask();
    expect(checkModule.taskText(challenge, state)).toEqual({ key: 'check.task' });
  });

  test('AC-4: the challenge is three steps with variant = seed % 1000', () => {
    expect(newTask(1234).challenge).toEqual({ steps: 3, variant: 234 });
    expect(newTask(7).challenge).toEqual({ steps: 3, variant: 7 });
  });

  test('AC-4: three step inputs complete the task with progress done/3', () => {
    const task = newTask();
    const { challenge } = task;
    let { state } = task;
    expect(checkModule.progress(challenge, state)).toEqual({ done: 0, total: 3 });
    expect(checkModule.isComplete(challenge, state)).toBe(false);
    for (const done of [1, 2, 3]) {
      state = checkModule.reduce(challenge, state, STEP);
      expect(checkModule.progress(challenge, state)).toEqual({ done, total: 3 });
      expect(checkModule.isComplete(challenge, state)).toBe(done === 3);
    }
    expect(checkModule.isTaskState(state, challenge)).toBe(true);
    expect(checkModule.reduce(challenge, state, STEP)).toBe(state);
  });

  test('AC-4: inputs that do not apply return the same state object', () => {
    const { challenge, state } = newTask();
    const ignored: InputEvent[] = [
      { type: 'action', name: 'rep' },
      { type: 'tracking', status: 'lost' },
      { type: 'tracking', status: 'ok' },
    ];
    for (const input of ignored) expect(checkModule.reduce(challenge, state, input)).toBe(state);
  });

  test('AC-4: has no movements, no ease and no skip', () => {
    const { challenge } = newTask();
    expect(checkModule.movementsOf(challenge)).toEqual([]);
    expect(checkModule.disabledMovements(checkModule.defaultSettings).size).toBe(0);
    expect(checkModule.ease).toBeUndefined();
    expect(checkModule.skip).toBeUndefined();
  });

  test('AC-4: runtime guards reject malformed persisted JSON', () => {
    const { challenge } = newTask();
    for (const bad of [
      null,
      3,
      {},
      { steps: 4, variant: 1 },
      { steps: 3, variant: 1000 },
      { steps: 3, variant: -1 },
    ])
      expect(checkModule.isChallenge(bad)).toBe(false);
    for (const bad of [null, {}, { done: -1 }, { done: 4 }, { done: 1.5 }])
      expect(checkModule.isTaskState(bad, challenge)).toBe(false);
    expect(checkModule.isSettings({})).toBe(true);
    expect(checkModule.isSettings(null)).toBe(false);
  });

  test('AC-4: provides a Field component', () => {
    expect(typeof checkModule.Field).toBe('function');
  });
});
