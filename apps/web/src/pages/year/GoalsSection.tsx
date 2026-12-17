import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GOAL_YEAR_MAX as YEAR_MAX, GOAL_YEAR_MIN as YEAR_MIN } from '@numee/shared';
import {
  useAnnualGoals,
  useCreateGoal,
  useSetGoalImage,
  useUnarchiveGoal,
  useUpdateGoal,
} from '../../api/annual-goals';
import { LIFE_DOMAINS_KEY, useLifeDomains } from '../../api/life-domains';
import { useSession } from '../../api/auth';
import { Button } from '../../components/ui/Button';
import { FormError } from '../../components/ui/FormError';
import { ViewToggle } from '../../components/ui/ViewToggle';
import { readGoalsView, writeGoalsView, type GoalsView } from '../../lib/view-preference';
import { format, t } from '../../i18n';
import { ArchiveGoalDialog } from './ArchiveGoalDialog';
import { GoalForm, type GoalFormValues } from './GoalForm';
import { GoalBoard } from './GoalBoard';
import { GoalCard } from './GoalCard';
import { GoalList } from './GoalList';
import { GoalRow } from './GoalRow';
import { GoalTile } from './GoalTile';
import { currentYear } from './progress';

type Editing = { readonly kind: 'new' } | { readonly kind: 'edit'; readonly id: string } | null;

