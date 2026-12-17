import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createAnnualGoalSchema, type LifeDomainOutput } from '@numee/shared';
import { Button } from '../../components/ui/Button';
import { ErrorIcon } from '../../components/ui/ErrorIcon';
import { Field } from '../../components/ui/Field';
import { FormError } from '../../components/ui/FormError';
import { t } from '../../i18n';
import { IMAGE_ACCEPT } from './GoalImageDropzone';

export interface GoalFormValues {
  readonly domainId: string;
  readonly title: string;
  readonly description: string | null;
  readonly progress: number;
  /** Image choisie à la création (envoyée juste après la création). */
  readonly imageFile: File | null;
}

interface GoalFormProps {
  readonly year: number;
  readonly domains: readonly LifeDomainOutput[];
  readonly initial?: Omit<GoalFormValues, 'imageFile'>;
  /** Envoie les valeurs validées ; renvoie un message d'erreur, ou `null` en cas de succès. */
  readonly onSubmit: (values: GoalFormValues) => Promise<string | null>;
  readonly onCancel: () => void;
}

type FieldName = 'title' | 'domainId' | 'description' | 'progress';
type Errors = Partial<Record<FieldName, string>>;

const CHOSEN_DOMAIN_ID = '00000000-0000-4000-8000-000000000000';

const ORDER: readonly FieldName[] = ['title', 'domainId', 'description', 'progress'];

/** Formulaire de création et de modification d'un objectif (validation par les schémas partagés). */
export function GoalForm({ year, domains, initial, onSubmit, onCancel }: GoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [domainId, setDomainId] = useState(initial?.domainId ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [progress, setProgress] = useState(String(initial?.progress ?? 0));
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const domainRef = useRef<HTMLSelectElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const progressRef = useRef<HTMLInputElement>(null);
  const selectId = useId();
  const descriptionId = useId();
  const imageId = useId();
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const editing = initial !== undefined;
  const formTitle = editing ? t('goals.form.editTitle') : t('goals.form.createTitle');
  const progressNumber = progress.trim() === '' ? Number.NaN : Number(progress);
  const firstError = ORDER.find((name) => errors[name]);
  // La valeur invalide n'est jamais corrigée : le curseur affiche la dernière valeur valide.
  const sliderValue = Number.isFinite(progressNumber)
    ? Math.min(100, Math.max(0, Math.round(progressNumber)))
    : 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setFormError(null);
    const parsed = createAnnualGoalSchema.safeParse({
      year,
      // L'API reste l'autorité sur l'identifiant : ici on contrôle seulement qu'un domaine est choisi.
      domainId: domainId === '' ? '' : CHOSEN_DOMAIN_ID,
      title,
      description,
      progress: progressNumber,
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'title' || key === 'domainId' || key === 'description' || key === 'progress') {
          next[key] ??= issue.message;
        }
      }
      setErrors(next);
      const first = ORDER.find((name) => next[name]);
      const target = {
        title: titleRef,
        domainId: domainRef,
        description: descriptionRef,
        progress: progressRef,
      }[first ?? 'title'];
      if (first) target.current?.focus();
      return;
    }
    setErrors({});
    submitting.current = true;
    setPending(true);
    try {
      const message = await onSubmit({
        domainId,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        progress: parsed.data.progress ?? 0,
        imageFile,
      });
      if (message) setFormError(message);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };

  const errorText = (name: FieldName) =>
    errors[name] ? (
      <p
        id={`${selectId}-${name}-error`}
        role={firstError === name ? 'alert' : undefined}
        className="flex items-start gap-2 text-sm font-medium text-error"
      >
        <ErrorIcon />
        <span>{errors[name]}</span>
      </p>
    ) : null;

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      aria-label={formTitle}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <h3 className="font-semibold text-ink">{formTitle}</h3>
      <Field
        label={t('goals.form.titleLabel')}
        value={title}
        maxLength={120}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
        announce={firstError === 'title'}
        inputRef={titleRef}
        autoComplete="off"
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={selectId} className="font-medium text-ink">
          {t('goals.form.domainLabel')}
        </label>
        <select
          id={selectId}
          ref={domainRef}
          value={domainId}
          onChange={(event) => setDomainId(event.target.value)}
          aria-invalid={errors.domainId ? true : undefined}
          aria-describedby={errors.domainId ? `${selectId}-domainId-error` : undefined}
          className={`min-h-11 rounded-control bg-surface px-3 text-ink ${
            errors.domainId ? 'border-2 border-error' : 'border border-border'
          }`}
        >
          <option value="">{t('goals.form.domainPlaceholder')}</option>
          {domains.map((domain) => (
            <option key={domain.id} value={domain.id}>
              {domain.emoji ? `${domain.emoji} ${domain.name}` : domain.name}
            </option>
          ))}
        </select>
        {errorText('domainId')}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={descriptionId} className="font-medium text-ink">
          {t('goals.form.descriptionLabel')}
        </label>
        <textarea
          id={descriptionId}
          ref={descriptionRef}
          value={description}
          maxLength={2000}
          rows={3}
          onChange={(event) => setDescription(event.target.value)}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? `${selectId}-description-error` : undefined}
          className={`rounded-control bg-surface px-3 py-2 text-ink ${
            errors.description ? 'border-2 border-error' : 'border border-border'
          }`}
        />
        {errorText('description')}
      </div>
      <Field
        label={t('goals.form.progressLabel')}
        type="number"
        min={0}
        max={100}
        step={1}
        value={progress}
        onChange={(event) => setProgress(event.target.value)}
        error={errors.progress}
        announce={firstError === 'progress'}
        inputRef={progressRef}
      />
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={sliderValue}
        aria-label={t('goals.form.progressSliderLabel')}
        onChange={(event) => setProgress(event.target.value)}
        className="w-full accent-accent"
      />
      {editing ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={imageId} className="font-medium text-ink">
            {t('goals.form.imageLabel')}
          </label>
          <input
            id={imageId}
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
            className="text-ink"
          />
        </div>
      )}
      {formError ? <FormError message={formError} /> : null}
      <div className="flex gap-2">
        <Button type="submit" busy={pending}>
          {pending
            ? t('goals.form.saving')
            : editing
              ? t('goals.form.save')
              : t('goals.form.create')}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('goals.form.cancel')}
        </Button>
      </div>
    </form>
  );
}
