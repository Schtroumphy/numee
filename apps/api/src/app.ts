import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { sql } from 'drizzle-orm';
import type { Database } from '@numee/db';
import { createProxyMatcher, DEFAULT_TRUSTED_PROXIES } from './client-ip.js';
import { registerErrorHandling } from './errors.js';
import type { Auth } from './auth/auth.js';
import { registerAnnualGoalsRoutes } from './routes/annual-goals.js';
import { createGoalImageStore } from './uploads/goal-images.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerHealthRoute } from './routes/health.js';
import { registerLifeDomainsRoutes } from './routes/life-domains.js';
import { registerMeSettingsRoutes } from './routes/me-settings.js';
import { createRequireUser, noSession, type SessionResolver } from './session.js';
import { serializerCompiler, validatorCompiler } from './zod.js';

export interface BuildAppOptions {
  db: Database;
  /** Point d'injection de la session (Better Auth en rgv.6). Par défaut : aucune session. */
  resolveSession?: SessionResolver;
  /** Instance Better Auth ; si présente, les routes `/auth/*` sont montées. */
  auth?: Auth;
  /** Pairs TCP (IP ou CIDR) dont `X-Real-IP` est cru ; défaut : boucle locale et réseaux privés. */
  trustedProxies?: readonly string[];
  /** Dossier d'uploads (absolu) ; requis pour monter les routes d'objectifs. */
  uploadsDir?: string;
  logger?: FastifyServerOptions['logger'];
}

/** Chemins pino masqués : jamais de cookie, jeton ou mot de passe dans les journaux (ADR 0007 §12). */
const REDACTED_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'req.body.password',
];

function withRedaction(logger: NonNullable<FastifyServerOptions['logger']>) {
  if (typeof logger !== 'object') return logger;
  return { ...logger, redact: { paths: REDACTED_PATHS, censor: '[masqué]' } };
}

/** Construit l'application Fastify (sans écouter) : testable via `app.inject`. */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { db, auth, resolveSession = noSession } = options;
  const app = Fastify({ logger: withRedaction(options.logger ?? { level: 'info' }) });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('user', null);
  app.decorateRequest('repos', null);
  registerErrorHandling(app);

  registerHealthRoute(app, () => db.execute(sql`select 1`));
  const requireUser = createRequireUser(resolveSession, db);
  registerMeSettingsRoutes(app, requireUser);
  registerLifeDomainsRoutes(app, requireUser);
  if (options.uploadsDir) {
    registerAnnualGoalsRoutes(app, requireUser, createGoalImageStore(options.uploadsDir, app.log));
  }
  if (auth)
    registerAuthRoutes(
      app,
      auth,
      auth.options.baseURL ?? 'http://localhost',
      createProxyMatcher(options.trustedProxies ?? DEFAULT_TRUSTED_PROXIES),
    );

  return app;
}
