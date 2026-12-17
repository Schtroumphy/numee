import { useEffect, useId, useRef, useState } from 'react';
import type { AnnualGoalOutput } from '@numee/shared';
import { useArchiveGoal } from '../../api/annual-goals';
import { Button } from '../../components/ui/Button';
import { FormError } from '../../components/ui/FormError';
import { format, t } from '../../i18n';

interface ArchiveGoalDialogProps {
  readonly goal: AnnualGoalOutput;
  readonly onClose: () => void;
  readonly onArchived: () => void;
}

const FOCUSABLE = 'button:not([disabled])';

/** Confirmation d'archivage : focus piégé, Échap annule, focus initial sur « Annuler ». */
export function ArchiveGoalDialog({ goal, onClose, onArchived }: ArchiveGoalDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const archive = useArchiveGoal();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('button[data-cancel]')?.focus();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const confirm = () => {
    setMessage(null);
    archive.mutate(goal.id, {
      onSuccess: onArchived,
      onError: (error) => {
        setMessage(error.message);
        if (error.status === 404) onArchived();
      },
    });
  };

  return (
    <div
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-card border-2 border-border bg-surface p-4"
    >
      <h3 id={titleId} className="font-semibold text-ink">
        {format('goals.archiveDialog.title', { title: goal.title })}
      </h3>
      {message ? <FormError message={message} /> : null}
      <div className="flex gap-2">
        <Button onClick={confirm} busy={archive.isPending}>
          {archive.isPending
            ? t('goals.archiveDialog.archiving')
            : t('goals.archiveDialog.confirm')}
        </Button>
        <Button variant="secondary" onClick={onClose} data-cancel="">
          {t('goals.archiveDialog.cancel')}
        </Button>
      </div>
    </div>
  );
}
