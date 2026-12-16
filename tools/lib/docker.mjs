import { spawnSync } from 'node:child_process';
import { ROOT } from './env.mjs';

export const DOCKER_DOWN_MESSAGE = "Docker n'est pas démarré.";

/** Exécute une commande en héritant des flux ; renvoie son code de sortie (1 si non lancée). */
export function run(cmd, args = [], options = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...options });
  if (result.error) {
    console.error(`Impossible d'exécuter « ${cmd} » : ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

/** Quitte avec le code 1 si le démon Docker ne répond pas (`docker info`). */
export function requireDocker({
  check = () => run('docker', ['info'], { stdio: 'ignore' }) === 0,
  error = console.error,
  exit = process.exit,
} = {}) {
  if (!check()) {
    error(DOCKER_DOWN_MESSAGE);
    exit(1);
    return false;
  }
  return true;
}
