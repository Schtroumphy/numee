import type { AnnualGoalOutput, LifeDomainOutput } from '@numee/shared';
import { apiUrl } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { format } from '../../i18n';
import { GoalImageDropzone } from './GoalImageDropzone';

interface GoalTileProps {
  readonly goal: AnnualGoalOutput;
  readonly domain: LifeDomainOutput | undefined;
  readonly archived?: boolean;
  readonly onEdit?: () => void;
  readonly onArchive?: () => void;
  readonly onUnarchive?: () => void;
  readonly unarchiving?: boolean;
}

/** Tuile d'objectif : image ou emoji, titre, domaine, description, progression (barre + texte). */
export function GoalTile({
  goal,
  domain,
  archived = false,
  onEdit,
  onArchive,
  onUnarchive,
  unarchiving = false,
}: GoalTileProps) {
  const vars = { title: goal.title };
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      {archived ? (
        goal.imageUrl ? (
          <img
            src={apiUrl(goal.imageUrl)}
            alt={goal.title}
            className="h-28 w-full rounded-control object-cover"
          />
        ) : null
      ) : (
        <GoalImageDropzone goal={goal} emoji={domain?.emoji ?? null} />
      )}
      <h3 className="text-lg font-semibold text-ink">{goal.title}</h3>
      {domain ? (
        <p className="text-sm text-ink-muted">{format('goals.domain', { name: domain.name })}</p>
      ) : null}
      {goal.description ? <p className="text-ink">{goal.description}</p> : null}
      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label={format('goals.progressLabel', vars)}
          aria-valuenow={goal.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3 flex-1 overflow-hidden rounded-control border border-border bg-canvas"
        >
          <div className="h-full bg-accent" style={{ width: `${goal.progress}%` }} />
        </div>
        <span className="text-sm font-medium text-ink">
          {format('goals.progressText', { value: String(goal.progress) })}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {archived ? (
          <Button variant="secondary" busy={unarchiving} onClick={onUnarchive}>
            {format('goals.archives.unarchive', vars)}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onEdit}>
              {format('goals.edit', vars)}
            </Button>
            <Button variant="secondary" data-goal-archive={goal.id} onClick={onArchive}>
              {format('goals.archive', vars)}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
