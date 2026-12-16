/** Décide de l'étape migrations selon les scripts du package.json racine (pur). */
export function decideMigrations(rootScripts = {}) {
  return typeof rootScripts['db:migrate'] === 'string' ? { run: true } : { run: false };
}

/**
 * Décide de l'issue de la vérification de santé (pur).
 * apiDeclared : le service api est-il déclaré dans la config compose ?
 * apiRunning : est-il lancé ? status : code HTTP de /health, ou null si injoignable.
 */
export function decideHealth({ apiDeclared, apiRunning, status }) {
  if (!apiDeclared) return { outcome: 'skipped' };
  if (!apiRunning) {
    return { outcome: 'failed', message: "Le service api est déclaré mais n'est pas lancé." };
  }
  if (status !== null && status >= 200 && status < 300) return { outcome: 'ok' };
  return {
    outcome: 'failed',
    message: `Vérification de santé échouée (statut : ${status ?? 'injoignable'}).`,
  };
}

/**
 * Décide de l'issue de la sonde web (pur). Le web (nginx) doit servir le HTML sur `/`
 * et relayer `/api/health` vers l'API (préfixe retiré), les deux en 2xx.
 * root / api : { status: code HTTP ou null si injoignable, contentType: en-tête ou null }.
 */
export function decideWebProbe({ webDeclared, root, api }) {
  if (!webDeclared) return { outcome: 'skipped' };
  const ok = (status) => status !== null && status >= 200 && status < 300;
  if (!ok(root.status)) {
    return {
      outcome: 'failed',
      message: `Sonde web échouée sur / (statut : ${root.status ?? 'injoignable'}).`,
    };
  }
  if (!(root.contentType ?? '').toLowerCase().includes('text/html')) {
    return { outcome: 'failed', message: 'La page / ne renvoie pas du HTML.' };
  }
  if (!ok(api.status)) {
    return {
      outcome: 'failed',
      message: `Sonde web échouée sur /api/health via nginx (statut : ${api.status ?? 'injoignable'}).`,
    };
  }
  if (!(api.contentType ?? '').toLowerCase().includes('application/json')) {
    return {
      outcome: 'failed',
      message: 'La sonde /api/health ne renvoie pas du JSON (repli SPA ?).',
    };
  }
  return { outcome: 'ok' };
}

export const SECRET_PLACEHOLDER_MESSAGE =
  'BETTER_AUTH_SECRET est encore la valeur factice de .env.example : elle est refusée en production. ' +
  'Générez un secret avec « openssl rand -base64 32 » et placez-le dans .env, puis relancez.';

/** Détecte un BETTER_AUTH_SECRET absent ou factice (`change-me-*`) avant le build (pur). */
export function decideSecret(env = {}) {
  const secret = String(env.BETTER_AUTH_SECRET ?? '').trim();
  if (secret === '' || secret.startsWith('change-me-')) {
    return { ok: false, message: SECRET_PLACEHOLDER_MESSAGE };
  }
  return { ok: true };
}
