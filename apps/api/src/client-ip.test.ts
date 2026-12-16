import { describe, expect, it } from 'vitest';
import {
  createProxyMatcher,
  DEFAULT_TRUSTED_PROXIES,
  isValidProxyEntry,
  resolveClientIp,
} from './client-ip';

const trusted = createProxyMatcher(DEFAULT_TRUSTED_PROXIES);

describe('IP du client', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])(
    'pair %s : proxy de confiance par défaut (boucle locale)',
    (peer) => expect(trusted(peer)).toBe(true),
  );

  it.each([
    '172.18.0.1',
    '10.1.2.3',
    '192.168.1.5',
    'fd00::1',
    '203.0.113.9',
    '8.8.8.8',
    '2001:db8::1',
    'pas-une-ip',
    undefined,
  ])('pair %s : non fiable', (peer) => expect(trusted(peer)).toBe(false));

  it("pair de confiance : retient X-Real-IP s'il est valide", () => {
    expect(resolveClientIp('127.0.0.1', '198.51.100.7', trusted)).toBe('198.51.100.7');
  });

  it('pair du LAN : X-Real-IP forgé ignoré par défaut', () => {
    expect(resolveClientIp('192.168.1.5', '198.51.100.7', trusted)).toBe('192.168.1.5');
  });

  it('CIDR passé explicitement : pair de ce réseau de confiance', () => {
    const compose = createProxyMatcher(['172.28.0.10']);
    expect(resolveClientIp('172.28.0.10', '198.51.100.7', compose)).toBe('198.51.100.7');
    expect(resolveClientIp('172.28.0.1', '198.51.100.7', compose)).toBe('172.28.0.1');
  });

  it('pair de confiance : valeur invalide ou absente -> IP du pair', () => {
    expect(resolveClientIp('127.0.0.1', 'forge', trusted)).toBe('127.0.0.1');
    expect(resolveClientIp('127.0.0.1', undefined, trusted)).toBe('127.0.0.1');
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
