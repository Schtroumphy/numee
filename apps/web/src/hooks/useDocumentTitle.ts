import { useEffect } from 'react';
import { t } from '../i18n';

/** Titre de l'onglet : « <page> · Numee ». */
export function useDocumentTitle(pageTitle: string): void {
  useEffect(() => {
    document.title = `${pageTitle} · ${t('app.name')}`;
  }, [pageTitle]);
}

/** Titre de l'onglet déjà complet (texte centralisé « <page> · Numee »). */
export function useFullDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
