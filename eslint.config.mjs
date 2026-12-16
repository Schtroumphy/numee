import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import react from 'eslint-plugin-react';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import { domainIsolationConfigs } from './tools/eslint/domain-isolation.mjs';

// Copie ESLint des motifs de apps/web/src/theme/color-patterns.ts (sans `/`, contrainte d'esquery).
// La parité est vérifiée par apps/web/src/theme/eslint-colors.test.ts.
const COLOR_REGEXES = [
  String.raw`#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b`,
  String.raw`\b(rgba?|hsla?|hwb|oklch|oklab|lab|lch|color-mix|color)\(`,
  String.raw`\b(bg|text|border|ring|fill|stroke|from|to|via|outline|divide|decoration|shadow|caret|placeholder)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b`,
  String.raw`\b(bg|text|border|ring|fill|stroke|from|to|via|outline|divide|decoration|shadow|caret|placeholder)-(white|black)\b`,
];
const colorMessage =
  'Couleur en dur interdite : utilisez un token de thème (src/theme/tokens.css).';
const colorSelectors = COLOR_REGEXES.flatMap((re) => [
  { selector: `Literal[value=/${re}/]`, message: colorMessage },
  { selector: `TemplateElement[value.raw=/${re}/]`, message: colorMessage },
]);
const literalAttrMessage =
  'Texte littéral interdit : utilisez les textes centralisés (i18n/fr.ts).';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules',
      '**/dist',
      '**/coverage',
      '.beads',
      '.claude',
      'docs/**/*.html',
      'pnpm-lock.yaml',
      'e2e/test-results',
      'e2e/playwright-report',
      'e2e/logs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: { '@typescript-eslint/no-explicit-any': 'error' },
  },
  {
    files: ['**/*.{js,mjs,cjs}', 'tools/**'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Les routes n'accèdent aux données que via les repositories (ADR 0005 §4).
    files: ['apps/api/src/routes/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['drizzle-orm', 'drizzle-orm/*', '@numee/db', '@numee/db/*'],
              message: 'Les routes passent par request.repos : aucun accès direct à la base.',
            },
          ],
        },
      ],
    },
  },
  {
    // Front : navigateur, hooks React, accessibilité, aucun texte ni couleur en dur (ADR 0006).
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    languageOptions: { globals: globals.browser },
    settings: { react: { version: 'detect' } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      'react/jsx-no-literals': 'error',
      'no-restricted-syntax': [
        'error',
        ...colorSelectors,
        {
          selector:
            'JSXAttribute[name.name=/^(aria-label|aria-description|title|alt|placeholder)$/] > Literal',
          message: literalAttrMessage,
        },
      ],
    },
  },
  {
    // Les tests portent des couleurs en cas positifs du détecteur ; le test de scan les traite.
    files: ['apps/web/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXAttribute[name.name=/^(aria-label|aria-description|title|alt|placeholder)$/] > Literal',
          message: literalAttrMessage,
        },
      ],
    },
  },
  {
    // Playwright : le premier argument des fixtures peut être un motif vide ({}).
    files: ['e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-empty-pattern': 'off' },
  },
  {
    files: ['apps/web/vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['tools/**/*.mjs', '*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  ...domainIsolationConfigs,
  prettier,
);
