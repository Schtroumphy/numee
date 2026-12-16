import type { FastifyRequest } from 'fastify';
import type { Database } from '@numee/db';
import { UnauthorizedError } from './errors.js';
import { createRepositories, type Repositories } from './repositories/index.js';

/** Utilisateur courant tel que fourni par la session (Better Auth en rgv.6). */
export interface SessionUser {
  id: string;
}

/** Point d'injection : retrouve l'utilisateur courant depuis la requête (cookie de session), ou `null`. */
export type SessionResolver = (request: FastifyRequest) => Promise<SessionUser | null>;

/** Résolveur par défaut : aucune session, jamais d'utilisateur de repli (même en développement). */
export const noSession: SessionResolver = () => Promise.resolve(null);

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
    repos: Repositories | null;
  }
}

/** Hook `preValidation` : 401 sans utilisateur courant, sinon pose `request.user` et `request.repos`. */
export function createRequireUser(resolveSession: SessionResolver, db: Database) {
  return async function requireUser(request: FastifyRequest): Promise<void> {
    const user = await resolveSession(request);
    if (!user?.id) throw new UnauthorizedError();
    request.user = { id: user.id };
    request.repos = createRepositories(db, user.id);
  };
}

/** Repositories de l'utilisateur courant ; échoue en 401 si la route n'est pas protégée. */
export function reposOf(request: FastifyRequest): Repositories {
  if (!request.repos) throw new UnauthorizedError();
  return request.repos;
}
