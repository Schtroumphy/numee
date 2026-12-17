import type { AnnualGoalOutput } from '@numee/shared';
import { Button } from '../../components/ui/Button';
import { format } from '../../i18n';

interface GoalActionsProps {
  readonly goal: AnnualGoalOutput;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
  /** Étire la zone cliquable de « Modifier » sur l'élément parent (`relative`) : tuile cliquable. */
  readonly stretchEdit?: boolean;
}

/** Boutons natifs Modifier / Archiver, communs aux tuiles et aux lignes. */
export function GoalActions({ goal, onEdit, onArchive, stretchEdit = false }: GoalActionsProps) {
  const vars = { title: goal.title };
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        className={stretchEdit ? 'after:absolute after:inset-0 after:content-[""]' : ''}
        onClick={onEdit}
      >
        {format('goals.edit', vars)}
      </Button>
      <Button
        variant="secondary"
        className="relative z-10"
        data-goal-archive={goal.id}
        onClick={onArchive}
      >
        {format('goals.archive', vars)}
      </Button>
    </div>
  );
}
