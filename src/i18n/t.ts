// Typed lookup of interface texts with `{name}` interpolation and Ukrainian plurals (AC-1, ADR 0007).
import { uk, type Message, type MessageKey, type PluralForms } from './uk';

export type MessageParams = Readonly<Record<string, string | number>>;

const PARAM = /\{(\w+)\}/g;
const pluralRules = new Intl.PluralRules('uk');

function pluralForm(forms: PluralForms, count: number): string {
  const category = pluralRules.select(count);
  switch (category) {
    case 'one':
    case 'few':
    case 'many':
      return forms[category];
    default:
      return forms.other;
  }
}

/** Returns the Ukrainian text for `key`; plural keys pick their form by `params.count`. Unknown params stay as written. */
export function t(key: MessageKey, params?: MessageParams): string {
  const value: Message = uk[key];
  const count = params?.count;
  const template =
    typeof value === 'string' ? value : pluralForm(value, typeof count === 'number' ? count : 0);
  if (params === undefined) return template;
  return template.replace(PARAM, (whole, name: string) => {
    const param = params[name];
    return param === undefined ? whole : String(param);
  });
}
