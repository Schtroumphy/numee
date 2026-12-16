/* global fetch */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decideHealth, decideMigrations, decideSecret, decideWebProbe } from './lib/deploy.mjs';
import { spawnSync } from 'node:child_process';
import { requireDocker, run } from './lib/docker.mjs';
import { ROOT, loadEnv, requireEnvFile } from './lib/env.mjs';

const COMPOSE = ['compose', '-f', 'docker-compose.yml'];

function fail(step, code) {
  console.error(`Échec de l'étape « ${step} » (code ${code}).`);
  process.exit(code);
}

async function probe(url) {
  try {
    const response = await fetch(url);
    return { status: response.status, contentType: response.headers.get('content-type') };
  } catch {
    return { status: null, contentType: null };
  }
}

async function healthStatus(url) {
  try {
    const response = await fetch(url);
    return response.status;
  } catch {
    return null;
  }
}

requireEnvFile();
requireDocker();
const env = loadEnv();

const secret = decideSecret(env);
if (!secret.ok) {
  console.error(secret.message);
  process.exit(1);
}

console.log('1/5 Construction des images…');
let code = run('docker', [...COMPOSE, 'build']);
if (code !== 0) fail('build', code);

console.log('2/5 Démarrage des services…');
code = run('docker', [...COMPOSE, 'up', '-d', '--wait']);
if (code !== 0) fail('démarrage', code);

console.log('3/5 Migrations…');
const rootScripts = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).scripts ?? {};
const migrations = decideMigrations(rootScripts);
if (migrations.run) {
  // Dans la stack : la base n'est pas publiée avec -f docker-compose.yml.
  code = run('docker', [...COMPOSE, 'run', '--rm', 'api', 'pnpm', 'db:migrate']);
  if (code !== 0) fail('migrations', code);
} else {
  console.log('Étape ignorée : migrations non disponibles.');
}

console.log('4/5 Santé…');
const services = spawnSync('docker', [...COMPOSE, 'config', '--services'], {
  cwd: ROOT,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
const apiDeclared = services.status === 0 && services.stdout.split(/\r?\n/).includes('api');
const ps = spawnSync('docker', [...COMPOSE, 'ps', '--status', 'running', '--quiet', 'api'], {
  cwd: ROOT,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
const apiRunning = ps.status === 0 && ps.stdout.trim() !== '';
const url = `http://localhost:${env.API_PORT || 3000}/health`;
let status = await healthStatus(url);
for (let i = 0; apiDeclared && apiRunning && (status === null || status >= 500) && i < 30; i++) {
  await new Promise((done) => setTimeout(done, 1000));
  status = await healthStatus(url);
}
const health = decideHealth({ apiDeclared, apiRunning, status });
if (health.outcome === 'failed') {
  console.error(health.message);
  process.exit(1);
}
console.log(
  health.outcome === 'ok' ? 'API en bonne santé.' : 'Étape ignorée : santé non disponible.',
);

console.log('5/5 Sonde web (/ et /api/health via nginx)…');
const webDeclared = services.status === 0 && services.stdout.split(/\r?\n/).includes('web');
const webBase = `http://localhost:${env.WEB_PORT || 5173}`;
let root = await probe(`${webBase}/`);
let viaNginx = await probe(`${webBase}/api/health`);
for (let i = 0; webDeclared && (root.status === null || viaNginx.status === null) && i < 15; i++) {
  await new Promise((done) => setTimeout(done, 1000));
  root = await probe(`${webBase}/`);
  viaNginx = await probe(`${webBase}/api/health`);
}
const web = decideWebProbe({ webDeclared, root, api: viaNginx });
if (web.outcome === 'failed') {
  console.error(web.message);
  process.exit(1);
}
console.log(web.outcome === 'ok' ? 'Web en ligne.' : 'Étape ignorée : web non déclaré.');
console.log('Déploiement local terminé.');
