import type { Database } from '@numee/db';
import { createLifeDomainsRepository } from './life-domains.js';
import { createUserSettingsRepository } from './user-settings.js';

/**
 * Point d'accès unique aux données métier. Construit pour un utilisateur donné : tout
 * repository ajouté ici hérite de la règle « toujours filtré par user_id ».
 */
export function createRepositories(db: Database, userId: string) {
  if (typeof userId !== 'string' || userId === '') {
    throw new Error('createRepositories : un utilisateur courant est requis.');
  }
  return {
    userSettings: createUserSettingsRepository(db, userId),
    lifeDomains: createLifeDomainsRepository(db, userId),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
