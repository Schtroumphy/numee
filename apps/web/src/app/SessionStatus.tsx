import { Button } from '../components/ui/Button';
import { t } from '../i18n';

/** Vérification de session en cours : annoncée, sans contenu protégé ni formulaire. */
export function SessionLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-8">
      <p role="status" className="text-ink-muted">
        {t('auth.loading')}
      </p>
    </main>
  );
}

/** Échec de la vérification (réseau, 5xx) : jamais une redirection, une erreur n'est pas une déconnexion. */
export function SessionFailure({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-8">
      <p role="alert" className="font-medium text-error">
        {t('auth.sessionError')}
      </p>
      <Button onClick={onRetry}>{t('auth.retry')}</Button>
    </main>
  );
}
