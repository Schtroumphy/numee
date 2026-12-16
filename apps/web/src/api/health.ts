import { useQuery } from '@tanstack/react-query';
import { healthResponseSchema, type HealthResponse } from '@numee/shared';
import { apiGet, type ApiRequestError } from './client';

export const HEALTH_REFRESH_MS = 30_000;

/** État du serveur (`GET /api/health`), rafraîchi périodiquement. */
export function useHealth() {
  return useQuery<HealthResponse, ApiRequestError>({
    queryKey: ['health'],
    queryFn: () => apiGet('/health', healthResponseSchema),
    refetchInterval: HEALTH_REFRESH_MS,
  });
}
