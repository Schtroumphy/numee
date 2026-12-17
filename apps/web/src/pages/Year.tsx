import { PageLayout } from '../layout/PageLayout';
import { t } from '../i18n';
import { GoalsSection } from './year/GoalsSection';
import { LifeDomainsSection } from './year/LifeDomainsSection';

/** Page Année : domaines de vie (xt2.2) et objectifs (xt2.3) ; le vision board arrive avec xt2.4. */
export function YearPage() {
  return (
    <PageLayout title={t('nav.year')} mainColumnLabel={t('layout.mainColumn')}>
      <div className="flex flex-col gap-8">
        <LifeDomainsSection />
        <GoalsSection />
      </div>
    </PageLayout>
  );
}
