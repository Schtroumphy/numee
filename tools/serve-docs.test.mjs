/* global fetch */
// Tests du serveur de documentation (CA7, numee-rgv.3) sur un port éphémère.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @type {import('node:child_process').ChildProcess} */
let child;
let base = '';

/** @returns {Promise<number>} */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {net.AddressInfo} */ (srv.address());
      srv.close(() => resolve(port));
    });
  });
}

/** Requête brute : fetch normaliserait les chemins contenant « .. ». */
function rawGet(port, rawPath) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1', () => {
      sock.write(`GET ${rawPath} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
    });
    let data = '';
    sock.on('data', (d) => (data += d));
    sock.on('end', () => resolve(Number(/^HTTP\/1\.1 (\d{3})/.exec(data)?.[1])));
    sock.on('error', reject);
  });
}

let port = 0;

beforeAll(async () => {
  port = await freePort();
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve-docs.mjs')], {
    cwd: ROOT,
    env: { ...process.env, DOCS_PORT: String(port) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${base}/`);
      return;
    } catch {
      await sleep(100);
    }
  }
  throw new Error('serve-docs ne répond pas');
}, 15_000);

afterAll(() => {
  child?.kill();
});

describe('CA7 · docs:serve', () => {
  it('CA7 · sert un fichier de docs/ en 200', async () => {
    const res = await fetch(`${base}/architecture/index.html`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('<');
  });

  it('CA7 · un dossier est servi via son index.html', async () => {
    const res = await fetch(`${base}/architecture/`);
    expect(res.status).toBe(200);
  });

  it('CA7 · dossier sans slash final : redirection 301', async () => {
    const res = await fetch(`${base}/architecture`, { redirect: 'manual' });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/architecture/');
  });

  it('CA7 · fichier inexistant : 404', async () => {
    const res = await fetch(`${base}/n-existe-pas.html`);
    expect(res.status).toBe(404);
  });

  it('CA7 · traversée de chemin refusée (403) et rien hors de docs/', async () => {
    const code = await rawGet(port, '/../package.json');
    expect(code).toBe(403);
    const encoded = await rawGet(port, '/%2e%2e/package.json');
    expect([403, 404]).toContain(encoded);
  });
});
