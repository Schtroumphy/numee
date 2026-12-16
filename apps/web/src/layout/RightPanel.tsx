import { t } from '../i18n';

/** Panneau droit contextuel : vide pour l'instant (calendrier, rappels, éléments à placer plus tard). */
export function RightPanel() {
  return (
    <aside
      aria-label={t('layout.rightPanel')}
      className="w-(--right-panel-width) shrink-0 border-l border-border bg-surface p-4"
    >
      <p className="text-ink-muted">{t('rightPanel.empty')}</p>
    </aside>
  );
}
