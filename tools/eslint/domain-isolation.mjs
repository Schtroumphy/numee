// Isolation de packages/domain (ADR 0010) : fonctions pures, sans dépendance, horloge, fuseau ni aléa.
import { builtinModules } from 'node:module';

const message = (what) => `packages/domain est pur : ${what} est interdit (ADR 0010).`;

// Builtins Node avec ET sans préfixe `node:`, sous-chemins inclus (`fs/promises`).
const NODE_BUILTINS = [...new Set(builtinModules.filter((name) => !name.startsWith('_')))];

const LIBRARIES = [
  'drizzle-orm',
  'drizzle-kit',
  'zod',
  'react',
  'react-dom',
  'react-router',
  'react-router-dom',
  'fastify',
  'better-auth',
  'vite',
  'vitest',
  'pg',
  'postgres',
];

// Un import relatif ne doit jamais sortir de src/ (ni a fortiori de packages/domain).
// `depth` = nombre de dossiers entre src/ et le fichier ; `../` x (depth + 1) quitte src/.
const escapePattern = (depth) => `${'../'.repeat(depth + 1)}**`;

const importPatterns = (depth) => [
  {
    group: [
      '@numee/*',
      ...LIBRARIES.flatMap((name) => [`/${name}`, `/${name}/**`]),
      '@fastify/*',
      '@tanstack/*',
      '@better-auth/*',
    ],
    message: message('importer un autre paquet ou une bibliothèque'),
  },
  {
    group: ['node:*', ...NODE_BUILTINS.flatMap((name) => [`/${name}`, `/${name}/**`])],
    message: message('importer un module Node'),
  },
  {
    group: [escapePattern(depth), '**/apps/**', '**/packages/**', '!**/packages/domain/**'],
    message: message('importer hors de packages/domain/src'),
  },
];

const RESTRICTED_GLOBALS = [
  'Date',
  'Intl',
  'Temporal',
  'performance',
  'crypto',
  'process',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'queueMicrotask',
  'structuredClone',
  'fetch',
  'require',
  'globalThis',
  'window',
  'self',
  'global',
];

const restrictedSyntax = [
  {
    selector: 'ImportExpression',
    message: message('un import dynamique'),
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: message('Math.random (aléa)'),
  },
  {
    selector: "MemberExpression[object.name='Math'][computed=true]",
    message: message('un accès calculé à Math (Math[...])'),
  },
  {
    selector: ":not(MemberExpression[object.name='Math']) > Identifier[name='Math']",
    message: message('un usage de Math autre que Math.<membre> (alias, destructuration)'),
  },
];

const configForDepth = (depth, files) => ({
  files,
  ignores: ['**/*.test.ts'],
  rules: {
    '@typescript-eslint/no-restricted-imports': 'off',
    'no-restricted-imports': ['error', { patterns: importPatterns(depth) }],
    'no-restricted-globals': [
      'error',
      ...RESTRICTED_GLOBALS.map((name) => ({
        name,
        message: message(`l'accès à ${name} (horloge, fuseau, environnement, I/O)`),
      })),
    ],
    'no-restricted-syntax': ['error', ...restrictedSyntax],
  },
});

// Du plus général au plus précis : la dernière config correspondante l'emporte.
export const domainIsolationConfigs = [
  configForDepth(2, ['packages/domain/src/**/*.ts']),
  configForDepth(1, ['packages/domain/src/*/*.ts']),
  configForDepth(0, ['packages/domain/src/*.ts']),
];
