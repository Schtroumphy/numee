import type { FastifyRequest } from 'fastify';
import type { SessionResolver } from '../session.js';
import type { Auth } from './auth.js';

/**
 * Résolveur de session branché sur Better Auth. Seul le cookie est transmis : l'identité vient
 * de la session en base, jamais d'un en-tête ou d'un corps fournis par le client.
 */
export function createSessionResolver(auth: Pick<Auth, 'api'>): SessionResolver {
  return async (request: FastifyRequest) => {
    const headers = new Headers();
    const cookie = request.headers.cookie;
    if (cookie) headers.set('cookie', cookie);
    const result = await auth.api.getSession({ headers });
    return result?.user.id ? { id: result.user.id } : null;
  };
}
