import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createLifeDomainSchema } from '@numee/shared';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FormError } from '../../components/ui/FormError';
import { t } from '../../i18n';

export interface LifeDomainFormValues {
  readonly name: string;
  readonly emoji: string | null;
}

interface LifeDomainFormProps {
  readonly initial?: { readonly name: string; readonly emoji: string | null };
  /** Envoie les valeurs validées ; renvoie un message d'erreur, ou `null` en cas de succès. */
  readonly onSubmit: (values: LifeDomainFormValues) => Promise<string | null>;
  readonly onCancel: () => void;
}

interface Errors {
  name?: string;
  emoji?: string;
}

/** Formulaire de création et de modification d'un domaine (validation par le schéma partagé). */
export function LifeDomainForm({ initial, onSubmit, onCancel }: LifeDomainFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emojiRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameRef.current?.focus();
  }, []);
  const title = initial ? t('lifeDomains.form.editTitle') : t('lifeDomains.form.createTitle');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setFormError(null);
    const parsed = createLifeDomainSchema.safeParse({ name, emoji });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] === 'emoji' ? 'emoji' : 'name';
        next[field] ??= issue.message;
      }
      setErrors(next);
      (next.name ? nameRef : emojiRef).current?.focus();
      return;
    }
    setErrors({});
    submitting.current = true;
    setPending(true);
    try {
      const message = await onSubmit({ name: parsed.data.name, emoji: parsed.data.emoji ?? null });
      if (message) setFormError(message);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      aria-label={title}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <Field
        label={t('lifeDomains.form.nameLabel')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        inputRef={nameRef}
        autoComplete="off"
      />
      <Field
        label={t('lifeDomains.form.emojiLabel')}
        hint={t('lifeDomains.form.emojiHint')}
        value={emoji}
        onChange={(event) => setEmoji(event.target.value)}
        error={errors.emoji}
        inputRef={emojiRef}
        autoComplete="off"
      />
      {formError ? <FormError message={formError} /> : null}
      <div className="flex gap-2">
        <Button type="submit" busy={pending}>
          {pending ? t('lifeDomains.form.saving') : t('lifeDomains.form.save')}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('lifeDomains.form.cancel')}
        </Button>
      </div>
    </form>
  );
}
