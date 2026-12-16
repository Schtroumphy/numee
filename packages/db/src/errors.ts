/** Messages utilisateur en français (CA7). */
export const MESSAGES = {
  missingDatabaseUrl: 'DATABASE_URL introuvable. Copiez .env.example en .env puis relancez.',
  connectionFailed: 'Connexion à la base impossible. Postgres est-il démarré (pnpm dev) ?',
  notMigrated: "Base non migrée. Lancez d'abord pnpm db:migrate.",
  seedInProduction: 'Le seed est interdit en production (NODE_ENV=production).',
  unexpected: "Erreur inattendue lors de l'accès à la base de données.",
} as const;

/** Erreur dont le message est déjà destiné à l'utilisatrice (en français, sans trace). */
export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigError';
  }
}

const CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  '57P03', // cannot_connect_now
  '28P01', // invalid_password
  '28000', // invalid_authorization_specification
  '3D000', // invalid_catalog_name (base inexistante)
]);

const UNDEFINED_TABLE = '42P01';

function collectCodes(error: unknown): string[] {
  const codes: string[] = [];
  const seen = new Set<unknown>();
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    const candidate = value as { code?: unknown; cause?: unknown; errors?: unknown };
    if (typeof candidate.code === 'string') codes.push(candidate.code);
    visit(candidate.cause);
    if (Array.isArray(candidate.errors)) candidate.errors.forEach(visit);
  };
  visit(error);
  return codes;
}

/** Traduit une erreur technique en message français sans trace. */
export function explainDatabaseError(error: unknown): string {
  if (error instanceof DatabaseConfigError) return error.message;
  const codes = collectCodes(error);
  if (codes.some((code) => CONNECTION_CODES.has(code))) return MESSAGES.connectionFailed;
  if (codes.includes(UNDEFINED_TABLE)) return MESSAGES.notMigrated;
  return MESSAGES.unexpected;
}
