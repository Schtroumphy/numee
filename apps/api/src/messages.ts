/** Textes de l'API centralisés, en français (ADR 0005 §2). */
export const MESSAGES = {
  invalidData: 'Données invalides.',
  invalidRequest: 'Requête invalide.',
  unauthenticated: 'Authentification requise.',
  notFound: 'Ressource introuvable.',
  internal: 'Une erreur est survenue.',
  databaseUnavailable: 'Base de données indisponible.',
  missingDatabaseUrl: 'DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.',
  invalidEnv: "Configuration invalide : vérifiez les variables d'environnement.",
} as const;

/** Codes d'erreur stables (champ `error` de la réponse). */
export const ERROR_CODES = {
  validation: 'validation_error',
  unauthenticated: 'unauthenticated',
  notFound: 'not_found',
  internal: 'internal_error',
} as const;
