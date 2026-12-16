import { t, type MessageKey } from '../i18n';
import { PageLayout } from './PageLayout';

/** Page de remplissage des sections dont le contenu arrive dans leurs epics. */
export function ComingSoonPage({ titleKey }: { readonly titleKey: MessageKey }) {
  return (
    <PageLayout
      title={t(titleKey)}
      mainColumnLabel={t('layout.mainColumn')}
      sideColumnLabel={t('layout.sideColumn')}
    >
      <p className="text-ink-muted">{t('comingSoon')}</p>
    </PageLayout>
  );
}