/** Section « Objectifs » de la page Année : année affichée, liste, création, modification, archives. */
export function GoalsSection() {
  const [year, setYear] = useState(currentYear);
  const [editing, setEditing] = useState<Editing>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const userId = useSession().data?.user.id ?? null;
  const [viewState, setViewState] = useState<{ userId: string | null; view: GoalsView } | null>(
    null,
  );
  // Préférence lue pour l'utilisatrice courante ; un autre compte relit sa propre clé.
  const view: GoalsView =
    viewState && viewState.userId === userId
      ? viewState.view
      : userId
        ? readGoalsView(userId)
        : 'board';
  const changeView = (next: GoalsView) => {
    setViewState({ userId, view: next });
    if (userId) writeGoalsView(userId, next);
  };
  const domainsQuery = useLifeDomains();
  const query = useAnnualGoals(year);
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const unarchive = useUnarchiveGoal();
  const setImage = useSetGoalImage();
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const domains = domainsQuery.data;
  // Défense contre un cache ou une réponse d'une autre année.
  const goals = query.data?.filter((goal) => goal.year === year);
  const active = goals?.filter((goal) => goal.status === 'active') ?? [];
  const archived = goals?.filter((goal) => goal.status === 'archived') ?? [];
  const domainOf = (id: string) => domains?.find((domain) => domain.id === id);
  const canAdd = (domains?.length ?? 0) > 0;
  const archiving =
    archivingId !== null && active.some((goal) => goal.id === archivingId) ? archivingId : null;

  const translateError = (error: unknown): string => {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) {
      // Le domaine choisi a disparu : on recharge la liste des domaines.
      void queryClient.invalidateQueries({ queryKey: LIFE_DOMAINS_KEY });
      return t('goals.form.domainGone');
    }
    return error instanceof Error ? error.message : t('errors.generic');
  };

  const save = async (values: GoalFormValues): Promise<string | null> => {
    setNotice(null);
    try {
      if (editing?.kind === 'edit') {
        await update.mutateAsync({
          id: editing.id,
          patch: {
            domainId: values.domainId,
            title: values.title,
            description: values.description,
            progress: values.progress,
          },
        });
        setEditing(null);
        return null;
      }
      const created = await create.mutateAsync({
        year,
        domainId: values.domainId,
        title: values.title,
        progress: values.progress,
        ...(values.description !== null ? { description: values.description } : {}),
      });
      setEditing(null);
      if (values.imageFile) {
        try {
          await setImage.mutateAsync({ id: created.id, file: values.imageFile });
        } catch (error) {
          const detail = error instanceof Error ? error.message : '';
          setNotice(`${t('goals.errors.imageFailedAfterCreate')} ${detail}`.trim());
        }
      }
      return null;
    } catch (error) {
      return translateError(error);
    }
  };

  const closeArchive = useCallback(() => {
    const id = archivingId;
    setArchivingId(null);
    // Focus rendu au déclencheur une fois le dialogue démonté.
    if (id) {
      setTimeout(() => {
        document.querySelector<HTMLElement>(`[data-goal-archive="${id}"]`)?.focus();
      }, 0);
    }
  }, [archivingId]);

  const renderGoal = (goal: (typeof active)[number]) => {
    if (editing?.kind === 'edit' && editing.id === goal.id) {
      return (
        <li key={goal.id} className="col-span-full">
          <GoalForm
            year={year}
            domains={domains ?? []}
            initial={{
              domainId: goal.domainId,
              title: goal.title,
              description: goal.description,
              progress: goal.progress,
            }}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        </li>
      );
    }
    if (archiving === goal.id) {
      return (
        <li key={goal.id} className="col-span-full">
          <ArchiveGoalDialog
            goal={goal}
            onClose={closeArchive}
            onArchived={() => {
              setArchivingId(null);
              setTimeout(() => headingRef.current?.focus(), 0);
            }}
          />
        </li>
      );
    }
    const Item = view === 'board' ? GoalCard : GoalRow;
    return (
      <Item
        key={goal.id}
        goal={goal}
        domain={domainOf(goal.domainId)}
        onEdit={() => setEditing({ kind: 'edit', id: goal.id })}
        onArchive={() => setArchivingId(goal.id)}
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-ink">
        {t('goals.title')}
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={year <= YEAR_MIN}
          onClick={() => setYear((value) => Math.max(YEAR_MIN, value - 1))}
        >
          {t('goals.previousYear')}
        </Button>
        <p aria-live="polite" className="font-semibold text-ink">
          <span className="sr-only">{format('goals.yearLabelColon', {})}</span>
          {year}
        </p>
        <Button
          variant="secondary"
          disabled={year >= YEAR_MAX}
          onClick={() => setYear((value) => Math.min(YEAR_MAX, value + 1))}
        >
          {t('goals.nextYear')}
        </Button>
        <div className="ml-auto">
          <ViewToggle
            label={t('goals.view.label')}
            value={view}
            onChange={changeView}
            options={[
              { value: 'board', label: t('goals.view.board') },
              { value: 'list', label: t('goals.view.list') },
            ]}
          />
        </div>
      </div>

      {notice ? <FormError message={notice} /> : null}
      {query.isPending ? <p className="text-ink-muted">{t('goals.loading')}</p> : null}
      {query.isError ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={t('goals.loadError')} />
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {t('goals.retry')}
          </Button>
        </div>
      ) : null}

      {goals && active.length === 0 && editing?.kind !== 'new' ? (
        <p className="text-ink-muted">{t('goals.empty')}</p>
      ) : null}
      {active.length > 0 && domainsQuery.isError ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={t('goals.domainsLoadError')} />
          <Button variant="secondary" onClick={() => void domainsQuery.refetch()}>
            {t('goals.retry')}
          </Button>
        </div>
      ) : null}
      {active.length > 0 && domains && view === 'board' ? (
        <GoalBoard goals={active} domains={domains} renderItem={renderGoal} />
      ) : null}
      {active.length > 0 && domains && view === 'list' ? (
        <GoalList goals={active} domains={domains} renderItem={renderGoal} />
      ) : null}

      {editing?.kind === 'new' ? (
        <GoalForm
          year={year}
          domains={domains ?? []}
          onSubmit={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}
      {goals && editing?.kind !== 'new' ? (
        <div className="flex flex-col items-start gap-2">
          <Button
            ref={addRef}
            variant="secondary"
            disabled={!canAdd}
            onClick={() => setEditing({ kind: 'new' })}
          >
            {t('goals.add')}
          </Button>
          {domains && !canAdd ? (
            <p className="text-ink-muted">
              {t('goals.needDomain')}{' '}
              <a href="#domaines-de-vie" className="font-medium text-accent-strong underline">
                {t('goals.needDomainLink')}
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      {goals ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-expanded={showArchived}
            aria-controls="goals-archived"
            onClick={() => setShowArchived((value) => !value)}
            className="min-h-11 self-start rounded-control border border-border bg-surface px-4 font-medium text-ink hover:bg-accent-soft"
          >
            {format('goals.archives.toggleCount', { count: String(archived.length) })}
          </button>
          <div id="goals-archived" hidden={!showArchived}>
            {archived.length === 0 ? (
              <p className="text-ink-muted">{t('goals.archives.empty')}</p>
            ) : (
              <ul aria-label={t('goals.archives.toggle')} className="grid gap-3 sm:grid-cols-2">
                {archived.map((goal) => (
                  <GoalTile
                    key={goal.id}
                    goal={goal}
                    domain={domainOf(goal.domainId)}
                    archived
                    unarchiving={unarchive.isPending && unarchive.variables === goal.id}
                    onUnarchive={() => {
                      setNotice(null);
                      unarchive.mutate(goal.id, {
                        onError: (error) => setNotice(error.message),
                      });
                    }}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
