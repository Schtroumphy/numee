import { Writable } from 'node:stream';
import { createDb } from '@numee/db';
import { cleanData, testDatabaseUrl } from '@numee/db/testing';
import { buildApp } from '../src/app';
import { createAuth } from '../src/auth/auth';
import { createSessionResolver } from '../src/auth/resolve-session';
import { parseEnv } from '../src/env';

export const DEFAULT_BASE_URL = 'http://localhost:8080';
export const TRUSTED_ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'motdepasse-solide-1';

export interface AuthContextOptions {
  /** Pairs de confiance (IP ou CIDR) ; défaut : boucle locale seule. */
  trustedProxies?: string[];
  baseUrl?: string;
  rateLimitMax?: number;
  rateLimitWindowS?: number;
}

export interface AuthContext {
  app: Awaited<ReturnType<typeof buildApp>>;
  pool: ReturnType<typeof createDb>['pool'];
  db: ReturnType<typeof createDb>['db'];
  baseUrl: string;
  logs: string[];
  close: () => Promise<void>;
}

/** Application réelle : vraie base de test, vrai Better Auth, vrai résolveur de session. */
export async function createAuthContext(options: AuthContextOptions = {}): Promise<AuthContext> {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const url = testDatabaseUrl();
  const { db, pool } = createDb(url);
  const env = parseEnv({
    DATABASE_URL: url,
    BETTER_AUTH_SECRET: 'secret-de-test-0123456789abcdef0123456789',
    BETTER_AUTH_URL: baseUrl,
    AUTH_TRUSTED_ORIGINS: TRUSTED_ORIGIN,
    AUTH_RATE_LIMIT_MAX: String(options.rateLimitMax ?? 1000),
    AUTH_RATE_LIMIT_WINDOW_S: String(options.rateLimitWindowS ?? 60),
    ...(options.trustedProxies ? { AUTH_TRUSTED_PROXIES: options.trustedProxies.join(',') } : {}),
  });
  const logs: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      logs.push(String(chunk));
      cb();
    },
  });
  const auth = createAuth({ db, env });
  const app = await buildApp({
    db,
    auth,
    resolveSession: createSessionResolver(auth),
    trustedProxies: env.AUTH_TRUSTED_PROXIES,
    logger: { level: 'info', stream },
  });
  await app.ready();
  return {
    app,
    pool,
    db,
    baseUrl,
    logs,
    close: async () => {
      await app.close();
      await pool.end().catch(() => undefined);
    },
  };
}

export async function resetAuthData(ctx: AuthContext): Promise<void> {
  await cleanData(ctx.pool);
}

export interface Reply {
  status: number;
  body: Record<string, unknown> & { message?: string; error?: string; details?: unknown };
  raw: string;
  setCookies: string[];
  headers: Record<string, unknown>;
}

let ipCounter = 0;

/** Client HTTP avec jar de cookies ; chaque client a sa propre IP (X-Real-IP) sauf indication. */
export class AuthClient {
  readonly jar = new Map<string, string>();
  ip: string;

  constructor(
    private readonly ctx: AuthContext,
    ip?: string,
  ) {
    ipCounter += 1;
    this.ip = ip ?? `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
  }

  cookieHeader(): string {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async request(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    opts: {
      body?: unknown;
      headers?: Record<string, string>;
      origin?: string | null;
      cookie?: string | null;
      ip?: string;
      /** Adresse du pair TCP simulé (défaut : 127.0.0.1, proxy de confiance). */
      peer?: string;
    } = {},
  ): Promise<Reply> {
    const headers: Record<string, string> = { 'x-real-ip': opts.ip ?? this.ip, ...opts.headers };
    const cookie = opts.cookie === undefined ? this.cookieHeader() : opts.cookie;
    if (cookie) headers['cookie'] = cookie;
    const origin = opts.origin === undefined ? this.ctx.baseUrl : opts.origin;
    if (origin !== null && method !== 'GET') headers['origin'] = origin;
    const hasBody = opts.body !== undefined;
    if (hasBody) headers['content-type'] = 'application/json';
    const res = await this.ctx.app.inject({
      method,
      url,
      headers,
      ...(opts.peer ? { remoteAddress: opts.peer } : {}),
      ...(hasBody ? { payload: JSON.stringify(opts.body) } : {}),
    });
    const sc = res.headers['set-cookie'];
    const setCookies = sc === undefined ? [] : Array.isArray(sc) ? sc : [sc];
    for (const line of setCookies) this.store(line);
    let body: Reply['body'] = {};
    try {
      const parsed: unknown = JSON.parse(res.body);
      if (parsed && typeof parsed === 'object') body = parsed as Reply['body'];
    } catch {
      // corps non JSON
    }
    return { status: res.statusCode, body, raw: res.body, setCookies, headers: res.headers };
  }

  private store(line: string): void {
    const [pair = '', ...attrs] = line.split(';');
    const eq = pair.indexOf('=');
    if (eq < 0) return;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    const maxAge = attrs.find((a) => /^\s*max-age\s*=/i.test(a));
    const expired = maxAge !== undefined && Number(maxAge.split('=')[1]) <= 0;
    if (value === '' || expired) this.jar.delete(name);
    else this.jar.set(name, value);
  }

  signUp(
    email: string,
    password = PASSWORD,
    name?: string,
    opts: { origin?: string | null; peer?: string } = {},
  ) {
    return this.request('POST', '/auth/sign-up/email', {
      body: { email, password, ...(name === undefined ? {} : { name }) },
      ...opts,
    });
  }

  signIn(email: string, password = PASSWORD, opts: { origin?: string | null; peer?: string } = {}) {
    return this.request('POST', '/auth/sign-in/email', { body: { email, password }, ...opts });
  }

  signOut() {
    return this.request('POST', '/auth/sign-out', { body: {} });
  }

  get(url: string, headers?: Record<string, string>) {
    return this.request('GET', url, headers ? { headers } : {});
  }
}

/** Inscription réelle ; renvoie le client connecté. */
export async function signedUpClient(
  ctx: AuthContext,
  email: string,
  password = PASSWORD,
  name?: string,
): Promise<AuthClient> {
  const client = new AuthClient(ctx);
  const res = await client.signUp(email, password, name);
  if (res.status !== 200) throw new Error(`inscription échouée (${res.status}) : ${res.raw}`);
  return client;
}

export async function userIdOf(ctx: AuthContext, email: string): Promise<string> {
  const r = await ctx.pool.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = $1', [
    email.toLowerCase(),
  ]);
  const id = r.rows[0]?.id;
  if (!id) throw new Error(`utilisateur introuvable : ${email}`);
  return id;
}

export async function count(ctx: AuthContext, sqlText: string, params: unknown[] = []) {
  const r = await ctx.pool.query<{ n: string }>(sqlText, params);
  return Number(r.rows[0]?.n ?? 0);
}
