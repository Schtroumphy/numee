// Tests de tools/lib/e2e.mjs (ADR 0009, CA5, CA3, CA8).
// Les formes exactes des arguments/retours ne sont pas figées par le plan : voir le rapport du testeur.
import { describe, expect, it } from 'vitest';
import {
  assertE2eDatabase,
  buildApiEnv,
  buildResetSql,
  buildWebEnv,
  decideBrowser,
  describeProbeFailure,
  decidePorts,
  parseBrowserDryRun,
  resolveE2eConfig,
  withDatabase,
} from './e2e.mjs';

const base = {
  DATABASE_URL: 'postgresql://numee:pw@localhost:5432/numee',
  API_PORT: '3000',
  WEB_PORT: '5173',
  POSTGRES_PORT: '5432',
};
const flat = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

describe('assertE2eDatabase (CA5, garde _e2e)', () => {
  const url = (name) => `postgresql://numee:pw@localhost:5432/${name}`;
  it('accepte une base se terminant par _e2e', () => {
    expect(() => assertE2eDatabase(url('numee_e2e'))).not.toThrow();
  });
  it.each(['numee', 'numee_test', '', 'numee_E2E', 'NUMEE_E2E', 'numee_e2e_bak', 'e2e'])(
    'refuse « %s »',
    (name) => {
      expect(() => assertE2eDatabase(url(name))).toThrow();
    },
  );
  it.each(['x"; DROP DATABASE numee; --_e2e', "a'b_e2e", 'a b_e2e', 'a;b_e2e', 'a-b_e2e', 'é_e2e'])(
    'refuse un nom avec caractères dangereux « %s »',
    (name) => {
      expect(() => assertE2eDatabase(url(encodeURIComponent(name)))).toThrow();
    },
  );
});

describe('resolveE2eConfig (CA5)', () => {
  it('applique les défauts : ports 3100/5273, base numee_e2e dérivée de DATABASE_URL', () => {
    const c = resolveE2eConfig(base);
    expect(Number(c.apiPort)).toBe(3100);
    expect(Number(c.webPort)).toBe(5273);
    expect(c.databaseUrl).toBe('postgresql://numee:pw@localhost:5432/numee_e2e');
  });
  it('E2E_* l’emportent', () => {
    const c = resolveE2eConfig({
      ...base,
      E2E_API_PORT: '3200',
      E2E_WEB_PORT: '5300',
      E2E_DATABASE_URL: 'postgresql://u:p@localhost:5432/autre_e2e',
    });
    expect(Number(c.apiPort)).toBe(3200);
    expect(Number(c.webPort)).toBe(5300);
    expect(c.databaseUrl).toBe('postgresql://u:p@localhost:5432/autre_e2e');
  });
  it('refuse une E2E_DATABASE_URL sans suffixe _e2e', () => {
    expect(() => resolveE2eConfig({ ...base, E2E_DATABASE_URL: base.DATABASE_URL })).toThrow();
    expect(() =>
      resolveE2eConfig({
        ...base,
        E2E_DATABASE_URL: 'postgresql://numee:pw@localhost:5432/numee_test',
      }),
    ).toThrow();
  });
  it.each(['abc', '0', '-1', '70000', '31.5', ''])('refuse le port invalide « %s »', (v) => {
    expect(() => resolveE2eConfig({ ...base, E2E_API_PORT: v })).toThrow();
    expect(() => resolveE2eConfig({ ...base, E2E_WEB_PORT: v })).toThrow();
  });
  it('refuse des ports e2e identiques entre eux', () => {
    expect(() =>
      resolveE2eConfig({ ...base, E2E_API_PORT: '3300', E2E_WEB_PORT: '3300' }),
    ).toThrow();
  });
  it.each([
    ['E2E_API_PORT', '3000'],
    ['E2E_API_PORT', '5173'],
    ['E2E_API_PORT', '5432'],
    ['E2E_WEB_PORT', '3000'],
    ['E2E_WEB_PORT', '5173'],
    ['E2E_WEB_PORT', '5432'],
  ])('refuse %s=%s égal à un port de dev', (key, value) => {
    expect(() => resolveE2eConfig({ ...base, [key]: value })).toThrow();
  });
});

