/**
 * Espace de noms du verrou consultatif des domaines de vie (première clé de
 * `pg_advisory_xact_lock`, la seconde étant `hashtext(user_id)`). Partagé par le repository de
 * l'API et le seed : ils sérialisent ainsi leurs écritures de domaines (ADR 0011 §5).
 */
export const DOMAINS_LOCK_NAMESPACE = 'numee:life_domains';
