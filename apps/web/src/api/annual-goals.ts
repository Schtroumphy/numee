import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GOAL_IMAGE_META, checkGoalImage, type GoalImageFormat } from '@numee/domain';
import {
  annualGoalListSchema,
  annualGoalSchema,
  type AnnualGoalOutput,
  type CreateAnnualGoalInput,
  type UpdateGoalBody,
} from '@numee/shared';
import {
  apiDeleteJson,
  apiGet,
  apiPatch,
  apiPost,
  apiPostAction,
  apiPutBinary,
  ApiRequestError,
  IMAGE_REJECTED_CODE,
} from './client';
import { t } from '../i18n';

export const ANNUAL_GOALS_KEY = ['annual-goals'] as const;
export const GOAL_ARCHIVED_CODE = 'goal_archived';

/** Objectifs (actifs et archivés) d'une année ; le web les sépare par `status`. */
export function useAnnualGoals(year: number) {
  return useQuery<AnnualGoalOutput[], ApiRequestError>({
    queryKey: [...ANNUAL_GOALS_KEY, year],
    queryFn: () => apiGet(`/annual-goals?year=${year}&includeArchived=true`, annualGoalListSchema),
  });
}

function useInvalidating<TVars>(fn: (vars: TVars) => Promise<AnnualGoalOutput>) {
  const queryClient = useQueryClient();
  return useMutation<AnnualGoalOutput, ApiRequestError, TVars>({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ANNUAL_GOALS_KEY }),
  });
}

export const useCreateGoal = () =>
  useInvalidating((input: CreateAnnualGoalInput) =>
    apiPost('/annual-goals', input, annualGoalSchema),
  );

export const useUpdateGoal = () =>
  useInvalidating(({ id, patch }: { id: string; patch: UpdateGoalBody }) =>
    apiPatch(`/annual-goals/${id}`, patch, annualGoalSchema),
  );

export const useArchiveGoal = () =>
  useInvalidating((id: string) => apiPostAction(`/annual-goals/${id}/archive`, annualGoalSchema));

export const useUnarchiveGoal = () =>
  useInvalidating((id: string) => apiPostAction(`/annual-goals/${id}/unarchive`, annualGoalSchema));

export const useRemoveGoalImage = () =>
  useInvalidating((id: string) => apiDeleteJson(`/annual-goals/${id}/image`, annualGoalSchema));

export const useSetGoalImage = () =>
  useInvalidating(({ id, file }: { id: string; file: File }) => uploadGoalImage(id, file));

/** Lit les premiers octets et applique les règles du domaine (même verdict que le serveur). */
export async function checkImageFile(
  file: File,
): Promise<{ ok: true; format: GoalImageFormat } | { ok: false }> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const check = checkGoalImage(head, file.size);
  return check.ok ? { ok: true, format: check.format } : { ok: false };
}

/** Contrôle local (aucun appel si refusé), puis PUT binaire avec le type issu de la signature. */
export async function uploadGoalImage(id: string, file: File): Promise<AnnualGoalOutput> {
  const check = await checkImageFile(file);
  if (!check.ok) {
    throw new ApiRequestError(t('goals.errors.imageRejected'), null, IMAGE_REJECTED_CODE);
  }
  return apiPutBinary(
    `/annual-goals/${id}/image`,
    file,
    GOAL_IMAGE_META[check.format].mime,
    annualGoalSchema,
  );
}
