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
    'Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer.',
  lastDomainWithGoals:
    "Impossible de supprimer votre seul domaine tant qu'il contient des objectifs.",
  invalidMoveTarget: 'Le domaine de destination doit être différent du domaine supprimé.',
  invalidLifeDomainId: 'Identifiant de domaine invalide.',
  invalidReorder: 'Liste de domaines invalide pour le réordonnancement.',
  domainNotFound: 'Domaine introuvable.',
  invalidGoalId: "Identifiant d'objectif invalide.",
  imageRejected: 'Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum.',
  goalArchived: "Un objectif archivé doit d'abord être désarchivé.",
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
  lifeDomainInUse: 'life_domain_in_use',
  lastDomainWithGoals: 'life_domain_last_with_goals',
  invalidReorder: 'invalid_reorder',
  invalidMoveTarget: 'invalid_move_target',
  imageRejected: 'image_rejected',
  goalArchived: 'goal_archived',
} as const;
