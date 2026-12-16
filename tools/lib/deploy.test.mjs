import { describe, expect, it } from 'vitest';
import { decideHealth } from './deploy.mjs';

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
