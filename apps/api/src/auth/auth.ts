import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import {
  account,
  generateId,
  session,
  userSettings,
  users,
  verification,
  type Database,
} from '@numee/db';
import { PASSWORD_MAX, PASSWORD_MIN } from '@numee/shared';
import type { ApiEnv } from '../env.js';
import { hashPassword, verifyPassword } from './password.js';

const DAY_S = 24 * 60 * 60;

export type AuthEnv = Pick<
  ApiEnv,
  | 'BETTER_AUTH_SECRET'
  | 'BETTER_AUTH_URL'
  | 'AUTH_TRUSTED_ORIGINS'
  | 'AUTH_RATE_LIMIT_MAX'
  | 'AUTH_RATE_LIMIT_WINDOW_S'
>;

export interface CreateAuthOptions {
  db: Database;
  env: AuthEnv;
}

/**
 * Fabrique Better Auth (ADR 0007) : Drizzle/Postgres, argon2id, cookie de session httpOnly,
 * contrôle d'origine, limitation de débit sur la connexion et l'inscription.
 */
export function createAuth({ db, env }: CreateAuthOptions) {
  const secure = new URL(env.BETTER_AUTH_URL).protocol === 'https:';
  const limit = { window: env.AUTH_RATE_LIMIT_WINDOW_S, max: env.AUTH_RATE_LIMIT_MAX };

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.BETTER_AUTH_URL, ...env.AUTH_TRUSTED_ORIGINS],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { users, session, account, verification },
      transaction: true,
    }),
    user: { modelName: 'users' },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      requireEmailVerification: false,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    session: {
      expiresIn: 30 * DAY_S,
      updateAge: DAY_S,
      // Révocation immédiate : la session est relue en base à chaque requête.
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: 'memory',
      window: 60,
      max: 100,
      customRules: { '/sign-in/*': limit, '/sign-up/*': limit },
    },
    advanced: {
      useSecureCookies: secure,
      // Explicite : Better Auth désactive sinon le contrôle d'origine quand NODE_ENV=test.
      disableOriginCheck: false,
      ipAddress: { ipAddressHeaders: ['x-real-ip'] },
      database: { generateId: () => generateId() },
    },
    databaseHooks: {
      user: {
        create: {
          // Exécuté après validation de la transaction d'inscription : en cas d'échec, l'utilisateur
          // est supprimé (cascade : compte, session, réglages) puis l'erreur est relancée.
          after: async (user) => {
            try {
              await db.insert(userSettings).values({ userId: user.id });
            } catch (error) {
              await db.delete(users).where(eq(users.id, user.id));
              throw error;
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
