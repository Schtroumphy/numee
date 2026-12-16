import { useEffect } from 'react';
import { t } from '../i18n';

/** Titre de l'onglet : « <page> · Numee ». */
export function useDocumentTitle(pageTitle: string): void {
  useEffect(() => {
    document.title = `${pageTitle} · ${t('app.name')}`;
  }, [pageTitle]);
}
