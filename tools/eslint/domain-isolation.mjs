// Isolation de packages/domain (ADR 0010) : fonctions pures, sans dépendance, horloge, fuseau ni aléa.
import { builtinModules } from 'node:module';
import path from 'node:path';

const DOMAIN_SRC = path.resolve(import.meta.dirname, '../../packages/domain/src');
const SOURCE_EXTENSIONS = '{ts,mts,cts,tsx,js,mjs,cjs}';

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

const importPatterns = () => [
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
    // Références de variable uniquement : ni `obj.Math`, ni la clé `{ Math: 1 }`.
    selector: [
      "Identifier[name='Math']",
      ':not(MemberExpression[computed=false] > Identifier.property)',
      ':not(Property[computed=false] > Identifier.key)',
      ":not(MemberExpression[object.name='Math'] > Identifier.object)",
    ].join(''),
    message: message('un usage de Math autre que Math.<membre> (alias, destructuration)'),
  },
];

const isInside = (root, target) => {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

// Résout tout spécificateur relatif (ou absolu) contre le fichier et refuse ce qui sort de src/.
// Fonctionne à toute profondeur et malgré `./x/../..` : la comparaison porte sur le chemin normalisé.
const noEscapingRelativeImport = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { escape: message('importer hors de packages/domain/src') },
  },
  create(context) {
    const dir = path.dirname(path.resolve(context.filename));
    const check = (node, specifier) => {
      if (typeof specifier !== 'string') return;
      const relative =
        specifier === '.' || specifier.startsWith('./') || specifier.startsWith('../');
      if (!relative && !path.isAbsolute(specifier)) return; // modules nommés : no-restricted-imports
      if (!isInside(DOMAIN_SRC, path.resolve(dir, specifier))) {
        context.report({ node, messageId: 'escape' });
      }
    };
    const literal = (node) => (node?.type === 'Literal' ? node.value : undefined);
    return {
      ImportDeclaration: (node) => check(node, node.source.value),
      ExportNamedDeclaration: (node) => node.source && check(node, node.source.value),
      ExportAllDeclaration: (node) => check(node, node.source.value),
      ImportExpression: (node) => check(node, literal(node.source)),
      TSImportType: (node) => check(node, literal(node.argument?.literal ?? node.argument)),
      TSExternalModuleReference: (node) => check(node, literal(node.expression)),
      CallExpression: (node) => {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
          check(node, literal(node.arguments[0]));
        }
      },
    };
  },
};

export const domainIsolationPlugin = {
  rules: { 'no-escaping-relative-import': noEscapingRelativeImport },
};

export const domainIsolationConfigs = [
  {
    files: [`packages/domain/src/**/*.${SOURCE_EXTENSIONS}`],
    ignores: ['**/*.test.ts'],
    plugins: { 'domain-isolation': domainIsolationPlugin },
    rules: {
      'domain-isolation/no-escaping-relative-import': 'error',
      '@typescript-eslint/no-restricted-imports': 'off',
      'no-restricted-imports': ['error', { patterns: importPatterns() }],
      'no-restricted-globals': [
        'error',
        ...RESTRICTED_GLOBALS.map((name) => ({
          name,
          message: message(`l'accès à ${name} (horloge, fuseau, environnement, I/O)`),
        })),
      ],
      'no-restricted-syntax': ['error', ...restrictedSyntax],
    },
  },
];
