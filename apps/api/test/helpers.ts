import { Writable } from 'node:stream';
import { createDb, userSettings, users } from '@numee/db';
import { cleanData, testDatabaseUrl } from '@numee/db/testing';
import { buildApp } from '../src/app';

/** En-tête qu'utilise UNIQUEMENT le faux résolveur de test pour désigner l'utilisateur courant. */
export const TEST_SESSION_HEADER = 'x-test-session';

export interface TestContext {
  app: Awaited<ReturnType<typeof buildApp>>;
  db: ReturnType<typeof createDb>['db'];
  pool: ReturnType<typeof createDb>['pool'];
  logs: string[];
  close: () => Promise<void>;
}

/** Application réelle sur la base de test ; l'identité vient d'un faux résolveur de session. */
export async function createTestContext(): Promise<TestContext> {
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
    close: async () => {
      await app.close();
      await pool.end().catch(() => undefined);
    },
  };
}

export async function resetData(pool: TestContext['pool']): Promise<void> {
  await cleanData(pool);
}

export interface SeededUser {
  id: string;
  email: string;
  timezone: string;
}

/** Crée un utilisateur et ses réglages (fuseau distinctif pour reconnaître les données). */
export async function seedUser(
  db: TestContext['db'],
  email: string,
  timezone: string,
  withSettings = true,
): Promise<SeededUser> {
  const [user] = await db.insert(users).values({ email }).returning();
  if (!user) throw new Error('utilisateur non créé');
  if (withSettings) await db.insert(userSettings).values({ userId: user.id, timezone });
  return { id: user.id, email, timezone };
}

export interface JsonBody {
  status?: string;
  database?: string;
  error?: string;
  message: string;
  details?: unknown;
  timezone?: string;
}

/** Corps JSON typé (évite le `any` de `light-my-request`). */
export function jsonOf(res: { json: () => unknown }): JsonBody {
  return res.json() as JsonBody;
}
