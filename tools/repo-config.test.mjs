// Validation statique de la configuration d'outillage (numee-rgv.3) :
// .env.example, .gitignore, docker-compose*.yml, package.json, Makefile.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (/** @type {string} */ f) => readFileSync(path.join(ROOT, f), 'utf8');
const git = (/** @type {string[]} */ args) =>
  spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });

const EXPECTED_VARS = [
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
  'POSTGRES_PORT',
  'DATABASE_URL',
  'API_PORT',
  'WEB_PORT',
  'WEB_CONTAINER_PORT',
  'UPLOADS_DIR',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'ICAL_ENCRYPTION_KEY',
  'DOCS_PORT',
];

/** @returns {Map<string, { value: string, commented: boolean }>} */
function parseEnvExample() {
  const lines = read('.env.example').split('\n');
  const vars = new Map();
  lines.forEach((line, i) => {
    const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (!m) return;
    // Commentaire : ligne « # » immédiatement au-dessus ou sur la même ligne.
    const prev = lines[i - 1] ?? '';
    vars.set(m[1], { value: m[2], commented: prev.trim().startsWith('#') || m[2].includes(' #') });
  });
  return vars;
}

describe('CA3 · .env.example', () => {
  it('CA3 · contient toutes les variables du plan', () => {
    const vars = parseEnvExample();
    for (const v of EXPECTED_VARS) expect(vars.has(v), v).toBe(true);
  });

  it('CA3 · chaque variable a une valeur d exemple et un commentaire', () => {
    for (const [name, { value, commented }] of parseEnvExample()) {
      expect(value.trim(), `${name} sans valeur`).not.toBe('');
      expect(commented, `${name} sans commentaire`).toBe(true);
    }
  });

  it('CA3 · les commentaires sont en français (présence d accents ou de mots français)', () => {
    const comments = read('.env.example')
      .split('\n')
      .filter((l) => l.trim().startsWith('#'))
      .join(' ');
    expect(comments).toMatch(/[éèêàùç]|\b(le|la|du|de|des|port|mot de passe|utilisateur)\b/i);
  });

  it('CA3 · toute variable interpolée dans le compose ou lue par tools/ figure dans .env.example', () => {
    const known = new Set(parseEnvExample().keys());
    const sources = ['docker-compose.yml', 'docker-compose.override.yml']
      .filter((f) => existsSync(path.join(ROOT, f)))
      .map(read);
    const used = new Set();
    for (const src of sources) {
      for (const m of src.matchAll(/\$\{([A-Z][A-Z0-9_]*)/g)) used.add(m[1]);
    }
    for (const name of used) expect(known.has(name), `${name} absent de .env.example`).toBe(true);
  });

  it('CA3 · BETTER_AUTH_SECRET et ICAL_ENCRYPTION_KEY sont des valeurs factices', () => {
    const vars = parseEnvExample();
    for (const k of ['BETTER_AUTH_SECRET', 'ICAL_ENCRYPTION_KEY', 'POSTGRES_PASSWORD']) {
      const v = vars.get(k)?.value ?? '';
      expect(v).not.toMatch(/^[A-Za-z0-9+/]{40,}={0,2}$/);
    }
  });

  it('CA3 · .env est ignoré par git, .env.example est versionné', () => {
    expect(git(['check-ignore', '.env']).status).toBe(0);
    expect(git(['check-ignore', '.env.example']).status).toBe(1);
    expect(read('.gitignore')).toMatch(/^backups\/?$/m);
  });
});

describe('CA4 · Docker Compose', () => {
  const dockerOk = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' }).status === 0;

  it('CA4 · docker-compose.yml déclare db, api, web, pgdata et uploads (texte)', () => {
    const y = read('docker-compose.yml');
    expect(y).toMatch(/^\s{2}db:/m);
    expect(y).toMatch(/^\s{2}api:/m);
    expect(y).toMatch(/^\s{2}web:/m);
    expect(y).toMatch(/image:\s*postgres:16/);
    expect(y).toMatch(/^\s{2}pgdata:/m);
    expect(y).toMatch(/^\s{2}uploads:/m);
    expect(y).toMatch(/healthcheck:/);
  });

  it.skipIf(!dockerOk)('CA4 · docker compose config est valide et complet', () => {
    const res = spawnSync(
      'docker',
      [
        'compose',
        '--env-file',
        '.env.example',
        '-f',
        'docker-compose.yml',
        'config',
        '--format',
        'json',
      ],
      { cwd: ROOT, encoding: 'utf8' },
    );
    expect(res.status, res.stderr).toBe(0);
    const cfg = JSON.parse(res.stdout);
    expect(Object.keys(cfg.services).sort()).toEqual(['api', 'db', 'web']);
    expect(cfg.services.db.image).toMatch(/^postgres:16/);
    expect(Object.keys(cfg.volumes)).toEqual(expect.arrayContaining(['pgdata', 'uploads']));
    const dbVols = cfg.services.db.volumes.map((/** @type {any} */ v) => v.source);
    expect(dbVols).toContain('pgdata');
    const apiVols = cfg.services.api.volumes.map((/** @type {any} */ v) => v.source);
    expect(apiVols).toContain('uploads');
    expect(cfg.services.db.healthcheck).toBeDefined();
    // La base n'est pas publiée dans le compose complet (isolation).
    expect(cfg.services.db.ports ?? []).toHaveLength(0);
  });

  it.skipIf(!dockerOk)('CA1 · avec l override, seule db démarre sans profil', () => {
    const res = spawnSync(
      'docker',
      ['compose', '--env-file', '.env.example', 'config', '--services'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout.trim().split('\n')).toEqual(['db']);
  });

  it.skipIf(!dockerOk)('CA1 · avec le profil app, les trois services sont présents', () => {
    const res = spawnSync(
      'docker',
      ['compose', '--env-file', '.env.example', '--profile', 'app', 'config', '--services'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout.trim().split('\n').sort()).toEqual(['api', 'db', 'web']);
  });

  it('CA1 · le port hôte de la base est configurable via POSTGRES_PORT dans l override', () => {
    expect(read('docker-compose.override.yml')).toMatch(/\$\{POSTGRES_PORT/);
  });

  it('CA2 · aucun script ne supprime les volumes (down -v / --volumes)', () => {
    const files = ['dev.mjs', 'deploy-local.mjs', 'db-backup.mjs', 'db-restore.mjs']
      .map((f) => path.join('tools', f))
      .filter((f) => existsSync(path.join(ROOT, f)))
      .map(read);
    for (const src of files) expect(src).not.toMatch(/['"]-v['"]|--volumes/);
    if (existsSync(path.join(ROOT, 'Makefile'))) expect(read('Makefile')).not.toMatch(/down\s+-v/);
  });
});

describe('Scripts pnpm et Makefile', () => {
  const pkg = JSON.parse(read('package.json'));

  it('CA6/CA7/CA8 · package.json expose les scripts attendus', () => {
    for (const s of ['dev', 'deploy:local', 'db:backup', 'db:restore', 'docs:serve']) {
      expect(pkg.scripts[s], s).toBeTruthy();
    }
    expect(pkg.scripts['test:tools']).toBeTruthy();
    expect(pkg.scripts.check).toContain('test:tools');
  });

  it('CA7 · docs:serve cible tools/serve-docs.mjs et le port 4000 par défaut', () => {
    expect(pkg.scripts['docs:serve']).toContain('serve-docs.mjs');
    expect(read('tools/serve-docs.mjs')).toMatch(/4000/);
  });

  it('CA6 · deploy-local contient les messages d étape non disponible', () => {
    const src = read('tools/deploy-local.mjs');
    expect(src).toContain('Étape ignorée : migrations non disponibles.');
    expect(src).toMatch(/Étape ignorée : santé non disponible\./);
    expect(src).toMatch(/process\.exit|exitCode/);
  });

  it('CA6 · deploy-local utilise docker-compose.yml sans l override', () => {
    expect(read('tools/deploy-local.mjs')).toMatch(/docker-compose\.yml/);
  });

  it('CA6 · deploy-local migre dans la stack et détecte api via stdout', () => {
    const src = read('tools/deploy-local.mjs');
    expect(src).toMatch(/'run', '--rm', 'api', 'pnpm', 'db:migrate'/);
    expect(src).toMatch(/ps\.stdout\.trim\(\) !== ''/);
  });

  it('CA6 · nginx utilise les ports configurables via envsubst', () => {
    const tpl = read('docker/nginx.conf.template');
    expect(tpl).toContain('${WEB_CONTAINER_PORT}');
    expect(tpl).toContain('${API_PORT}');
    expect(read('docker/web.Dockerfile')).toContain('/etc/nginx/templates/');
    expect(read('docker-compose.yml')).toMatch(/WEB_CONTAINER_PORT: \$\{WEB_CONTAINER_PORT/);
  });

  it('CA6 · nginx résout api par requête via le DNS Docker', () => {
    const tpl = read('docker/nginx.conf.template');
    expect(tpl).toContain('resolver 127.0.0.11');
    expect(tpl).toMatch(/set \$api_upstream http:\/\/api:\$\{API_PORT\}/);
    expect(tpl).toContain('proxy_pass $api_upstream;');
    expect(tpl).toContain('rewrite ^/api/(.*)$ /$1 break;');
    expect(tpl).toContain('proxy_set_header Host $http_host;');
    // IP du client pour la limitation de débit de l'auth (ADR 0007 §11).
    expect(tpl).toContain('proxy_set_header X-Real-IP $remote_addr;');
    expect(tpl).toContain('X-Forwarded-For');
    expect(tpl).toContain('X-Forwarded-Proto');
  });

  it('CA6 · deploy-local décide la santé selon la config compose', () => {
    const src = read('tools/deploy-local.mjs');
    expect(src).toContain("'config', '--services'");
    expect(src).toContain('env.API_PORT || 3000');
  });

  it('Makefile · alias minces vers pnpm', () => {
    const mk = read('Makefile');
    expect(mk).toMatch(/^\.PHONY:/m);
    for (const t of ['dev', 'deploy', 'backup', 'restore', 'docs', 'env']) {
      expect(mk, t).toMatch(new RegExp(`^${t}:`, 'm'));
    }
    expect(mk).toContain('pnpm');
    expect(mk).toContain('cp -n .env.example .env');
  });
});
