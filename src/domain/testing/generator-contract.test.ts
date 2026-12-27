// AC-4 (FR-11): the shared contract helpers are themselves proven against test doubles
// (contracts/game-module.md "Shared contract tests"): a compliant double passes, each violating double makes its helper fail.
import { describe, expect, test } from 'vitest';

import { FLEX, SPREAD, makeDoubleModule, type DoubleSettings, type Violation } from './doubles';
import { assertEaseContract, assertGeneratorContract } from './generator-contract';

const settingsSamples: readonly DoubleSettings[] = [
  { disabled: [], holdSeconds: 2 },
  { disabled: [FLEX], holdSeconds: 2 },
  { disabled: [SPREAD], holdSeconds: 3 },
];
const options = { seeds: 1000, levels: [1, 2, 10, 100], settingsSamples };

describe('assertGeneratorContract', () => {
  test('AC-4: passes on a compliant module with two movements and movement-disabling settings samples', () => {
    expect(() => {
      assertGeneratorContract(makeDoubleModule(), options);
    }).not.toThrow();
  });

  test('AC-4: fails when the generator produces a disabled movement', () => {
    expect(() => {
      assertGeneratorContract(makeDoubleModule('generates-disabled'), options);
    }).toThrow(/generated a disabled movement/);
  });

  test('AC-4: fails when the bounded-retry fallback template uses a disabled movement', () => {
    expect(() => {
      assertGeneratorContract(makeDoubleModule('fallback-disabled'), options);
    }).toThrow(/generated a disabled movement/);
  });

  test('AC-4: always checks the module defaults, even with no samples given', () => {
    expect(() => {
      assertGeneratorContract(makeDoubleModule(), { ...options, settingsSamples: [] });
    }).not.toThrow();
  });
});

describe('assertEaseContract', () => {
  test('AC-4: passes on a compliant ease hook', () => {
    expect(() => {
      assertEaseContract(makeDoubleModule(), options);
    }).not.toThrow();
  });

  const violations: readonly { violation: Violation; message: RegExp }[] = [
    { violation: 'ease-raises-level', message: /ease must keep 1 <= level/ },
    { violation: 'ease-harder-settings', message: /ease returned harder settings/ },
    { violation: 'ease-reenables-movement', message: /ease must not re-enable a disabled movement/ },
    { violation: 'ease-raises-total', message: /ease must not raise the task total/ },
  ];

  test.each(violations)('AC-4: fails when $violation', ({ violation, message }) => {
    expect(() => {
      assertEaseContract(makeDoubleModule(violation), options);
    }).toThrow(message);
  });

  test('AC-4: is a no-op for a module without ease', () => {
    const withoutEase = { ...makeDoubleModule('ease-raises-level') };
    delete withoutEase.ease;
    expect(() => {
      assertEaseContract(withoutEase, options);
    }).not.toThrow();
  });
});
