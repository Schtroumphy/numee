import { describe, expect, it } from 'vitest';
import { buildProxy, resolvePorts } from './proxy';

describe('resolvePorts', () => {
  it('utilise les défauts 3000 et 5173 sans variables', () => {
    expect(resolvePorts({})).toEqual({ apiPort: 3000, webPort: 5173 });
  });

  it('lit API_PORT et WEB_PORT', () => {
    expect(resolvePorts({ API_PORT: '3100', WEB_PORT: '5200' })).toEqual({
      apiPort: 3100,
      webPort: 5200,
    });
  });

  it('retombe sur les défauts pour une valeur invalide ou hors plage', () => {
    expect(resolvePorts({ API_PORT: 'abc', WEB_PORT: '70000' })).toEqual({
      apiPort: 3000,
      webPort: 5173,
    });
    expect(resolvePorts({ API_PORT: '', WEB_PORT: '0' })).toEqual({
      apiPort: 3000,
      webPort: 5173,
    });
  });
});

describe('buildProxy', () => {
  it('cible l’API locale et retire le préfixe /api comme nginx', () => {
    const proxy = buildProxy({ API_PORT: '3100' })['/api'];
    expect(proxy?.target).toBe('http://localhost:3100');
    expect(proxy?.rewrite('/api/health')).toBe('/health');
    expect(proxy?.rewrite('/api/me/settings')).toBe('/me/settings');
  });
});
