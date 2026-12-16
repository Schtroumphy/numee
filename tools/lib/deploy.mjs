export const MIGRATIONS_SKIPPED_MESSAGE = 'Étape ignorée : migrations non disponibles.';
export const HEALTH_SKIPPED_MESSAGE = 'Étape ignorée : santé non disponible.';

/** Décide de l'étape migrations selon les scripts du package.json racine (pur). */
export function decideMigrations(rootScripts = {}) {
  return typeof rootScripts['db:migrate'] === 'string'
    ? { run: true }
    : { run: false, message: MIGRATIONS_SKIPPED_MESSAGE };
}

/**
 * Décide de l'issue de la vérification de santé (pur).
 * apiRunning : le service api est-il lancé ? status : code HTTP de /health, ou null si injoignable.
 */
export function decideHealth({ apiRunning, status }) {
  if (!apiRunning || status === 404) return { outcome: 'skipped', message: HEALTH_SKIPPED_MESSAGE };
  if (status !== null && status >= 200 && status < 300) return { outcome: 'ok' };
  return {
    outcome: 'failed',
    message: `Vérification de santé échouée (statut : ${status ?? 'injoignable'}).`,
  };
}