describe('cible de la base e2e (hôte, port, utilisateur, paramètres)', () => {
  const withUrl = (url, extra = {}) => ({
    ...base,
    POSTGRES_USER: 'numee',
    ...extra,
    E2E_DATABASE_URL: url,
  });
  it('accepte localhost, 127.0.0.1 et [::1] sur POSTGRES_PORT', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      expect(() =>
        resolveE2eConfig(withUrl(`postgresql://numee:pw@${host}:5432/x_e2e`)),
      ).not.toThrow();
    }
  });
  it.each([
    'postgresql://numee:pw@db.example.com:5432/x_e2e',
    'postgresql://numee:pw@10.0.0.5:5432/x_e2e',
    'postgresql://numee:pw@localhost:6543/x_e2e',
    'postgresql://numee:pw@localhost/x_e2e?host=prod.example.com',
    'postgresql://numee:pw@localhost:5432/x_e2e?hostaddr=10.0.0.5',
    'postgresql://numee:pw@localhost:5432/x_e2e?port=6543',
    'postgresql://autre:pw@localhost:5432/x_e2e',
  ])('refuse %s', (url) => {
    expect(() => resolveE2eConfig(withUrl(url))).toThrow(/Refus/);
  });
  it('le port par défaut 5432 est comparé à POSTGRES_PORT', () => {
    expect(() =>
      resolveE2eConfig(withUrl('postgresql://numee:pw@localhost/x_e2e', { POSTGRES_PORT: '5433' })),
    ).toThrow(/Refus/);
  });
});

describe('buildResetSql', () => {
  it('supprime puis recrée la base e2e, jamais une autre', () => {
    const sql = flat(buildResetSql('numee_e2e'));
    expect(sql).toMatch(/DROP DATABASE IF EXISTS "?numee_e2e"?/i);
    expect(sql).toMatch(/CREATE DATABASE "?numee_e2e"?/i);
    expect(sql.indexOf('DROP')).toBeLessThan(sql.indexOf('CREATE'));
  });
  it.each(['numee', 'numee_test', 'x"; DROP DATABASE numee; --_e2e'])('refuse « %s »', (name) => {
    expect(() => buildResetSql(name)).toThrow();
  });
});

