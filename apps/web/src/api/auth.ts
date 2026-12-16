import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  sessionOrNullSchema,
  sessionResponseSchema,
  signOutResponseSchema,
  type SessionOrNull,
  type SignInInput,
  type SignUpInput,
} from '@numee/shared';
import { apiGet, apiPost, type ApiRequestError } from './client';

export const SESSION_QUERY_KEY = ['session'] as const;
export const SESSION_STALE_MS = 5 * 60_000;

/** Session courante (`GET /auth/get-session`) : `null` sans session. Source unique (ADR 0008). */
export function useSession() {
  return useQuery<SessionOrNull, ApiRequestError>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: () => apiGet('/auth/get-session', sessionOrNullSchema),
    retry: false,
    staleTime: SESSION_STALE_MS,
    refetchOnWindowFocus: true,
  });
}

/** Connexion : met la session en cache à la réussite. */
export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation<SessionOrNull, ApiRequestError, SignInInput>({
    mutationFn: (input) => apiPost('/auth/sign-in/email', input, sessionResponseSchema),
    onSuccess: (session) => queryClient.setQueryData(SESSION_QUERY_KEY, session),
  });
}

/** Inscription : met la session en cache à la réussite. */
export function useSignUp() {
  const queryClient = useQueryClient();
  return useMutation<SessionOrNull, ApiRequestError, SignUpInput>({
    mutationFn: (input) => apiPost('/auth/sign-up/email', input, sessionResponseSchema),
    onSuccess: (session) => queryClient.setQueryData(SESSION_QUERY_KEY, session),
  });
}

/** Déconnexion : vide tout le cache (aucune donnée ne survit au compte) puis marque la session absente. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation<{ success: true }, ApiRequestError, void>({
    mutationFn: () => apiPost('/auth/sign-out', {}, signOutResponseSchema),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData<SessionOrNull>(SESSION_QUERY_KEY, null);
    },
  });
}
