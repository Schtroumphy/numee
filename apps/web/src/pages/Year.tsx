import { PageLayout } from '../layout/PageLayout';
import { t } from '../i18n';
import { LifeDomainsSection } from './year/LifeDomainsSection';

/** Page Année : domaines de vie (xt2.2) ; le vision board des objectifs arrive avec xt2.4. */
export function YearPage() {
  return (
    <PageLayout title={t('nav.year')} mainColumnLabel={t('layout.mainColumn')}>
      <LifeDomainsSection />
    </PageLayout>
  );
}
