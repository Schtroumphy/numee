import { describe, expect, it } from 'vitest';
import {
  createProxyMatcher,
  DEFAULT_TRUSTED_PROXIES,
  isValidProxyEntry,
  resolveClientIp,
} from './client-ip';

const trusted = createProxyMatcher(DEFAULT_TRUSTED_PROXIES);

describe('IP du client', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1', '172.18.0.1', '10.1.2.3', '192.168.1.5'])(
    'pair %s : proxy de confiance par défaut',
    (peer) => expect(trusted(peer)).toBe(true),
  );

  it.each(['203.0.113.9', '8.8.8.8', '2001:db8::1', 'pas-une-ip', undefined])(
    'pair %s : non fiable',
    (peer) => expect(trusted(peer)).toBe(false),
  );

  it("pair de confiance : retient X-Real-IP s'il est valide", () => {
    expect(resolveClientIp('172.18.0.1', '198.51.100.7', trusted)).toBe('198.51.100.7');
  });

  it('pair de confiance : valeur invalide ou absente -> IP du pair', () => {
    expect(resolveClientIp('172.18.0.1', 'forge', trusted)).toBe('172.18.0.1');
    expect(resolveClientIp('172.18.0.1', undefined, trusted)).toBe('172.18.0.1');
  });

  it('pair non fiable : X-Real-IP ignoré', () => {
    expect(resolveClientIp('203.0.113.9', '198.51.100.7', trusted)).toBe('203.0.113.9');
  });

  it('liste personnalisée', () => {
    const only = createProxyMatcher(['203.0.113.0/24']);
    expect(resolveClientIp('203.0.113.9', '198.51.100.7', only)).toBe('198.51.100.7');
    expect(resolveClientIp('127.0.0.1', '198.51.100.7', only)).toBe('127.0.0.1');
  });

  it('validation des entrées', () => {
    expect(isValidProxyEntry('10.0.0.0/8')).toBe(true);
    expect(isValidProxyEntry('::1')).toBe(true);
    expect(isValidProxyEntry('10.0.0.0/33')).toBe(false);
    expect(isValidProxyEntry('abc')).toBe(false);
    expect(isValidProxyEntry('10.0.0.0/8/1')).toBe(false);
  });
});
