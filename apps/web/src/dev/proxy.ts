/** Variables d'environnement lues par la config de développement (toutes optionnelles). */
export type DevEnv = Readonly<Record<string, string | undefined>>;

export interface DevPorts {
  readonly apiPort: number;
  readonly webPort: number;
}

const DEFAULT_API_PORT = 3000;
const DEFAULT_WEB_PORT = 5173;

function parsePort(value: string | undefined, fallback: number): number {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : fallback;
}

/** Ports API et web : valeurs de `.env` ou défauts (3000 / 5173). */
export function resolvePorts(env: DevEnv): DevPorts {
  return {
    apiPort: parsePort(env['API_PORT'], DEFAULT_API_PORT),
    webPort: parsePort(env['WEB_PORT'], DEFAULT_WEB_PORT),
  };
}

export interface ProxyEntry {
  readonly target: string;
  readonly changeOrigin: boolean;
  readonly rewrite: (path: string) => string;
}

/**
 * Proxy de dev identique à nginx (ADR 0006 §6) : `/api/x` -> `http://localhost:<API_PORT>/x`.
 * Le préfixe `/api` est retiré avant l'API.
 */
export function buildProxy(env: DevEnv): Record<string, ProxyEntry> {
  const { apiPort } = resolvePorts(env);
  return {
    '/api': {
      target: `http://localhost:${apiPort}`,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };
}
