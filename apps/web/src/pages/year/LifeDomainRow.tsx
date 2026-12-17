import type { DragEvent } from 'react';
import type { LifeDomainOutput } from '@numee/shared';
import { Button } from '../../components/ui/Button';
import { format, t } from '../../i18n';

interface LifeDomainRowProps {
  readonly domain: LifeDomainOutput;
  readonly index: number;
  readonly total: number;
  /** Un formulaire ou une confirmation est ouvert : les actions des autres lignes sont masquées. */
  readonly locked: boolean;
  readonly onMove: (direction: 'up' | 'down') => void;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
  readonly onDragStart: (index: number) => void;
  readonly onDragEnd: () => void;
  readonly onDrop: (index: number) => void;
}

const label = (key: Parameters<typeof t>[0], name: string) => format(key, { name });

/** Ligne d'un domaine : pastille, nom et actions. Les boutons clavier sont la référence du réordonnancement. */
export function LifeDomainRow({
  domain,
  index,
  total,
  locked,
  onMove,
  onEdit,
  onDelete,
  onDragStart,
  onDragEnd,
  onDrop,
}: LifeDomainRowProps) {
  const handleDragStart = (event: DragEvent<HTMLLIElement>) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', domain.id);
    onDragStart(index);
  };
  return (
    <li
      draggable={!locked}
      onDragStart={handleDragStart}
      onDragEnd={onDragEnd}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        // Ignore les dépôts qui ne viennent pas d'une ligne (fichier, texte externe).
        if (event.dataTransfer.types.includes('text/plain')) onDrop(index);
      }}
      title={t('lifeDomains.row.drag')}
      className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-3"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg text-ink"
      >
        {domain.emoji ?? [...domain.name][0]?.toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 font-medium text-ink">{domain.name}</span>
      {locked ? null : (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={index === 0}
            aria-label={label('lifeDomains.row.moveUp', domain.name)}
            onClick={() => onMove('up')}
          >
            {t('lifeDomains.row.up')}
          </Button>
          <Button
            variant="secondary"
            disabled={index === total - 1}
            aria-label={label('lifeDomains.row.moveDown', domain.name)}
            onClick={() => onMove('down')}
          >
            {t('lifeDomains.row.down')}
          </Button>
          <Button
            variant="secondary"
            aria-label={label('lifeDomains.row.edit', domain.name)}
            onClick={onEdit}
          >
            {t('lifeDomains.row.editShort')}
          </Button>
          <Button
            variant="secondary"
            aria-label={label('lifeDomains.row.remove', domain.name)}
            onClick={onDelete}
          >
            {t('lifeDomains.row.removeShort')}
          </Button>
        </div>
      )}
    </li>
  );
}
