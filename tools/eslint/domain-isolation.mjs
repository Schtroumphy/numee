// Isolation de packages/domain (ADR 0010) : fonctions pures, sans dépendance, horloge, fuseau ni aléa.
const message = (what) => `packages/domain est pur : ${what} est interdit (ADR 0010).`;

export const domainIsolationConfig = {
  files: ['packages/domain/src/**/*.ts'],
  ignores: ['**/*.test.ts'],
  rules: {
    '@typescript-eslint/no-restricted-imports': 'off',
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@numee/*',
              'drizzle-orm',
              'drizzle-orm/*',
              'zod',
              'react',
              'react/*',
              'react-dom*',
              'node:*',
            ],
            message: message('importer un autre paquet, une bibliothèque ou un module Node'),
          },
        ],
      },
    ],
    'no-restricted-globals': [
      'error',
      ...['Date', 'Intl', 'performance', 'crypto', 'process', 'setTimeout', 'setInterval'].map(
        (name) => ({
          name,
          message: message(`l'accès à ${name} (horloge, fuseau, environnement)`),
        }),
      ),
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector: "MemberExpression[object.name='Math'][property.name='random']",
        message: message('Math.random (aléa)'),
      },
    ],
  },
};
