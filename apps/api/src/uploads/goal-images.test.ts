import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGoalImageStore } from './goal-images.js';

const USER = '01900000-0000-7000-8000-0000000000aa';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let dir: string;
let logs: string[];

function makeStore() {
  logs = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      logs.push(String(chunk));
      cb();
    },
  });
  const log = Fastify({ logger: { level: 'info', stream } }).log;
  return createGoalImageStore(dir, log);
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'numee-store-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('CA4 · GoalImageStore', () => {
  it('save : nom <userId>/<uuid>.<ext>, contenu fidèle, aucun .tmp restant', async () => {
    const store = makeStore();
    const rel = await store.save(USER, PNG, 'png');
    expect(rel).toMatch(new RegExp(`^${USER}/[0-9a-f-]{36}\\.png$`));
    expect(await readFile(path.join(dir, rel))).toEqual(PNG);
    const names = await readdir(path.join(dir, USER));
    expect(names.some((n) => n.endsWith('.tmp'))).toBe(false);
  });

  it('save : deux dépôts → deux noms distincts', async () => {
    const store = makeStore();
    const a = await store.save(USER, PNG, 'png');
    const b = await store.save(USER, PNG, 'png');
    expect(a).not.toBe(b);
  });

  it('save : dossier utilisateur et fichier non lisibles par les autres (0700 / 0600)', async () => {
    const store = makeStore();
    const rel = await store.save(USER, PNG, 'png');
    expect((await stat(path.join(dir, USER))).mode & 0o077).toBe(0);
    expect((await stat(path.join(dir, rel))).mode & 0o077).toBe(0);
  });

  it('open : flux et taille ; fichier absent → null', async () => {
    const store = makeStore();
    const rel = await store.save(USER, PNG, 'png');
    const opened = await store.open(rel);
    expect(opened).not.toBeNull();
    expect(opened!.size).toBe(PNG.length);
    const chunks: Buffer[] = [];
    for await (const c of opened!.stream) chunks.push(Buffer.from(c as Buffer));
    expect(Buffer.concat(chunks)).toEqual(PNG);
    expect(await store.open(`${USER}/absent.png`)).toBeNull();
  });

  it('remove : supprime ; l’absence est tolérée (ne lève pas)', async () => {
    const store = makeStore();
    const rel = await store.save(USER, PNG, 'png');
    await store.remove(rel);
    expect(existsSync(path.join(dir, rel))).toBe(false);
    await expect(store.remove(rel)).resolves.toBeUndefined();
  });
});

describe('CA7 · chemins refusés', () => {
  it('open et remove refusent traversée et chemin absolu, sans toucher au disque', async () => {
    const store = makeStore();
    const outside = path.join(dir, '..', 'numee-outside.txt');
    for (const bad of ['../x.png', `${USER}/../../x.png`, '/etc/passwd', '..', '']) {
      await expect(Promise.resolve().then(() => store.open(bad))).rejects.toBeDefined();
      await expect(store.remove(bad)).resolves.toBeUndefined();
    }
    expect(existsSync(outside)).toBe(false);
  });

  it('remove d’un chemin invalide n’efface rien d’existant', async () => {
    const store = makeStore();
    const rel = await store.save(USER, PNG, 'png');
    await store.remove(`${USER}/../${USER}/${path.basename(rel)}`);
    expect(existsSync(path.join(dir, rel))).toBe(true);
  });

  it('remove : l’échec est journalisé sans le chemin complet', async () => {
    const store = makeStore();
    await store.remove('../evil.png');
    expect(logs.join('')).not.toContain(dir);
  });
});
