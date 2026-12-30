// AC-1: every user-visible string comes from one shared Ukrainian dictionary, with no untranslated or placeholder text.
// Dictionary shape per ADR 0007: `uk` is a const object; a value is a string or a plural form object
// ({ one, few, many, other }); `MessageKey = keyof typeof uk`; `t(key, params?)` interpolates `{name}` params.
import { describe, expect, test } from 'vitest';

import { t } from './t';
import { uk, type MessageKey } from './uk';

const PLACEHOLDER = /\{(\w+)\}/g;
const FORBIDDEN = [
  /TODO/i,
  /FIXME/i,
  /lorem/i,
  /ipsum/i,
  /\{\{/,
  /\}\}/,
  /undefined/i,
  /\bnull\b/i,
  /\bNaN\b/,
];
const CYRILLIC = /[Ѐ-ӿ]/;
const LATIN = /[A-Za-z]/;
// Letters used in Russian but not in Ukrainian: a sign of untranslated (non-Ukrainian) text.
const NON_UKRAINIAN_CYRILLIC = /[ЫыЭэЪъЁё]/;

const keys = Object.keys(uk) as MessageKey[];

/** Every leaf string of a dictionary entry: the value itself, or each plural form. */
function leaves(key: MessageKey): { path: string; text: unknown }[] {
  const value: unknown = uk[key];
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).map(([form, text]) => ({ path: `${key}.${form}`, text: text as unknown }));
  }
  return [{ path: key, text: value }];
}

const allLeaves = keys.flatMap(leaves);

/** Words of the text with `{param}` placeholders removed, split on anything that is not a letter or apostrophe. */
function words(text: string): string[] {
  return text
    .replace(PLACEHOLDER, ' ')
    .split(/[^\p{L}'’ʼ]+/u)
    .filter((w) => w.length > 0);
}

describe('i18n dictionary (uk)', () => {
  test('AC-1: the dictionary is not empty', () => {
    expect(keys.length).toBeGreaterThan(0);
  });

  test('AC-1: every value is a non-empty, non-blank string', () => {
    for (const { path, text } of allLeaves) {
      expect(typeof text, `AC-1: ${path} must be a string`).toBe('string');
      expect(String(text).trim().length, `AC-1: ${path} must not be blank`).toBeGreaterThan(0);
    }
  });

  test('AC-1: no value contains placeholder text (TODO, lorem, {{, undefined, null, NaN)', () => {
    for (const { path, text } of allLeaves) {
      for (const pattern of FORBIDDEN) {
        expect(String(text), `AC-1: ${path} contains placeholder ${String(pattern)}`).not.toMatch(pattern);
      }
    }
  });

  test('AC-1: every value is Ukrainian text (has Cyrillic, no Latin-only or mixed-script words, no Russian letters)', () => {
    for (const { path, text } of allLeaves) {
      const s = String(text);
      expect(s, `AC-1: ${path} has no Cyrillic text`).toMatch(CYRILLIC);
      expect(s, `AC-1: ${path} has letters not used in Ukrainian`).not.toMatch(NON_UKRAINIAN_CYRILLIC);
      for (const word of words(s)) {
        expect(LATIN.test(word), `AC-1: ${path} contains a Latin word "${word}"`).toBe(false);
      }
    }
  });

  test('AC-1: the dictionary holds the station title «Космічна майстерня»', () => {
    const values = allLeaves.map(({ text }) => text);
    expect(values).toContain('Космічна майстерня');
  });

  test('AC-4: the start and continue lines name their button exactly as it is labelled (T-917)', () => {
    expect(uk['frame.startHint']).toContain(`«${uk['frame.start']}»`);
    expect(uk['frame.continueHint']).toContain(`«${uk['frame.continue']}»`);
  });
});

describe('t()', () => {
  test('AC-1: t(key) returns the dictionary text for a plain key', () => {
    const plain = keys.find((k) => typeof uk[k] === 'string' && !uk[k].includes('{'));
    expect(plain, 'AC-1: the dictionary has at least one plain key').toBeDefined();
    const key = plain as MessageKey;
    expect(t(key)).toBe(uk[key]);
  });

  test('AC-1: t() resolves params in the frame progress label (e.g. «Крок {done} з {total}»)', () => {
    const progress = keys.find(
      (k) => typeof uk[k] === 'string' && uk[k].includes('{done}') && uk[k].includes('{total}'),
    );
    expect(progress, 'AC-1: the dictionary has a progress label with {done} and {total}').toBeDefined();
    const text = t(progress as MessageKey, { done: 2, total: 3 });
    expect(text).toContain('2');
    expect(text).toContain('3');
    expect(text).not.toMatch(/\{\w+\}/);
    expect(text).toBe((uk[progress as MessageKey] as string).replace('{done}', '2').replace('{total}', '3'));
  });

  test('AC-1: t() leaves no unresolved {param} in any string key when all its params are given', () => {
    for (const key of keys) {
      const value: unknown = uk[key];
      if (typeof value !== 'string') continue;
      const names = [...value.matchAll(PLACEHOLDER)].map((m) => m[1] ?? '');
      if (names.length === 0) continue;
      const params = Object.fromEntries(names.map((n, i) => [n, i + 1]));
      const text = t(key, params);
      expect(text, `AC-1: ${key} keeps an unresolved param`).not.toMatch(/\{\w+\}/);
      expect(text, `AC-1: ${key} rendered "undefined"`).not.toMatch(/undefined|NaN/);
    }
  });

  test('AC-1: an unknown key is a compile-time type error (checked by npm run typecheck)', () => {
    // @ts-expect-error AC-1: keys outside the dictionary must not compile.
    const unknownKey = () => t('__no_such_key__');
    // @ts-expect-error AC-1: an arbitrary string is not a MessageKey.
    const widenedKey = (s: string) => t(s);
    expect(typeof unknownKey).toBe('function');
    expect(typeof widenedKey).toBe('function');
  });
});
