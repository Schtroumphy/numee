import { useId, useState, type InputHTMLAttributes, type Ref } from 'react';
import { t } from '../../i18n';
import { ErrorIcon } from './ErrorIcon';

export interface FieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'aria-invalid' | 'aria-describedby'
> {
  readonly label: string;
  /** Message d'erreur du champ (texte déjà en français) ; absent = champ valide. */
  readonly error?: string | undefined;
  readonly hint?: string;
  /** Annonce l'erreur aux lecteurs d'écran (`role="alert"`) ; à réserver à un seul champ par formulaire. */
  readonly announce?: boolean;
  readonly inputRef?: Ref<HTMLInputElement>;
}

/** Champ de formulaire : label visible lié, aide, erreur reliée (`aria-describedby`), bascule du mot de passe. */
export function Field({
  label,
  error,
  hint,
  announce,
  inputRef,
  type = 'text',
  ...rest
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          {...rest}
          ref={inputRef}
          id={id}
          type={isPassword && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`min-h-11 min-w-0 flex-1 rounded-control bg-surface px-3 py-2 text-ink ${
            error ? 'border-2 border-error' : 'border border-border'
          }`}
        />
        {isPassword ? (
          <button
            type="button"
            aria-pressed={revealed}
            onClick={() => setRevealed((value) => !value)}
            className="min-h-11 rounded-control border border-border bg-surface px-3 font-medium text-ink hover:bg-accent-soft"
          >
            {revealed ? t('auth.fields.hidePassword') : t('auth.fields.showPassword')}
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role={announce ? 'alert' : undefined}
          className="flex items-start gap-2 text-sm font-medium text-error"
        >
          <ErrorIcon />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
