# ADR 0007: UI strings — typed TypeScript dictionary with a tiny `t()`; no i18n framework

- Status: proposed
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
UI in Ukrainian, strings in a dictionary so English can be added later, "without an unnecessary localisation process"
(src: SW#2; specs/constitution.md IV). AC-1: every user-visible string comes from a single shared dictionary, no placeholders.

## Options considered
1. **`src/i18n/uk.ts`: `export const uk = { … } as const`** + `type MessageKey = keyof typeof uk` + `t(key, params?)` with `{name}` interpolation;
   EN later as `en.ts` typed `Record<MessageKey, string>` — zero deps, compile-time key checking.
2. **i18next / react-intl / Lingui** — plural rules, ICU, extraction; heavy and unnecessary for one language now.
3. JSON files — no compile-time key checking without codegen.

## Decision
Option 1. Plurals (Ukrainian has one/few/many) via `Intl.PluralRules('uk')` inside `t()` when a key has `{ one, few, many, other }` forms.
Lint forbids JSX text and literal `aria-label/title/alt/placeholder` outside the dictionary (ADR 0004). A unit test asserts every value is a
non-empty string free of `TODO`, `lorem`, `{{`, and of Latin-only words; the e2e "no placeholder" check scans rendered text.

## Consequences
- Adding EN = one file + a language switch; keys stay stable.
- Dates use `Intl.DateTimeFormat('uk-UA')` (no library).
