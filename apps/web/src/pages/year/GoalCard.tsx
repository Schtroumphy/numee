import type { AnnualGoalOutput, LifeDomainOutput } from '@numee/shared';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { format } from '../../i18n';
import { GoalActions } from './GoalActions';
import { GoalImageDropzone } from './GoalImageDropzone';
import { GoalVisual } from './GoalVisual';

interface GoalCardProps {
  readonly goal: AnnualGoalOutput;
  readonly domain: LifeDomainOutput | undefined;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
}

/** Tuile du vision board : visuel, titre (sous le visuel, contraste garanti), progression, actions. */
export function GoalCard({ goal, domain, onEdit, onArchive }: GoalCardProps) {
  const emoji = domain?.emoji ?? null;
  return (
    <li className="relative flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <GoalImageDropzone
        goal={goal}
        emoji={emoji}
        visual={
          <GoalVisual title={goal.title} imageUrl={goal.imageUrl} emoji={emoji} size="large" />
        }
      >
        <h4 title={goal.title} className="line-clamp-2 font-semibold text-ink">
          {goal.title}
        </h4>
        {domain ? <p className="sr-only">{format('goals.domain', { name: domain.name })}</p> : null}
        <ProgressBar
          value={goal.progress}
          label={format('goals.progressLabel', { title: goal.title })}
          valueText={format('goals.progressText', { value: String(goal.progress) })}
        />
        <GoalActions goal={goal} onEdit={onEdit} onArchive={onArchive} stretchEdit />
      </GoalImageDropzone>
    </li>
  );
}
