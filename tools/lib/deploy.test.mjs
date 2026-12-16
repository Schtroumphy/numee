import { describe, expect, it } from 'vitest';
import { decideHealth } from './deploy.mjs';

describe('decideHealth', () => {
  it('ignore quand api non lancée', () => {
    expect(decideHealth({ apiRunning: false, status: null }).outcome).toBe('skipped');
  });
  it('404 avec api lancée : échec', () => {
    expect(decideHealth({ apiRunning: true, status: 404 }).outcome).toBe('failed');
  });
  it('2xx : ok', () => {
    expect(decideHealth({ apiRunning: true, status: 200 }).outcome).toBe('ok');
  });
});
