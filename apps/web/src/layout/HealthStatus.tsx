import { useHealth } from '../api/health';
import { t } from '../i18n';

/** Indicateur discret d'état du serveur : texte (jamais la couleur seule), sans teintes de charge. */
export function HealthStatus() {
  const { data, isError, isPending } = useHealth();
  // `data` survit à un refetch en échec (TanStack Query v5) : l'erreur prime.
  const label = isError
    ? t('health.down')
    : isPending
      ? t('health.loading')
      : data?.status === 'ok'
        ? t('health.up')
        : t('health.down');
  return (
    <p role="status" aria-label={t('health.label')} className="text-sm text-ink-muted">
      <span>{label}</span>
    </p>
  );
}