describe('buildApiEnv / buildWebEnv (CA5)', () => {
  const config = resolveE2eConfig(base);
  const devLeak = { ...base, BETTER_AUTH_SECRET: 'dev-secret', AUTH_RATE_LIMIT_MAX: '5' };
  it('API : base e2e, limitation relevée, origines sur le port web e2e', () => {
    const env = buildApiEnv(config, devLeak);
    expect(env.DATABASE_URL).toBe(config.databaseUrl);
    expect(env.DATABASE_URL).toMatch(/numee_e2e$/);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe('1000');
    expect(String(env.API_PORT)).toBe(String(config.apiPort));
    expect(env.API_HOST).toBe('127.0.0.1');
    expect(env.BETTER_AUTH_URL).toBe(`http://localhost:${config.webPort}`);
    expect(env.AUTH_TRUSTED_ORIGINS).toBe(`http://127.0.0.1:${config.webPort}`);
    expect(env.AUTH_TRUSTED_PROXIES).toBe('127.0.0.0/8,::1');
    expect(env.NODE_ENV).toBeUndefined();
  });
  it('API : secret aléatoire, distinct du secret de dev et d’un run à l’autre', () => {
    const a = buildApiEnv(config, devLeak);
    const b = buildApiEnv(config, devLeak);
    expect(a.BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(a.BETTER_AUTH_SECRET).not.toBe('dev-secret');
    expect(a.BETTER_AUTH_SECRET).not.toBe(b.BETTER_AUTH_SECRET);
  });
  it('API : DATABASE_URL de dev ne fuit jamais, même si le parent la définit', () => {
    const env = buildApiEnv(config, { ...devLeak, TEST_DATABASE_URL: 'x/numee_test' });
    expect(JSON.stringify(env)).not.toContain('/numee"');
    expect(env.TEST_DATABASE_URL).toBeUndefined();
  });
  it('web : ports e2e', () => {
    const env = buildWebEnv(config, devLeak);
    expect(String(env.API_PORT)).toBe(String(config.apiPort));
    expect(String(env.WEB_PORT)).toBe(String(config.webPort));
  });
});

describe('decidePorts (CA5, jamais de réutilisation)', () => {
  it('ok si tous libres', () => {
    expect(decidePorts({ apiPort: 3100, webPort: 5273, busy: [] }).outcome).toBe('ok');
  });
  it('échec nommant le port et la variable (API)', () => {
    const r = decidePorts({ apiPort: 3100, webPort: 5273, busy: [3100] });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('Le port 3100 est déjà utilisé.');
    expect(r.message).toContain('E2E_API_PORT');
  });
  it('échec nommant le port et la variable (web)', () => {
    const r = decidePorts({ apiPort: 3100, webPort: 5273, busy: [5273] });
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('Le port 5273 est déjà utilisé.');
    expect(r.message).toContain('E2E_WEB_PORT');
  });
});

describe('navigateur Chromium (hors ligne)', () => {
  const dry = `browser: chromium version 1259\n  Install location:    /home/x/.cache/ms-playwright/chromium-1259\n`;
  it('parseBrowserDryRun et decideBrowser : installé -> ok', () => {
    const parsed = parseBrowserDryRun(dry, () => true);
    expect(decideBrowser(parsed).outcome).toBe('ok');
  });
  it('absent -> échec FR mentionnant pnpm e2e:install', () => {
    const parsed = parseBrowserDryRun(dry, () => false);
    const r = decideBrowser(parsed);
    expect(r.outcome).toBe('failed');
    expect(r.message).toContain('pnpm e2e:install');
  });
});

describe('describeProbeFailure (cause réelle de la sonde navigateur)', () => {
  it('succès : aucune cause', () => {
    expect(describeProbeFailure({ status: 0 })).toBeNull();
  });
  it('pnpm absent', () => {
    const error = Object.assign(new Error('spawn pnpm ENOENT'), { code: 'ENOENT' });
    expect(describeProbeFailure({ error, status: null })).toMatch(/pnpm est introuvable/);
  });
  it('code non nul : dépendances non installées, avec le détail', () => {
    const msg = describeProbeFailure({ status: 1, stderr: 'ERR_PNPM_RECURSIVE_EXEC\nboom\n' });
    expect(msg).toMatch(/pnpm install/);
    expect(msg).toMatch(/boom/);
    expect(msg).not.toMatch(/n'est pas installé/);
  });
});

describe('URL e2e dérivée de DATABASE_URL (paramètres de requête)', () => {
  it('withDatabase écarte le query et le fragment', () => {
    expect(
      withDatabase('postgresql://numee:pw@localhost:5432/numee?sslmode=disable#x', 'numee_e2e'),
    ).toBe('postgresql://numee:pw@localhost:5432/numee_e2e');
  });
  it('DATABASE_URL avec ?sslmode=disable : la dérivation réussit, sans query', () => {
    const config = resolveE2eConfig({
      ...base,
      DATABASE_URL: 'postgresql://numee:pw@localhost:5432/numee?sslmode=disable',
    });
    expect(config.databaseUrl).toBe('postgresql://numee:pw@localhost:5432/numee_e2e');
  });
  it('une E2E_DATABASE_URL explicite avec un paramètre reste refusée', () => {
    expect(() =>
      resolveE2eConfig({
        ...base,
        E2E_DATABASE_URL: 'postgresql://numee:pw@localhost:5432/x_e2e?sslmode=disable',
      }),
    ).toThrow(/Refus/);
  });
});
