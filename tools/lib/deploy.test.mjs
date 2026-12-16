import { describe, expect, it } from 'vitest';
import { decideHealth, decideSecret, decideWebProbe } from './deploy.mjs';

describe('decideHealth', () => {
  it('ignore quand api non déclarée', () => {
    expect(decideHealth({ apiDeclared: false, apiRunning: false, status: null }).outcome).toBe(
      'skipped',
    );
  });
  it('api déclarée mais non lancée : échec explicite', () => {
    const r = decideHealth({ apiDeclared: true, apiRunning: false, status: null });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('api');
  });
  it('404 avec api lancée : échec', () => {
    expect(decideHealth({ apiDeclared: true, apiRunning: true, status: 404 }).outcome).toBe(
      'failed',
    );
  });
  it('2xx : ok', () => {
    expect(decideHealth({ apiDeclared: true, apiRunning: true, status: 200 }).outcome).toBe('ok');
  });
});

describe('decideWebProbe', () => {
  const html = { status: 200, contentType: 'text/html; charset=utf-8' };
  const up = { status: 200, contentType: 'application/json; charset=utf-8' };
  it('ignore quand web non déclaré', () => {
    expect(
      decideWebProbe({ webDeclared: false, root: { status: null, contentType: null }, api: up })
        .outcome,
    ).toBe('skipped');
  });
  it('ok : HTML sur / et /api/health en 2xx', () => {
    expect(decideWebProbe({ webDeclared: true, root: html, api: up }).outcome).toBe('ok');
  });
  it('échec : / injoignable', () => {
    const r = decideWebProbe({
      webDeclared: true,
      root: { status: null, contentType: null },
      api: up,
    });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('injoignable');
  });
  it('échec : / hors HTML', () => {
    const r = decideWebProbe({
      webDeclared: true,
      root: { status: 200, contentType: 'application/json' },
      api: up,
    });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('HTML');
  });
  it('échec : /api/health en 200 HTML (repli SPA)', () => {
    const r = decideWebProbe({
      webDeclared: true,
      root: html,
      api: { status: 200, contentType: 'text/html' },
    });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('JSON');
  });
  it('échec : /api/health en 502 via nginx', () => {
    const r = decideWebProbe({
      webDeclared: true,
      root: html,
      api: { status: 502, contentType: 'text/html' },
    });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('/api/health');
  });
});

describe('decideSecret', () => {
  it.each([undefined, '', '  ', 'change-me-dev-secret-0123456789abcdef'])(
    'refuse le secret %j avec un message actionnable',
    (value) => {
      const result = decideSecret({ BETTER_AUTH_SECRET: value });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('openssl rand -base64 32');
    },
  );

  it('accepte un secret généré', () => {
    expect(
      decideSecret({ BETTER_AUTH_SECRET: 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5hJ7k=' }),
    ).toEqual({ ok: true });
  });
});
