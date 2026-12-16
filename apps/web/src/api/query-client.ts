import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { purgeOtherQueries } from './auth';
import { ApiRequestError } from './client';

const SESSION_KEY = ['session'] as const;

/** 401 d'une route métier (hors `/auth/*`) : la session en cache n'est plus valide. */
function isExpiredSession(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 401 &&
    error.path !== null &&
    !error.path.startsWith('/auth/')
  );
}

/**
 * Client de requêtes unique. Sur un 401 hors `/auth/*` (cookie expiré ou révoqué), la session en
 * cache passe à `null` : `RequireAuth` redirige alors vers `/connexion?retour=…`. Pas de boucle :
 * `/auth/get-session` et les mutations d'authentification sont exclues, et l'écriture est
 * idempotente (aucun effet si la session est déjà `null`).
 */
export function createQueryClient(defaultOptions?: ConstructorParameters<typeof QueryClient>[0]) {
  const expire = (error: unknown) => {
    if (!isExpiredSession(error)) return;
    if (client.getQueryData(SESSION_KEY) === null) return;
    client.setQueryData(SESSION_KEY, null);
    purgeOtherQueries(client);
  };
  const client: QueryClient = new QueryClient({
    ...defaultOptions,
    queryCache: new QueryCache({ onError: expire }),
    mutationCache: new MutationCache({ onError: expire }),
  });
  return client;
}
