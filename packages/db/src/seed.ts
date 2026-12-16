import { DEFAULT_LIFE_DOMAINS, DEFAULT_USER_SETTINGS } from '@numee/domain';
import { eq, sql } from 'drizzle-orm';
import { createDb } from './client.js';
import { readDatabaseUrl } from './env.js';
import { DatabaseConfigError, MESSAGES } from './errors.js';
import { DOMAINS_LOCK_NAMESPACE } from './locks.js';
import { isMain, runCli } from './run.js';
import { lifeDomains, userSettings, users } from './schema/index.js';

export const DEMO_EMAIL = 'demo@numee.local';

/** Vrai pour `production` ou `prod`, quelle que soit la casse. */
export function isProductionEnv(nodeEnv: string | undefined): boolean {
  const value = nodeEnv?.trim().toLowerCase();
  return value === 'production' || value === 'prod';
}

/**
 * Seed de démo, idempotent. À étendre par chaque epic quand ses tables existent :
 * - domaines par défaut (PRD §3) : fait ;
 * - mois exemple.
 * Le compte de démo n'a pas d'identifiants : le mot de passe sera posé par la tâche d'auth.
 */
export async function runSeed(
  databaseUrl: string,
  nodeEnv: string | undefined = process.env['NODE_ENV'],
): Promise<void> {
  if (isProductionEnv(nodeEnv)) throw new DatabaseConfigError(MESSAGES.seedInProduction);

  const { db, close } = createDb(databaseUrl);
  try {
    const check = await db.execute<{ present: string | null }>(
      sql`select to_regclass('public.users') as present`,
    );
    if (!check.rows[0]?.present) throw new DatabaseConfigError(MESSAGES.notMigrated);

    await db.transaction(async (tx) => {
      await tx
        .insert(users)
        .values({ email: DEMO_EMAIL, name: 'Compte de démo' })
        .onConflictDoNothing();
      const [demo] = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${DEMO_EMAIL}`);
      if (!demo) throw new Error('Compte de démo introuvable après insertion.');
      await tx
        .insert(userSettings)
        .values({
          userId: demo.id,
          timezone: DEFAULT_USER_SETTINGS.timezone,
          weekStart: DEFAULT_USER_SETTINGS.weekStart,
          reviewDay: DEFAULT_USER_SETTINGS.reviewDay,
          loadThreshold: DEFAULT_USER_SETTINGS.loadThreshold,
          loadPoints: { ...DEFAULT_USER_SETTINGS.loadPoints },
        })
        .onConflictDoNothing();
      // Même verrou consultatif que `createDefaults` de l'API (ADR 0011 §5) : le seed peut tourner
      // en même temps que l'API sans doublon ni position en double.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${DOMAINS_LOCK_NAMESPACE}), hashtext(${demo.id}::text))`,
      );
      const existing = await tx
        .select({ id: lifeDomains.id })
        .from(lifeDomains)
        .where(eq(lifeDomains.userId, demo.id))
        .limit(1);
      if (existing.length === 0) {
        await tx.insert(lifeDomains).values(
          DEFAULT_LIFE_DOMAINS.map((domain, position) => ({
            userId: demo.id,
            name: domain.name,
            emoji: domain.emoji,
            position,
          })),
        );
      }
    });
  } finally {
    await close();
  }
}

if (isMain(import.meta.url)) {
  await runCli(async () => {
    await runSeed(readDatabaseUrl());
    console.log('Données de démonstration prêtes.');
  });
}
