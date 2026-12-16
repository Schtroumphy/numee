import { t } from '../i18n';

export const MAIN_CONTENT_ID = 'main-content';

/** Premier arrêt de tabulation : place le focus sur la zone principale (sans changer l'adresse). */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      onClick={(event) => {
        event.preventDefault();
        document.getElementById(MAIN_CONTENT_ID)?.focus();
      }}
      className="sr-only rounded-control bg-surface px-4 py-2 font-medium text-ink focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-10"
    >
      {t('a11y.skipToContent')}
    </a>
  );
}
