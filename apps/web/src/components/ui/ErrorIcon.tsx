const ERROR_ICON = '⚠';

/** Icône d'erreur décorative (masquée aux lecteurs d'écran) : l'erreur n'est jamais portée par la couleur seule. */
export function ErrorIcon() {
  return <span aria-hidden="true">{ERROR_ICON}</span>;
}
