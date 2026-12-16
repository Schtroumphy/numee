import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { explainDatabaseError } from './errors.js';
import * as schema from './schema/index.js';

export type Database = ReturnType<typeof createDb>['db'];

/** Crée un client Drizzle ; l'appelant doit appeler `close()` en fin de traitement. */
export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  // Sans écouteur, une coupure de connexion inactive (redémarrage de Postgres) ferait planter le process.
  pool.on('error', (error) => {
    console.error(
      `Connexion à la base perdue (client inactif) ; reconnexion à la prochaine requête.\n${explainDatabaseError(error)}`,
    );
  });
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}
