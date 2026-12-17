import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import { createDb } from '@numee/db';
import { testDatabaseUrl } from '@numee/db/testing';
import { buildApp } from '../src/app';
import { TEST_SESSION_HEADER } from './helpers';

export interface GoalsContext {
  app: Awaited<ReturnType<typeof buildApp>>;
  db: ReturnType<typeof createDb>['db'];
  pool: ReturnType<typeof createDb>['pool'];
  logs: string[];
  uploadsDir: string;
  close: () => Promise<void>;
}

/** Application réelle + dossier d'uploads temporaire propre à la suite. */
export async function createGoalsContext(): Promise<GoalsContext> {
  const uploadsDir = await mkdtemp(path.join(tmpdir(), 'numee-uploads-'));
  const { db, pool } = createDb(testDatabaseUrl());
  const logs: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      logs.push(String(chunk));
      cb();
    },
  });
  const app = await buildApp({
    db,
    uploadsDir,
    logger: { level: 'info', stream },
    resolveSession: (request) => {
      const id = request.headers[TEST_SESSION_HEADER];
      return Promise.resolve(typeof id === 'string' && id !== '' ? { id } : null);
    },
  });
  await app.ready();
  return {
    app,
    db,
    pool,
    logs,
    uploadsDir,
    close: async () => {
      await app.close();
      await pool.end().catch(() => undefined);
      await rm(uploadsDir, { recursive: true, force: true });
    },
  };
}

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** Octets minimaux dont la signature est valide pour chaque format, complétés à `size` octets. */
export function imageBytes(format: 'jpeg' | 'png' | 'webp' | 'gif', size = 64, fill = 0): Buffer {
  const head: Record<string, number[]> = {
    jpeg: [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1],
    png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    webp: [...ascii('RIFF'), 0x10, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8 ')],
    gif: [...ascii('GIF89a'), 1, 0, 1, 0],
  };
  const buf = Buffer.alloc(Math.max(size, head[format]!.length), fill);
  Buffer.from(head[format]!).copy(buf);
  return buf;
}

export const MIME: Record<'jpeg' | 'png' | 'webp' | 'gif', string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};
