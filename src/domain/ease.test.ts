// AC-4 (FR-11): the frame's ease acceptance rule (contracts/game-module.md "Rule: easing is never harder", rules 1–4).
// A rejected `ease.apply` result changes nothing (same state object, no write) and yields the `[rehab] ease rejected` log line.
import { describe, expect, test } from 'vitest';

import { acceptEase, type EaseTarget } from './ease';
import {
  FLEX,
  makeDoubleModule,
  type DoubleModule,
  type DoubleSettings,
  type Violation,
} from './testing/doubles';

const target = (settings: DoubleSettings, level = 3): EaseTarget<DoubleSettings> => ({
  gameId: 'pult',
  level,
  seed: 42,
  settings,
});

describe('acceptEase', () => {
  test('AC-4: accepts a compliant result and returns the eased level and settings', () => {
    const before = target({ disabled: [FLEX], holdSeconds: 2 });
    const outcome = acceptEase(makeDoubleModule(), before);
    expect(outcome.accepted).toBe(true);
    expect(outcome.changed).toBe(true);
    expect(outcome.target).not.toBe(before);
    expect(outcome.target).toEqual({ ...before, level: 2 });
    expect(outcome.log).toBeUndefined();
  });

  const rejections: readonly { violation: Violation; settings: DoubleSettings; reason: string }[] = [
    { violation: 'ease-raises-level', settings: { disabled: [], holdSeconds: 2 }, reason: 'level' },
    {
      violation: 'ease-reenables-movement',
      settings: { disabled: [FLEX], holdSeconds: 2 },
      reason: 'movements',
    },
    { violation: 'ease-harder-settings', settings: { disabled: [], holdSeconds: 2 }, reason: 'harder' },
    { violation: 'ease-raises-total', settings: { disabled: [], holdSeconds: 2 }, reason: 'total' },
  ];

  test.each(rejections)(
    'AC-4: rejects $violation (rule "$reason"): same state object, no write, logged',
    ({ violation, settings, reason }) => {
      const before = target(settings);
      const snapshot = structuredClone(before);
      const outcome = acceptEase(makeDoubleModule(violation), before);
      expect(outcome.accepted).toBe(false);
      expect(outcome.changed).toBe(false);
      expect(outcome.target).toBe(before);
      expect(before).toEqual(snapshot);
      expect(outcome.reason).toBe(reason);
      expect(outcome.log).toBe('[rehab] ease rejected pult');
    },
  );

  test('AC-4: rejects a level below 1 even when it is lower than the current level', () => {
    const base = makeDoubleModule();
    const ease = base.ease;
    if (ease === undefined) throw new Error('double must have ease');
    const module = {
      ...base,
      ease: { ...ease, apply: (_l: number, s: DoubleSettings) => ({ level: 0, settings: s }) },
    };
    const before = target({ disabled: [], holdSeconds: 2 });
    const outcome = acceptEase(module, before);
    expect(outcome).toMatchObject({ accepted: false, changed: false, reason: 'level' });
    expect(outcome.target).toBe(before);
  });

  test('AC-4: rejects settings that fail isSettings (no permitted movement left)', () => {
    const base = makeDoubleModule();
    const ease = base.ease;
    if (ease === undefined) throw new Error('double must have ease');
    const module = {
      ...base,
      ease: {
        ...ease,
        apply: (l: number, s: DoubleSettings) => ({
          level: l,
          settings: { ...s, disabled: ['flex', 'spread'] },
        }),
      },
    };
    const before = target({ disabled: [FLEX], holdSeconds: 2 });
    const outcome = acceptEase(module, before);
    expect(outcome).toMatchObject({ accepted: false, changed: false, reason: 'settings' });
    expect(outcome.target).toBe(before);
  });

  test('AC-4: a module without ease, or with ease unavailable, changes nothing', () => {
    const base = makeDoubleModule();
    const withoutEase: DoubleModule = { ...base };
    delete (withoutEase as { ease?: unknown }).ease;
    const before = target({ disabled: [], holdSeconds: 1 }, 1);
    const none = acceptEase(withoutEase, before);
    expect(none).toMatchObject({ accepted: false, changed: false, reason: 'unavailable' });
    expect(none.target).toBe(before);
    const unavailable = acceptEase(base, before);
    expect(unavailable).toMatchObject({ accepted: false, changed: false, reason: 'unavailable' });
    expect(unavailable.target).toBe(before);
  });
});
