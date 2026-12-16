import { BlockList, isIP } from 'node:net';

/** Proxys de confiance par défaut : boucle locale et réseaux privés (Docker, LAN). */
export const DEFAULT_TRUSTED_PROXIES: readonly string[] = [
  '127.0.0.0/8',
  '::1',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  'fc00::/7',
];

/** Valide une entrée `IP` ou `IP/préfixe`. */
export function isValidProxyEntry(entry: string): boolean {
  const [address, prefix, ...rest] = entry.split('/');
  if (rest.length > 0 || !address) return false;
  const family = isIP(address);
  if (family === 0) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (family === 4 ? 32 : 128);
}

/** Retire le préfixe IPv4-mappé (`::ffff:10.0.0.1` -> `10.0.0.1`). */
function normalizeAddress(address: string): string {
  return address.toLowerCase().startsWith('::ffff:') && isIP(address.slice(7)) === 4
    ? address.slice(7)
    : address;
}

export type ProxyMatcher = (address: string | undefined) => boolean;

export function createProxyMatcher(entries: readonly string[]): ProxyMatcher {
  const list = new BlockList();
  for (const entry of entries) {
    const [address = '', prefix] = entry.split('/');
    const family = isIP(address) === 6 ? 'ipv6' : 'ipv4';
    if (prefix === undefined) list.addAddress(address, family);
    else list.addSubnet(address, Number(prefix), family);
  }
  return (address) => {
    if (!address) return false;
    const normalized = normalizeAddress(address);
    const family = isIP(normalized);
    if (family === 0) return false;
    return list.check(normalized, family === 4 ? 'ipv4' : 'ipv6');
  };
}

/**
 * IP du client pour la limitation de débit (ADR 0007 §11) : `X-Real-IP` n'est retenu que si le
 * pair TCP est un proxy de confiance et que la valeur est une IP valide ; sinon, IP du pair.
 */
export function resolveClientIp(
  peer: string | undefined,
  realIpHeader: string | string[] | undefined,
  isTrustedProxy: ProxyMatcher,
): string {
  const fallback = peer ? normalizeAddress(peer) : 'inconnue';
  if (!isTrustedProxy(peer)) return fallback;
  const header = (Array.isArray(realIpHeader) ? realIpHeader[0] : realIpHeader)?.trim();
  return header && isIP(header) !== 0 ? header : fallback;
}
