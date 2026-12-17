import { useEffect, useRef, useState } from 'react';
import type { LifeDomainOutput } from '@numee/shared';
import { moveId, moveToIndex } from '@numee/domain';
import {
  INVALID_REORDER_CODE,
  useCreateLifeDomain,
  useLifeDomains,
  useReorderLifeDomains,
  useUpdateLifeDomain,
} from '../../api/life-domains';
import { Button } from '../../components/ui/Button';
import { FormError } from '../../components/ui/FormError';
import { format, t } from '../../i18n';
import { DeleteDomainDialog } from './DeleteDomainDialog';
import { LifeDomainForm, type LifeDomainFormValues } from './LifeDomainForm';
import { LifeDomainRow } from './LifeDomainRow';

type Editing = { readonly kind: 'new' } | { readonly kind: 'edit'; readonly id: string } | null;

/** Section « Domaines de vie » de la page Année : liste, création, modification, ordre, suppression. */
export function LifeDomainsSection() {
  const query = useLifeDomains();
  const create = useCreateLifeDomain();
  const update = useUpdateLifeDomain();
  const reorder = useReorderLifeDomains();
  const [editingState, setEditing] = useState<Editing>(null);
  const [deletingId, setDeleting] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [deletedCount, setDeletedCount] = useState(0);
  const domainsRef = useRef<LifeDomainOutput[] | undefined>(undefined);
  const dragFrom = useRef<number | null>(null);
  const pendingFocus = useRef<{ id: string; direction: 'up' | 'down' } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const domains = query.data;
  // Un domaine supprimé ailleurs (autre onglet, 404) ne doit pas laisser l'écran verrouillé.
  const exists = (id: string) => domains?.some((domain) => domain.id === id) ?? false;
  const editing: Editing =
    editingState?.kind === 'edit' && !exists(editingState.id) ? null : editingState;
  const deleting = deletingId !== null && exists(deletingId) ? deletingId : null;

  // Après un déplacement, le focus reste sur le bouton utilisé (ou son opposé s'il vient d'être désactivé).
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || !domains) return;
    pendingFocus.current = null;
    const row = domains.findIndex((domain) => domain.id === target.id);
    const item = listRef.current?.querySelectorAll('li')[row];
    const buttons = item?.querySelectorAll<HTMLButtonElement>('button');
    const wanted = target.direction === 'up' ? buttons?.[0] : buttons?.[1];
    const other = target.direction === 'up' ? buttons?.[1] : buttons?.[0];
    (wanted?.disabled ? other : wanted)?.focus();
  }, [domains]);

  useEffect(() => {
    domainsRef.current = domains;
  }, [domains]);

  // Après une suppression : focus sur le titre de la section, ou sur « Ajouter » si la liste est vide.
  useEffect(() => {
    if (deletedCount === 0) return;
    (domainsRef.current?.length === 0 ? addRef : headingRef).current?.focus();
  }, [deletedCount]);

  const applyOrder = (ids: string[], moved: LifeDomainOutput, focus?: 'up' | 'down') => {
    if (!domains) return;
    setReorderError(null);
    if (focus) pendingFocus.current = { id: moved.id, direction: focus };
    const position = ids.indexOf(moved.id) + 1;
    setAnnouncement(
      format('lifeDomains.row.moved', {
        name: moved.name,
        position: String(position),
        total: String(ids.length),
      }),
    );
    reorder.mutate(ids, {
      onError: (error) => {
        setAnnouncement('');
        setReorderError(
          error.code === INVALID_REORDER_CODE
            ? t('lifeDomains.errors.reorderStale')
            : error.message,
        );
      },
    });
  };

  const move = (domain: LifeDomainOutput, direction: 'up' | 'down') => {
    if (!domains) return;
    const ids = moveId(
      domains.map((item) => item.id),
      domain.id,
      direction,
    );
    applyOrder(ids, domain, direction);
  };

  const drop = (to: number) => {
    const from = dragFrom.current;
    dragFrom.current = null;
    const moved = from === null ? undefined : domains?.[from];
    if (!domains || from === null || !moved || from === to) return;
    applyOrder(
      moveToIndex(
        domains.map((item) => item.id),
        from,
        to,
      ),
      moved,
    );
  };

  const save = async (values: LifeDomainFormValues): Promise<string | null> => {
    try {
      if (editing?.kind === 'edit') {
        await update.mutateAsync({ id: editing.id, patch: values });
      } else {
        await create.mutateAsync(values);
      }
      setEditing(null);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : t('errors.generic');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h2
        id="domaines-de-vie"
        ref={headingRef}
        tabIndex={-1}
        className="text-xl font-semibold text-ink"
      >
        {t('lifeDomains.title')}
      </h2>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {reorderError ? <FormError message={reorderError} /> : null}

      {query.isPending ? <p className="text-ink-muted">{t('lifeDomains.loading')}</p> : null}
      {query.isError ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={t('lifeDomains.loadError')} />
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {t('lifeDomains.retry')}
          </Button>
        </div>
      ) : null}

      {domains && domains.length === 0 && editing?.kind !== 'new' ? (
        <p className="text-ink-muted">{t('lifeDomains.empty')}</p>
      ) : null}

      {domains && domains.length > 0 ? (
        <ul ref={listRef} aria-label={t('lifeDomains.listLabel')} className="flex flex-col gap-2">
          {domains.map((domain, index) => {
            if (editing?.kind === 'edit' && editing.id === domain.id) {
              return (
                <li key={domain.id}>
                  <LifeDomainForm
                    initial={{ name: domain.name, emoji: domain.emoji }}
                    onSubmit={save}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              );
            }
            if (deleting === domain.id) {
              return (
                <li key={domain.id}>
                  <DeleteDomainDialog
                    domain={domain}
                    others={domains.filter((other) => other.id !== domain.id)}
                    onClose={() => setDeleting(null)}
                    onDeleted={() => {
                      setDeleting(null);
                      setDeletedCount((count) => count + 1);
                    }}
                  />
                </li>
              );
            }
            return (
              <LifeDomainRow
                key={domain.id}
                domain={domain}
                index={index}
                total={domains.length}
                locked={editing?.kind === 'edit' || deleting !== null}
                onMove={(direction) => move(domain, direction)}
                onEdit={() => setEditing({ kind: 'edit', id: domain.id })}
                onDelete={() => setDeleting(domain.id)}
                onDragStart={(from) => {
                  dragFrom.current = from;
                }}
                onDragEnd={() => {
                  dragFrom.current = null;
                }}
                onDrop={drop}
              />
            );
          })}
        </ul>
      ) : null}

      {editing?.kind === 'new' ? (
        <LifeDomainForm onSubmit={save} onCancel={() => setEditing(null)} />
      ) : null}
      {domains && editing?.kind !== 'new' ? (
        <div>
          <Button ref={addRef} variant="secondary" onClick={() => setEditing({ kind: 'new' })}>
            {t('lifeDomains.add')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
