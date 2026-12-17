import type { ReactNode } from 'react';
import type { AnnualGoalOutput, LifeDomainOutput } from '@numee/shared';
import { groupGoalsByDomain } from '@numee/domain';
import { t } from '../../i18n';

interface GoalBoardProps {
  readonly goals: readonly AnnualGoalOutput[];
  readonly domains: readonly LifeDomainOutput[];
  readonly renderItem: (goal: AnnualGoalOutput) => ReactNode;
}

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4';

/** Vision board : tuiles regroupées par domaine (ordre des domaines), groupes vides absents. */
export function GoalBoard({ goals, domains, renderItem }: GoalBoardProps) {
  const { groups, orphans } = groupGoalsByDomain(goals, domains);
  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ domain, goals: items }) => (
        <section
          key={domain.id}
          aria-labelledby={`goal-group-${domain.id}`}
          className="flex flex-col gap-3"
        >
          <h3 id={`goal-group-${domain.id}`} className="text-lg font-semibold text-ink">
            <span aria-hidden="true">{domain.emoji} </span>
            {domain.name}
          </h3>
          <ul className={GRID}>{items.map(renderItem)}</ul>
        </section>
      ))}
      {orphans.length > 0 ? (
        <section aria-labelledby="goal-group-other" className="flex flex-col gap-3">
          <h3 id="goal-group-other" className="text-lg font-semibold text-ink">
            {t('goals.otherDomain')}
          </h3>
          <ul className={GRID}>{orphans.map(renderItem)}</ul>
        </section>
      ) : null}
    </div>
  );
}
