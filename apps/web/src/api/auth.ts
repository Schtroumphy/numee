import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  sessionOrNullSchema,
  sessionResponseSchema,
  signOutResponseSchema,
  type SessionOrNull,
  type SignInInput,
  type SignUpInput,
} from '@numee/shared';
import { apiGet, apiPost, ApiRequestError } from './client';

export const SESSION_QUERY_KEY = ['session'] as const;
export const SESSION_STALE_MS = 5 * 60_000;

/** Session courante (`GET /auth/get-session`) : `null` sans session. Source unique (ADR 0008). */
export function useSession() {
  const queryClient = useQueryClient();
  return useQuery<SessionOrNull, ApiRequestError>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async () => {
      const previous = queryClient.getQueryData<SessionOrNull>(SESSION_QUERY_KEY);
      const next = await apiGet('/auth/get-session', sessionOrNullSchema);
      // Changement d'identité (autre compte, ou retour après expiration) : purge avant d'exposer la session.
      if (previous !== undefined && previous?.user.id !== next?.user.id)
        purgeOtherQueries(queryClient);
      return next;
    },
    retry: false,
    staleTime: SESSION_STALE_MS,
    refetchOnWindowFocus: true,
  });
}

/** Remplace tout le cache par la seule session : aucune donnée d'un compte ne survit à un changement de compte. */
export function resetCacheTo(queryClient: QueryClient, session: SessionOrNull): void {
  // Session d'abord : les observateurs de `useSession` la voient avant que le reste soit retiré.
  queryClient.setQueryData<SessionOrNull>(SESSION_QUERY_KEY, session);
  purgeOtherQueries(queryClient);
}

/** Annule et retire toutes les requêtes sauf la session. */
export function purgeOtherQueries(queryClient: QueryClient): void {
  void queryClient.cancelQueries({ predicate: (query) => !isSessionQuery(query.queryKey) });
  queryClient.removeQueries({ predicate: (query) => !isSessionQuery(query.queryKey) });
}

function isSessionQuery(key: readonly unknown[]): boolean {
  return key[0] === SESSION_QUERY_KEY[0];
}

/** Une erreur dont l'issue côté serveur est incertaine (réseau, 5xx, réponse illisible) : le cookie a pu être posé. */
function isAmbiguous(error: ApiRequestError): boolean {
  return error.status === null || error.status >= 500 || error.status < 400;
}

/** Relit la session après une erreur ambiguë, avant d'afficher quoi que ce soit. */
function recheckSession(queryClient: QueryClient, error: ApiRequestError): Promise<void> {
  if (!isAmbiguous(error)) return Promise.resolve();
  return queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }).catch(() => undefined);
}

/** Connexion : remplace le cache par la session à la réussite. */
export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation<SessionOrNull, ApiRequestError, SignInInput>({
    mutationFn: (input) => apiPost('/auth/sign-in/email', input, sessionResponseSchema),
    onSuccess: (session) => resetCacheTo(queryClient, session),
    onError: (error) => recheckSession(queryClient, error),
  });
}

/** Inscription : remplace le cache par la session à la réussite. */
export function useSignUp() {
  const queryClient = useQueryClient();
  return useMutation<SessionOrNull, ApiRequestError, SignUpInput>({
    mutationFn: (input) => apiPost('/auth/sign-up/email', input, sessionResponseSchema),
    onSuccess: (session) => resetCacheTo(queryClient, session),
    onError: (error) => recheckSession(queryClient, error),
  });
}

/**
 * Déconnexion : vide le cache (aucune donnée ne survit au compte) et marque la session absente.
 * Un 401 (session déjà expirée) vaut succès : la personne est bien déconnectée.
 */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation<{ success: true }, ApiRequestError, void>({
    mutationFn: async () => {
      try {
        return await apiPost('/auth/sign-out', {}, signOutResponseSchema);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) return { success: true };
        throw error;
      }
    },
    onSuccess: () => resetCacheTo(queryClient, null),
  });
}
