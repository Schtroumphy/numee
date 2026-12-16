import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { decideBrowser, parseBrowserDryRun } from './lib/e2e.mjs';
import { ROOT } from './lib/env.mjs';

const E2E_DIR = resolve(ROOT, 'e2e');
const run = (args, stdio) =>
  spawnSync('pnpm', ['exec', 'playwright', ...args], { cwd: E2E_DIR, encoding: 'utf8', stdio });

const dry = run(['install', '--dry-run', 'chromium'], 'pipe');
const parsed = parseBrowserDryRun(dry.stdout ?? '', existsSync);
if (dry.status === 0 && decideBrowser(parsed).outcome === 'ok') {
  console.log('Chromium (Playwright) est déjà installé : rien à télécharger.');
  process.exit(0);
}

console.log('Téléchargement de Chromium pour Playwright (200 à 400 Mo, une seule fois)…');
const install = run(['install', 'chromium'], 'inherit');
if (install.status !== 0) {
  console.error(
    'Échec du téléchargement de Chromium. Vérifiez la connexion réseau (hors ligne, rien ne peut ' +
      'être téléchargé) ou définissez PLAYWRIGHT_BROWSERS_PATH vers un dossier accessible en écriture.',
  );
  process.exit(install.status ?? 1);
}
console.log('Chromium installé.');
