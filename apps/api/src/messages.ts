/** Textes de l'API centralisés, en français (ADR 0005 §2). */
export const MESSAGES = {
  invalidData: 'Données invalides.',
  invalidRequest: 'Requête invalide.',
  unauthenticated: 'Authentification requise.',
  notFound: 'Ressource introuvable.',
  internal: 'Une erreur est survenue.',
  databaseUnavailable: 'Base de données indisponible.',
  invalidCredentials: 'E-mail ou mot de passe incorrect.',
  signUpRefused: 'Impossible de créer le compte avec ces informations.',
  forbiddenOrigin: 'Origine non autorisée.',
  tooManyAttempts: 'Trop de tentatives. Réessayez dans quelques instants.',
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
  invalidTrustedProxies:
    "AUTH_TRUSTED_PROXIES doit être une liste d'IP ou de CIDR séparés par des virgules.",
  invalidImagePath: "Chemin d'image invalide.",
  invalidUploadsDir: 'UPLOADS_DIR doit être un chemin de dossier valide (absolu en production).',
  missingUploadsDir:
    'UPLOADS_DIR est absente : en production, définissez un chemin de dossier absolu.',
  uploadsDirNotWritable: "Le dossier d'uploads n'est pas accessible en écriture.",
  lifeDomainInUse:
    "Ce domaine contient encore des objectifs (actifs ou archivés) : supprimez-les ou déplacez-les d'abord.",
  invalidReorder: 'Liste de domaines invalide pour le réordonnancement.',
  domainNotFound: 'Domaine introuvable.',
} as const;

/** Codes d'erreur stables (champ `error` de la réponse). */
export const ERROR_CODES = {
  validation: 'validation_error',
  unauthenticated: 'unauthenticated',
  notFound: 'not_found',
  invalidCredentials: 'invalid_credentials',
  signUpRefused: 'sign_up_refused',
  forbidden: 'forbidden',
  tooManyRequests: 'too_many_requests',
  internal: 'internal_error',
} as const;
