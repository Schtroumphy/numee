import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { sql } from 'drizzle-orm';
import type { Database } from '@numee/db';
import { registerErrorHandling } from './errors.js';
import { registerHealthRoute } from './routes/health.js';
import { registerMeSettingsRoutes } from './routes/me-settings.js';
import { createRequireUser, noSession, type SessionResolver } from './session.js';
import { serializerCompiler, validatorCompiler } from './zod.js';

export interface BuildAppOptions {
  db: Database;
  /** Point d'injection de la session (Better Auth en rgv.6). Par défaut : aucune session. */
  resolveSession?: SessionResolver;
  logger?: FastifyServerOptions['logger'];
}

/** Construit l'application Fastify (sans écouter) : testable via `app.inject`. */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { db, resolveSession = noSession } = options;
  const app = Fastify({ logger: options.logger ?? { level: 'info' } });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('user', null);
  app.decorateRequest('repos', null);
  registerErrorHandling(app);

  registerHealthRoute(app, () => db.execute(sql`select 1`));
  registerMeSettingsRoutes(app, createRequireUser(resolveSession, db));

  return app;
}
