/* global fetch, AbortSignal */
// Gestion de processus de la pile e2e (effets de bord, POSIX uniquement : groupes de processus).
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import net from 'node:net';
import { ROOT } from './env.mjs';

/** Groupes de processus lancés et pas encore confirmés arrêtés (repli à la sortie du processus). */
const liveGroups = new Set();

process.on('exit', () => {
  for (const pid of liveGroups) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // déjà terminé
    }
  }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Lance une commande dans son propre groupe de processus, sortie redirigée vers un fichier de log.
 * @param {{ cmd: string, args: string[], env: Record<string, string>, logFile: string, cwd?: string }} options
 * @returns {import('node:child_process').ChildProcess}
 */
export function startDetached({ cmd, args, env, logFile, cwd = ROOT }) {
  mkdirSync(dirname(logFile), { recursive: true });
  const fd = openSync(logFile, 'w');
  try {
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] });
    child.on('error', () => {});
    if (child.pid) liveGroups.add(child.pid);
    return child;
  } finally {
    closeSync(fd);
  }
}

/**
 * Arrête le groupe de processus d'un enfant : SIGTERM, puis SIGKILL après `graceMs`.
 * @param {import('node:child_process').ChildProcess | undefined} child
 * @param {number} [graceMs]
 * @returns {Promise<void>}
 */
export async function stopGroup(child, graceMs = 5000) {
  if (!child?.pid) return;
  const pid = child.pid;
  try {
    await terminateGroup(pid, graceMs);
  } finally {
    liveGroups.delete(pid);
  }
}

async function terminateGroup(pid, graceMs) {
  const alive = () => {
    try {
      process.kill(-pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  if (!alive()) return;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    return;
  }
  const deadline = Date.now() + graceMs;
  while (alive() && Date.now() < deadline) await sleep(100);
  if (alive()) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // déjà terminé
    }
  }
}

/**
 * Lance une étape longue de façon asynchrone, dans son propre groupe de processus, en héritant de
 * la sortie. Le processus orchestrateur reste libre de traiter les signaux (SIGINT/SIGTERM/SIGHUP)
 * et d'arrêter le groupe ; `children` reçoit l'enfant pour que le nettoyage l'inclue.
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ env?: Record<string, string | undefined>, cwd?: string, register?: (child: import('node:child_process').ChildProcess) => void }} [options]
 * @returns {Promise<number>} code de sortie (1 si non lancée ou tuée par un signal)
 */
export function runGroup(cmd, args, { env = process.env, cwd = ROOT, register } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: 'inherit' });
    if (child.pid) liveGroups.add(child.pid);
    register?.(child);
    child.once('error', (error) => {
      console.error(`Impossible d'exécuter « ${cmd} » : ${error.message}`);
      resolve(1);
    });
    child.once('close', (code) => {
      // Les éventuels descendants restants sont arrêtés avec le groupe.
      stopGroup(child, 1000).finally(() => resolve(code ?? 1));
    });
  });
}

/**
 * Code HTTP d'une URL, ou `null` si injoignable.
 * @param {string} url
 * @returns {Promise<number | null>}
 */
export async function httpStatus(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return response.status;
  } catch {
    return null;
  }
}

/**
 * Attend qu'une URL réponde en 2xx. Renvoie le dernier code vu (`null` : injoignable).
 * @param {string} url
 * @param {{ timeoutMs?: number, intervalMs?: number, isAlive?: () => boolean }} [options]
 * @returns {Promise<number | null>}
 */
export async function waitForHttp(url, { timeoutMs = 60000, intervalMs = 250, isAlive } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await httpStatus(url);
    if (last !== null && last >= 200 && last < 300) return last;
    if (isAlive && !isAlive()) return last;
    await sleep(intervalMs);
  }
  return last;
}

/**
 * Indique si un port local est déjà en écoute (IPv4 ou IPv6).
 * @param {number} port
 * @returns {Promise<boolean>}
 */
export async function isPortBusy(port) {
  const attempt = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ port, host });
      socket.setTimeout(1000);
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.once('error', () => resolve(false));
    });
  const results = await Promise.all([attempt('127.0.0.1'), attempt('::1')]);
  return results.some(Boolean);
}

let terminationCode = null;

/**
 * Code de sortie du signal d'arrêt reçu (130/143/129), ou `null` si aucun : il prime sur le code
 * du flux principal, qui peut finir avant le gestionnaire de signal.
 * @returns {number | null}
 */
export function receivedTerminationCode() {
  return terminationCode;
}

/**
 * Appelle `cleanup` sur SIGINT/SIGTERM/SIGHUP, attend sa fin réelle puis quitte avec 130/143/129.
 * `cleanup` doit renvoyer la même promesse à tous ses appelants (voir `once`).
 * @param {() => Promise<void>} cleanup
 */
export function onTerminate(cleanup) {
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ]) {
    process.on(signal, () => {
      if (terminationCode !== null) return;
      terminationCode = code;
      console.error(`\nSignal ${signal} reçu : arrêt de la pile e2e…`);
      cleanup()
        .catch((error) => console.error(error.message))
        .finally(() => process.exit(code));
    });
  }
}
