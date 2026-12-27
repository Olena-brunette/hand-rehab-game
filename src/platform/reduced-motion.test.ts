// AC-11, AC-13: reduced motion follows the device preference by default; an in-app override wins when set (data-model.md
// "Derived values" → effective reduced motion = `reducedMotionOverride ?? matchMedia('(prefers-reduced-motion: reduce)').matches`).
// The override lives in the persisted `AppRecord`: `SET_REDUCED_MOTION` changes it, the change becomes a `putApp` op, and the
// saved record restores after a reload. The effective value is mirrored to `<html data-reduced-motion="true|false">` (plan "UI").
import { describe, expect, test } from 'vitest';

import { appReducer, initialAppState, type AppState } from '../domain/app-state';
import { derivePersistOps } from '../domain/persist-ops';
import { makeDoubleModule } from '../domain/testing/doubles';
import {
  REDUCED_MOTION_QUERY,
  applyReducedMotion,
  deviceReducedMotion,
  effectiveReducedMotion,
  subscribeDeviceReducedMotion,
  type MediaSource,
} from './reduced-motion';
import { createMemoryStore } from './storage/memory-store';
import { createRepository } from './storage/repository';

const AT = '2026-12-27T10:00:00.000Z';

/** A `matchMedia` double whose `matches` can be flipped; `change` listeners are tracked. */
function fakeMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<(event: { matches: boolean }) => void>();
  const queries: string[] = [];
  const source: MediaSource = {
    matchMedia(query) {
      queries.push(query);
      return {
        get matches() {
          return matches;
        },
        addEventListener(_type, listener) {
          listeners.add(listener);
        },
        removeEventListener(_type, listener) {
          listeners.delete(listener);
        },
      };
    },
  };
  return {
    source,
    queries,
    listeners,
    set(next: boolean) {
      matches = next;
      for (const listener of [...listeners]) listener({ matches: next });
    },
  };
}

describe('effectiveReducedMotion', () => {
  test.each<[boolean | null, boolean, boolean]>([
    [null, true, true],
    [null, false, false],
    [true, false, true],
    [true, true, true],
    [false, true, false],
    [false, false, false],
  ])('AC-11: override %s, device reduce %s → %s', (override, device, expected) => {
    expect(effectiveReducedMotion(override, device)).toBe(expected);
  });
});

describe('device preference', () => {
  test('AC-11: reads the prefers-reduced-motion media query', () => {
    const media = fakeMedia(true);
    expect(deviceReducedMotion(media.source)).toBe(true);
    expect(media.queries).toEqual([REDUCED_MOTION_QUERY]);
    expect(REDUCED_MOTION_QUERY).toBe('(prefers-reduced-motion: reduce)');
    expect(deviceReducedMotion(fakeMedia(false).source)).toBe(false);
  });

  test('AC-11: without matchMedia the device preference is "no reduce"', () => {
    expect(deviceReducedMotion({})).toBe(false);
  });

  test('AC-11: a change of the device setting is reported; the disposer stops it', () => {
    const media = fakeMedia(false);
    const seen: boolean[] = [];
    const dispose = subscribeDeviceReducedMotion(media.source, (reduce) => {
      seen.push(reduce);
    });
    media.set(true);
    media.set(false);
    dispose();
    media.set(true);
    expect(seen).toEqual([true, false]);
    expect(media.listeners.size).toBe(0);
  });

  test('AC-11: subscribing without matchMedia is a no-op', () => {
    expect(() => {
      subscribeDeviceReducedMotion({}, () => undefined)();
    }).not.toThrow();
  });
});

describe('applyReducedMotion', () => {
  test('AC-13: the effective value is mirrored to data-reduced-motion on the root element', () => {
    const attributes = new Map<string, string>();
    const root = {
      setAttribute(name: string, value: string) {
        attributes.set(name, value);
      },
    };
    applyReducedMotion(root, true);
    expect(attributes.get('data-reduced-motion')).toBe('true');
    applyReducedMotion(root, false);
    expect(attributes.get('data-reduced-motion')).toBe('false');
  });
});

describe('override persisted in AppRecord', () => {
  const modules = {};

  test('AC-11: the default AppRecord follows the device (override null)', () => {
    expect(initialAppState().app.reducedMotionOverride).toBeNull();
  });

  test.each<[boolean | null]>([[true], [false]])(
    'AC-11: SET_REDUCED_MOTION %s sets the override and yields one putApp op',
    (override) => {
      const before = initialAppState();
      const after = appReducer(before, { type: 'SET_REDUCED_MOTION', override }, modules);
      expect(after.app).toEqual({ ...before.app, reducedMotionOverride: override });
      expect(derivePersistOps(before, after, AT)).toEqual([{ type: 'putApp', record: after.app }]);
    },
  );

  test('AC-11: setting the same override again is rejected and writes nothing', () => {
    const before = appReducer(initialAppState(), { type: 'SET_REDUCED_MOTION', override: true }, modules);
    const after = appReducer(before, { type: 'SET_REDUCED_MOTION', override: true }, modules);
    expect(after).toBe(before);
    expect(derivePersistOps(before, after, AT)).toEqual([]);
  });

  test('AC-11: SET_REDUCED_MOTION null returns to following the device', () => {
    const set = appReducer(initialAppState(), { type: 'SET_REDUCED_MOTION', override: false }, modules);
    const cleared = appReducer(set, { type: 'SET_REDUCED_MOTION', override: null }, modules);
    expect(cleared.app.reducedMotionOverride).toBeNull();
    expect(derivePersistOps(set, cleared, AT)).toEqual([{ type: 'putApp', record: cleared.app }]);
  });

  test('AC-11: the saved override restores after a reload', async () => {
    const store = createMemoryStore();
    const before: AppState = initialAppState();
    const after = appReducer(before, { type: 'SET_REDUCED_MOTION', override: false }, modules);
    const repo = createRepository(store);
    repo.enqueue(derivePersistOps(before, after, AT));
    await repo.whenIdle();

    const reloaded = createRepository(store);
    const restored = await reloaded.restore({
      modules: { plata: makeDoubleModule() },
      newSeed: () => 1,
      notify: () => undefined,
    });
    await restored.recovery;
    expect(restored.app).toEqual(after.app);
    expect(restored.app?.reducedMotionOverride).toBe(false);
  });
});
