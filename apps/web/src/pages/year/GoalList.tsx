import type { ReactNode } from 'react';
import type { AnnualGoalOutput, LifeDomainOutput } from '@numee/shared';
import { groupGoalsByDomain } from '@numee/domain';
import { t } from '../../i18n';

interface GoalListProps {
  readonly goals: readonly AnnualGoalOutput[];
  readonly domains: readonly LifeDomainOutput[];
  readonly renderItem: (goal: AnnualGoalOutput) => ReactNode;
}

/** Vue liste : mêmes objectifs, même ordre que le vision board, sans intitulés de groupe. */
export function GoalList({ goals, domains, renderItem }: GoalListProps) {
  const { groups, orphans } = groupGoalsByDomain(goals, domains);
  const ordered = [...groups.flatMap((group) => group.goals), ...orphans];
  return (
    <ul aria-label={t('goals.listLabel')} className="flex flex-col gap-3">
      {ordered.map(renderItem)}
    </ul>
  );
}
