import { defineConfig, devices } from '@playwright/test';

/** Port web e2e, fourni par `pnpm test:e2e` (tools/e2e.mjs) ; jamais de valeur par défaut silencieuse. */
function readWebPort(): number {
  const raw = process.env['E2E_WEB_PORT'];
  const port = Number(raw);
  if (!raw || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      'E2E_WEB_PORT est absent ou invalide : lancez les tests avec « pnpm test:e2e » (qui démarre la pile e2e).',
    );
  }
  return port;
}

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${readWebPort()}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
