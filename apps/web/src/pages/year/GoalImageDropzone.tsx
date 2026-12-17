import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { AnnualGoalOutput } from '@numee/shared';
import { useRemoveGoalImage, useSetGoalImage } from '../../api/annual-goals';
import { apiUrl } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { FormError } from '../../components/ui/FormError';
import { format, t } from '../../i18n';

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

interface GoalImageDropzoneProps {
  readonly goal: AnnualGoalOutput;
  /** Emoji du domaine, affiché tant qu'il n'y a pas d'image. */
  readonly emoji: string | null;
  /** Visuel fourni par l'appelant (remplace image/emoji intégrés) : variante compacte des tuiles. */
  readonly visual?: ReactNode;
  /** Contenu inséré entre le visuel et les boutons d'image. */
  readonly children?: ReactNode;
}

/**
 * Image d'un objectif : zone de dépôt (raccourci souris) ET boutons natifs (chemin clavier de référence).
 * Contrôle local avant envoi (mêmes règles que le serveur), annonces vocales, erreurs `role="alert"`.
 */
export function GoalImageDropzone({ goal, emoji, visual, children }: GoalImageDropzoneProps) {
  const compact = visual !== undefined;
  const setImage = useSetGoalImage();
  const removeImage = useRemoveGoalImage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = setImage.isPending || removeImage.isPending;
  const vars = { title: goal.title };

  const send = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setStatus('');
    try {
      await setImage.mutateAsync({ id: goal.id, file });
      setStatus(t('goals.image.saved'));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('errors.generic'));
    }
  };

  const remove = async () => {
    if (busy) return;
    setError(null);
    setStatus('');
    try {
      await removeImage.mutateAsync(goal.id);
      setStatus(t('goals.image.removed'));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('errors.generic'));
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    void send(event.dataTransfer.files[0]);
  };

  return (
    <div
      data-testid="goal-dropzone"
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`flex flex-col gap-2 rounded-control ${
        compact ? 'border-2 border-transparent' : 'border-2 border-dashed p-2'
      } ${over ? 'border-accent bg-accent-soft' : compact ? '' : 'border-border'}`}
    >
      {compact ? (
        visual
      ) : goal.imageUrl ? (
        <img
          src={apiUrl(goal.imageUrl)}
          alt={goal.title}
          className="h-28 w-full rounded-control object-cover"
        />
      ) : (
        <span aria-hidden="true" className="text-4xl leading-none">
          {emoji ?? t('goals.fallbackEmoji')}
        </span>
      )}
      {children}
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={IMAGE_ACCEPT}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void send(file);
        }}
      />
      <div className={`flex flex-wrap gap-2 ${compact ? 'relative z-10' : ''}`.trim()}>
        {goal.imageUrl ? (
          <>
            <Button
              variant="secondary"
              busy={setImage.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {format('goals.image.replace', vars)}
            </Button>
            <Button variant="secondary" busy={removeImage.isPending} onClick={() => void remove()}>
              {format('goals.image.remove', vars)}
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            busy={setImage.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {t('goals.image.choose')}
          </Button>
        )}
      </div>
      <p className="text-sm text-ink-muted">{t('goals.image.dropHint')}</p>
      <div role="status" aria-live="polite" className="sr-only">
        {status}
      </div>
      {error ? <FormError message={error} /> : null}
    </div>
  );
}
