import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 90,
        branches: 90,
        // Règles de charge : couverture intégrale (ADR 0010).
        'src/load/**': { lines: 100, statements: 100, functions: 100, branches: 100 },
      },
    },
  },
});
