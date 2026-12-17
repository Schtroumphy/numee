import { createDb } from '@numee/db';
import { buildApp } from './app.js';
import { createAuth } from './auth/auth.js';
import { createSessionResolver } from './auth/resolve-session.js';
import { parseEnv } from './env.js';
import { ensureUploadsDir } from './uploads/ensure-dir.js';

async function main(): Promise<void> {
  const env = parseEnv();
  await ensureUploadsDir(env.UPLOADS_DIR);
  const { db, close } = createDb(env.DATABASE_URL);
  const auth = createAuth({ db, env });
  const app = await buildApp({
    db,
    uploadsDir: env.UPLOADS_DIR,
    auth,
    resolveSession: createSessionResolver(auth),
    trustedProxies: env.AUTH_TRUSTED_PROXIES,
    logger: { level: env.LOG_LEVEL },
  });

  let stopping = false;
  const stop = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    app.log.info(`Signal ${signal} reçu : arrêt en cours.`);
    try {
      await app.close();
      await close();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, "Échec de l'arrêt propre");
      process.exit(1);
    }
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));

  await app.listen({ host: env.API_HOST, port: env.API_PORT });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
