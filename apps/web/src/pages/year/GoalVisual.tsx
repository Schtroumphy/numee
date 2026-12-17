import { useState } from 'react';
import { apiUrl } from '../../api/client';
import { t } from '../../i18n';

interface GoalVisualProps {
  readonly title: string;
  readonly imageUrl: string | null;
  /** Emoji du domaine, repli quand il n'y a pas d'image (ou qu'elle ne charge pas). */
  readonly emoji: string | null;
  readonly size: 'large' | 'small';
}

/** Visuel d'un objectif : image (alt = titre) ou emoji du domaine, repli sur l'emoji si l'image échoue. */
export function GoalVisual({ title, imageUrl, emoji, size }: GoalVisualProps) {
  // Clé = URL : l'état d'échec est réinitialisé quand l'image change.
  return (
    <Visual key={imageUrl ?? ''} title={title} imageUrl={imageUrl} emoji={emoji} size={size} />
  );
}

function Visual({ title, imageUrl, emoji, size }: GoalVisualProps) {
  const [failed, setFailed] = useState(false);
  const large = size === 'large';
  if (imageUrl && !failed) {
    return (
      <img
        src={apiUrl(imageUrl)}
        alt={title}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={
          large
            ? 'h-32 w-full rounded-control object-cover'
            : 'h-12 w-12 shrink-0 rounded-control object-cover'
        }
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={
        large
          ? 'flex h-32 w-full items-center justify-center rounded-control bg-canvas text-6xl leading-none'
          : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-canvas text-2xl leading-none'
      }
    >
      {emoji ?? t('goals.fallbackEmoji')}
    </span>
  );
}
