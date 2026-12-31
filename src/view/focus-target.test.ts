// AC-17: focus restore after a dialog or the reminder closes (contracts/game-module.md "Focus restore").
// Order: (1) the opener if connected, visible and enabled; (2) the first usable control of the field slot, or «Продовжити» on the
// pause screen; (3) the screen h1. Pure: candidates are described by plain facts, no DOM.
import { describe, expect, test } from 'vitest';

import { pickRestoreTarget, type FocusCandidate } from './focus-target';

interface Fake extends FocusCandidate {
  readonly id: string;
}

const usable = (id: string): Fake => ({ id, connected: true, visible: true, enabled: true });
const heading = usable('h1');

describe('pickRestoreTarget', () => {
  test('AC-17: returns the opener when it is connected, visible and enabled', () => {
    const opener = usable('reset');
    const target = pickRestoreTarget({ opener, fieldControls: [usable('step')], heading });
    expect(target).toBe(opener);
  });

  const unusableOpeners: readonly { why: string; opener: Fake }[] = [
    { why: 'disconnected', opener: { ...usable('start'), connected: false } },
    { why: 'hidden', opener: { ...usable('start'), visible: false } },
    { why: 'disabled', opener: { ...usable('start'), enabled: false } },
  ];

  for (const { why, opener } of unusableOpeners) {
    test(`AC-17: falls back to the first field control when the opener is ${why}`, () => {
      const step = usable('step');
      const target = pickRestoreTarget({ opener, fieldControls: [step, usable('other')], heading });
      expect(target).toBe(step);
    });
  }

  test('AC-17: falls back to the first field control when there is no opener', () => {
    const step = usable('step');
    expect(pickRestoreTarget({ opener: null, fieldControls: [step], heading })).toBe(step);
  });

  test('AC-17: skips unusable field controls and takes the first usable one', () => {
    const second = usable('second');
    const target = pickRestoreTarget({
      opener: { ...usable('start'), connected: false },
      fieldControls: [
        { ...usable('first'), enabled: false },
        { ...usable('hidden'), visible: false },
        second,
      ],
      heading,
    });
    expect(target).toBe(second);
  });

  test('AC-17: on the pause screen the reminder opened by pause returns focus to «Продовжити»', () => {
    const resume = usable('resume');
    const target = pickRestoreTarget({
      opener: { ...usable('pause'), connected: false },
      fieldControls: [resume, usable('back'), usable('reset')],
      heading,
    });
    expect(target).toBe(resume);
  });

  test('AC-17: falls back to the screen h1 when neither the opener nor any field control is usable', () => {
    const target = pickRestoreTarget({
      opener: { ...usable('start'), connected: false },
      fieldControls: [{ ...usable('step'), enabled: false }],
      heading,
    });
    expect(target).toBe(heading);
  });

  test('AC-17: falls back to the screen h1 when there is no opener and the field slot is empty', () => {
    expect(pickRestoreTarget({ opener: null, fieldControls: [], heading })).toBe(heading);
  });

  test('AC-17: returns null only when there is no usable candidate at all', () => {
    expect(pickRestoreTarget({ opener: null, fieldControls: [], heading: null })).toBeNull();
    expect(
      pickRestoreTarget({ opener: null, fieldControls: [], heading: { ...heading, connected: false } }),
    ).toBeNull();
  });
});
