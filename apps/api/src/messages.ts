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
  missingAuthSecret:
    'BETTER_AUTH_SECRET introuvable. Copiez .env.example en .env (ou définissez-le) puis relancez.',
  shortAuthSecret: 'BETTER_AUTH_SECRET doit contenir au moins 32 caractères.',
  placeholderAuthSecret:
    'BETTER_AUTH_SECRET : la valeur factice change-me-* est interdite en production.',
  invalidAuthUrl:
    "BETTER_AUTH_URL doit être l'origine publique de l'application (ex. http://localhost:5173), sans chemin.",
  invalidTrustedOrigins:
    "AUTH_TRUSTED_ORIGINS doit être une liste d'origines http(s) séparées par des virgules.",
} as const;

/** Codes d'erreur stables (champ `error` de la réponse). */
export const ERROR_CODES = {
  validation: 'validation_error',
  unauthenticated: 'unauthenticated',
  notFound: 'not_found',
  internal: 'internal_error',
} as const;
