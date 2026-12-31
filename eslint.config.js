// ESLint flat config (ADR 0004).
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Browser APIs the project never uses (constitution IV/VII, ADR 0005, .claude/rules/code-and-tests.md).
const bannedApis = [
  {
    selector: "MemberExpression[property.name='randomUUID']",
    message: 'crypto.randomUUID is secure-context only; use crypto.getRandomValues (ADR 0005).',
  },
  {
    selector: "MemberExpression[object.property.name='orientation'][property.name='lock']",
    message: 'Do not lock the screen orientation (AC-12).',
  },
  {
    selector: 'MemberExpression[property.name=/^(webkit|moz|ms)?[rR]equestFullscreen$/]',
    message: 'Do not use the Fullscreen API (AC-12).',
  },
];

// No UI literals in views and game modules: all text comes from t() (AC-1, ADR 0007).
const noUiLiterals = [
  {
    selector: 'JSXText[value=/\\S/]',
    message: 'No literal text in JSX: use t() from src/i18n (AC-1).',
  },
  {
    selector: ':matches(JSXElement, JSXFragment) > JSXExpressionContainer > Literal[value=/\\S/]',
    message: 'No literal text in JSX: use t() from src/i18n (AC-1).',
  },
  {
    selector: ':matches(JSXElement, JSXFragment) > JSXExpressionContainer > TemplateLiteral',
    message: 'No literal text in JSX: use t() from src/i18n (AC-1).',
  },
  {
    selector: 'JSXAttribute[name.name=/^(aria-label|title|alt|placeholder)$/] > Literal',
    message: 'Accessible names and hints come from t() (AC-1).',
  },
  {
    selector:
      'JSXAttribute[name.name=/^(aria-label|title|alt|placeholder)$/] > JSXExpressionContainer > :matches(Literal, TemplateLiteral)',
    message: 'Accessible names and hints come from t() (AC-1).',
  },
];

const testModeImport = {
  regex: '(^|/)test-mode(/|$)',
  message: 'Only src/main.tsx imports test mode, dynamically and DEV-guarded (ADR 0004, ADR 0008).',
};

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      'node_modules/',
      '.claude/',
      'specs/',
      'docs/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-alert': 'error',
      'no-console': 'error',
      'no-restricted-syntax': ['error', ...bannedApis],
    },
  },
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    files: ['e2e/**/*.ts', '*.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/platform/log.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['src/view/**/*.{ts,tsx}', 'src/games/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...bannedApis, ...noUiLiterals],
    },
  },
  // Layering (ADR 0004).
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/main.tsx', 'src/test-mode/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [testModeImport] }],
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'The domain layer is pure TS: no React (ADR 0004).' },
            { name: 'react-dom', message: 'The domain layer is pure TS: no React (ADR 0004).' },
          ],
          patterns: [
            testModeImport,
            {
              regex: '^react(-dom)?/',
              message: 'The domain layer is pure TS: no React (ADR 0004).',
            },
            {
              regex: '(^|/)(view|platform)(/|$)',
              message: 'The domain layer may not import view or platform code (ADR 0004).',
            },
          ],
        },
      ],
    },
  },
);
