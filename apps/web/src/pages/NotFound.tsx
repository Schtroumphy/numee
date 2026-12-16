import { Link } from 'react-router';
import { HOME_PATH } from '../app/routes';
import { t } from '../i18n';
import { PageLayout } from '../layout/PageLayout';

export function NotFoundPage() {
  return (
    <PageLayout title={t('notFound.title')} mainColumnLabel={t('layout.mainColumn')}>
      <Link to={HOME_PATH} className="rounded-control font-medium text-accent-strong underline">
        {t('notFound.back')}
      </Link>
    </PageLayout>
  );
}
