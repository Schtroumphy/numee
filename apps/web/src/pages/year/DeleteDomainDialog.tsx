import { useEffect, useId, useRef, useState } from 'react';
import type { LifeDomainOutput } from '@numee/shared';
import {
  DOMAIN_IN_USE_CODE,
  LAST_DOMAIN_WITH_GOALS_CODE,
  useDeleteLifeDomain,
} from '../../api/life-domains';
import { Button } from '../../components/ui/Button';
import { FormError } from '../../components/ui/FormError';
import { format, t } from '../../i18n';

interface DeleteDomainDialogProps {
  readonly domain: LifeDomainOutput;
  readonly others: readonly LifeDomainOutput[];
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}

const FOCUSABLE = 'button:not([disabled]), select:not([disabled])';

/** Confirmation de suppression ; propose la destination des objectifs si le domaine en contient. */
export function DeleteDomainDialog({
  domain,
  others,
  onClose,
  onDeleted,
}: DeleteDomainDialogProps) {
  const titleId = useId();
  const selectId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const remove = useDeleteLifeDomain();
  const [needsTarget, setNeedsTarget] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    // Focus initial sur « Annuler » (dernier bouton) : l'action destructive n'est jamais la valeur par défaut.
    dialogRef.current?.querySelector<HTMLElement>('button[data-cancel]')?.focus();
  }, []);

  // Échap ferme ; Tab reste dans le dialogue (piège de focus).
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
    remove.mutate(
      { id: domain.id, ...(needsTarget ? { moveGoalsTo: target } : {}) },
      {
        onSuccess: onDeleted,
        onError: (error) => {
          setMessage(error.message);
          // Domaine déjà supprimé ailleurs : rien à confirmer, on referme.
          if (error.status === 404) onDeleted();
          if (error.code === DOMAIN_IN_USE_CODE) setNeedsTarget(true);
          if (error.code === LAST_DOMAIN_WITH_GOALS_CODE) setBlocked(true);
        },
      },
    );
  };

  // Le bouton désactivé pendant l'envoi fait perdre le focus : on le ramène sur « Annuler » à la fin.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !remove.isPending) {
      const dialog = dialogRef.current;
      if (dialog && !dialog.contains(document.activeElement)) {
        dialog.querySelector<HTMLElement>('button[data-cancel]')?.focus();
      }
    }
    wasPending.current = remove.isPending;
  }, [remove.isPending]);

  const confirmDisabled = blocked || (needsTarget && target === '');

  return (
    <div
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-card border-2 border-border bg-surface p-4"
    >
      <h3 id={titleId} className="font-semibold text-ink">
        {format('lifeDomains.delete.title', { name: domain.name })}
      </h3>
      <p className="text-ink-muted">{t('lifeDomains.delete.description')}</p>
      {message ? <FormError message={message} /> : null}
      {needsTarget && !blocked ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="font-medium text-ink">
            {t('lifeDomains.delete.moveLabel')}
          </label>
          <select
            id={selectId}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className="min-h-11 rounded-control border border-border bg-surface px-3 text-ink"
          >
            <option value="">{t('lifeDomains.delete.movePlaceholder')}</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {other.emoji ? `${other.emoji} ${other.name}` : other.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button onClick={confirm} busy={remove.isPending} disabled={confirmDisabled}>
          {remove.isPending ? t('lifeDomains.delete.deleting') : t('lifeDomains.delete.confirm')}
        </Button>
        <Button variant="secondary" onClick={onClose} data-cancel="">
          {t('lifeDomains.delete.cancel')}
        </Button>
      </div>
    </div>
  );
}
