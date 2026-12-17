import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  lifeDomainListSchema,
  lifeDomainSchema,
  type CreateLifeDomainInput,
  type LifeDomainOutput,
  type UpdateLifeDomainInput,
} from '@numee/shared';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, type ApiRequestError } from './client';

export const LIFE_DOMAINS_KEY = ['life-domains'] as const;

/** Code de l'API : la liste envoyée au réordonnancement est périmée. */
export const INVALID_REORDER_CODE = 'invalid_reorder';
/** Codes de l'API : suppression refusée tant que des objectifs restent. */
export const DOMAIN_IN_USE_CODE = 'life_domain_in_use';
export const LAST_DOMAIN_WITH_GOALS_CODE = 'life_domain_last_with_goals';

/** Domaines de vie de l'utilisatrice, dans l'ordre d'affichage (`GET /api/life-domains`). */
export function useLifeDomains() {
  return useQuery<LifeDomainOutput[], ApiRequestError>({
    queryKey: LIFE_DOMAINS_KEY,
    queryFn: () => apiGet('/life-domains', lifeDomainListSchema),
  });
}

export function useCreateLifeDomain() {
  const queryClient = useQueryClient();
  return useMutation<LifeDomainOutput, ApiRequestError, CreateLifeDomainInput>({
    mutationFn: (input) => apiPost('/life-domains', input, lifeDomainSchema),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIFE_DOMAINS_KEY }),
  });
}

export function useUpdateLifeDomain() {
  const queryClient = useQueryClient();
  return useMutation<
    LifeDomainOutput,
    ApiRequestError,
    { id: string; patch: UpdateLifeDomainInput }
  >({
    mutationFn: ({ id, patch }) => apiPatch(`/life-domains/${id}`, patch, lifeDomainSchema),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIFE_DOMAINS_KEY }),
  });
}

/** Réordonne avec mise à jour optimiste ; rollback puis rechargement en cas d'erreur. */
export function useReorderLifeDomains() {
  const queryClient = useQueryClient();
  return useMutation<
    LifeDomainOutput[],
    ApiRequestError,
    string[],
    { previous: LifeDomainOutput[] | undefined }
  >({
    mutationFn: (ids) => apiPut('/life-domains/order', { ids }, lifeDomainListSchema),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: LIFE_DOMAINS_KEY });
      const previous = queryClient.getQueryData<LifeDomainOutput[]>(LIFE_DOMAINS_KEY);
      if (previous) {
        const byId = new Map(previous.map((domain) => [domain.id, domain]));
        const next = ids.flatMap((id, position) => {
          const domain = byId.get(id);
          return domain ? [{ ...domain, position }] : [];
        });
        queryClient.setQueryData(LIFE_DOMAINS_KEY, next);
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(LIFE_DOMAINS_KEY, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIFE_DOMAINS_KEY }),
  });
}

export function useDeleteLifeDomain() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiRequestError, { id: string; moveGoalsTo?: string }>({
    mutationFn: ({ id, moveGoalsTo }) =>
      apiDelete(
        `/life-domains/${id}${moveGoalsTo ? `?moveGoalsTo=${encodeURIComponent(moveGoalsTo)}` : ''}`,
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LIFE_DOMAINS_KEY }),
  });
}
