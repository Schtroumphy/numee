// Orchestration de pnpm test:e2e (ADR 0009) : base numee_e2e, API et web sur ports dédiés, Playwright.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { requireDocker, run } from './lib/docker.mjs';
import { ROOT, loadEnv, requireEnvFile } from './lib/env.mjs';
import {
  buildApiEnv,
  buildMigrateEnv,
  buildPsqlArgs,
  buildResetSql,
  buildWebEnv,
  decideBrowser,
  decidePorts,
  decideReady,
  parseBrowserDryRun,
  pickBaseEnv,
  resolveE2eConfig,
} from './lib/e2e.mjs';
import {
  httpStatus,
  isPortBusy,
  onTerminate,
  startDetached,
  stopGroup,
  waitForHttp,
} from './lib/proc.mjs';

const E2E_DIR = resolve(ROOT, 'e2e');
const LOG_DIR = resolve(E2E_DIR, 'logs');

function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}

/** Échec dans la section protégée : remonte au `catch`, puis `finally` nettoie (arrêt, base). */
function fail(message) {
  throw new Error(message);
}

requireEnvFile();
requireDocker();

const merged = loadEnv();
let config;
try {
  config = resolveE2eConfig(merged);
} catch (error) {
  die(`Configuration e2e invalide : ${error.message}`);
}

// Navigateur : échec rapide si Chromium n'est pas installé.
const dry = spawnSync('pnpm', ['exec', 'playwright', 'install', '--dry-run', 'chromium'], {
  cwd: E2E_DIR,
  encoding: 'utf8',
});
const browser = decideBrowser(parseBrowserDryRun(dry.stdout ?? '', existsSync));
if (browser.outcome !== 'ok') die(browser.message);

// Ports : jamais de réutilisation d'un serveur existant.
const busy = [];
for (const port of [config.apiPort, config.webPort]) if (await isPortBusy(port)) busy.push(port);
const ports = decidePorts({ apiPort: config.apiPort, webPort: config.webPort, busy });
if (ports.outcome !== 'ok') die(ports.message);

console.log('Démarrage de la base de données (db)…');
if (run('docker', ['compose', 'up', '-d', '--wait', 'db']) !== 0) {
  die('Échec du démarrage de la base. Si le port est occupé, changez POSTGRES_PORT dans .env.');
}

const sql = buildResetSql(config.database);
const psql = (statement) => run('docker', buildPsqlArgs(config, statement), { stdio: 'inherit' });

const children = [];
let cleaned = false;
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  for (const child of children.reverse()) await stopGroup(child);
  if (psql(sql.drop) !== 0) console.error(`Impossible de supprimer la base ${config.database}.`);
}
onTerminate(cleanup);

let exitCode;
try {
  if (psql(sql.drop) !== 0 || psql(sql.create) !== 0) {
    fail('Échec de la préparation de la base e2e (psql dans le conteneur db).');
  }

  console.log(`Migrations sur ${config.database}…`);
  const migrate = run('pnpm', ['db:migrate'], {
    env: { ...process.env, ...buildMigrateEnv(config) },
  });
  if (migrate !== 0) fail('Échec des migrations de la base e2e.');

  console.log('Build du web…');
  const webEnv = { ...pickBaseEnv(process.env), ...buildWebEnv(config) };
  const build = run('pnpm', ['--filter', '@numee/web', 'exec', 'vite', 'build'], { env: webEnv });
  if (build !== 0) fail('Échec du build du web.');

  const secret = randomBytes(32).toString('hex');
  const api = startDetached({
    cmd: 'pnpm',
    args: ['--filter', '@numee/api', 'exec', 'tsx', 'src/server.ts'],
    env: { ...pickBaseEnv(process.env), ...buildApiEnv(config, process.env, secret) },
    logFile: resolve(LOG_DIR, 'api.log'),
  });
  children.push(api);
  const web = startDetached({
    cmd: 'pnpm',
    args: ['--filter', '@numee/web', 'exec', 'vite', 'preview'],
    env: webEnv,
    logFile: resolve(LOG_DIR, 'web.log'),
  });
  children.push(web);

  const apiUrl = `http://127.0.0.1:${config.apiPort}/health`;
  const webUrl = `http://localhost:${config.webPort}/api/health`;
  await waitForHttp(apiUrl, { isAlive: () => api.exitCode === null });
  await waitForHttp(webUrl, { isAlive: () => web.exitCode === null });
  const ready = decideReady({ api: await httpStatus(apiUrl), web: await httpStatus(webUrl) });
  if (!ready.ready) fail(`${ready.message} Journaux : ${LOG_DIR}`);

  console.log('Pile e2e prête. Lancement de Playwright…');
  exitCode = run(
    'pnpm',
    ['--filter', '@numee/e2e', 'exec', 'playwright', 'test', ...process.argv.slice(2)],
    {
      env: {
        ...pickBaseEnv(process.env),
        ...(process.env.PLAYWRIGHT_BROWSERS_PATH
          ? { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH }
          : {}),
        ...(process.env.NO_COLOR ? { NO_COLOR: process.env.NO_COLOR } : {}),
        E2E_API_PORT: String(config.apiPort),
        E2E_WEB_PORT: String(config.webPort),
      },
    },
  );
  if (exitCode !== 0) {
    console.error(`Échec e2e. Traces et captures : ${resolve(E2E_DIR, 'test-results')}`);
    console.error(`Rapport : ${resolve(E2E_DIR, 'playwright-report')} · journaux : ${LOG_DIR}`);
  }
} catch (error) {
  console.error(error.message);
  exitCode = 1;
} finally {
  await cleanup();
}
process.exit(exitCode);
