// AC-1 guard (T-901, verification a1): every user-visible string comes from the shared dictionary `src/i18n/uk.ts`, so no
// interface text may be written anywhere else: not in `index.html` (the tab title included), and not as a string literal,
// template or JSX text in the app sources. Comments may quote dictionary texts; only code tokens are checked.
import ts from 'typescript';
import { describe, expect, test } from 'vitest';

import indexHtml from '../../index.html?raw';
import mainSource from '../main.tsx?raw';

const CYRILLIC = /[Ѐ-ӿ]/;

const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts', '!/src/i18n/uk.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Text of every string literal, template part and JSX text in `code` (comments are not tokens, so they are skipped). */
function literalTexts(path: string, code: string): string[] {
  const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, false, kind);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      found.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('AC-1: no interface text outside the dictionary', () => {
  test('index.html holds no hard-coded interface text (the tab title is set from t(app.title) at boot)', () => {
    const title = /<title>([\s\S]*?)<\/title>/.exec(indexHtml);
    expect(title, 'AC-1: index.html keeps a <title> element').not.toBeNull();
    expect(title?.[1]?.trim(), 'AC-1: the <title> in index.html must be empty').toBe('');
    expect(indexHtml, 'AC-1: index.html must contain no Ukrainian text').not.toMatch(CYRILLIC);
  });

  test('boot sets document.title from the dictionary key app.title', () => {
    expect(mainSource, 'AC-1: src/main.tsx sets document.title = t(app.title)').toMatch(
      /document\.title\s*=\s*t\(\s*'app\.title'\s*\)/,
    );
  });

  test('app sources hold no Ukrainian string literal, template or JSX text', () => {
    const paths = Object.keys(sources);
    expect(paths.length, 'AC-1: the source glob finds the app files').toBeGreaterThan(10);
    for (const path of paths) {
      for (const text of literalTexts(path, sources[path] ?? '')) {
        expect(text, `AC-1: ${path} has interface text outside the dictionary`).not.toMatch(CYRILLIC);
      }
    }
  });
});
