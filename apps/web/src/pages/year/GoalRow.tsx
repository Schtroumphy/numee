import type { AnnualGoalOutput, LifeDomainOutput } from '@numee/shared';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { format } from '../../i18n';
import { GoalActions } from './GoalActions';
import { GoalImageDropzone } from './GoalImageDropzone';
import { GoalVisual } from './GoalVisual';

interface GoalRowProps {
  readonly goal: AnnualGoalOutput;
  readonly domain: LifeDomainOutput | undefined;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
}

/** Ligne de la vue liste : vignette ou emoji, titre, domaine, description, progression, actions. */
export function GoalRow({ goal, domain, onEdit, onArchive }: GoalRowProps) {
  const emoji = domain?.emoji ?? null;
  return (
    <li className="relative rounded-card border border-border bg-surface p-3">
      <GoalImageDropzone
        goal={goal}
        emoji={emoji}
        visual={
          <div className="flex flex-wrap items-center gap-4">
            <GoalVisual title={goal.title} imageUrl={goal.imageUrl} emoji={emoji} size="small" />
            <div className="min-w-0 flex-1 basis-48">
              <h3 title={goal.title} className="truncate font-semibold text-ink">
                {goal.title}
              </h3>
              {domain ? (
                <p className="truncate text-sm text-ink-muted">
                  {format('goals.domain', { name: domain.name })}
                </p>
              ) : null}
              {goal.description ? (
                <p className="truncate text-sm text-ink">{goal.description}</p>
              ) : null}
            </div>
            <ProgressBar
              className="w-48 shrink-0"
              value={goal.progress}
              label={format('goals.progressLabel', { title: goal.title })}
              valueText={format('goals.progressText', { value: String(goal.progress) })}
            />
            <GoalActions goal={goal} onEdit={onEdit} onArchive={onArchive} stretchEdit />
          </div>
        }
      />
    </li>
  );
}
