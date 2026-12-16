// Relais de signaux au groupe de processus (startPiped) : scripts Node jetables, vrais processus.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const procUrl = pathToFileURL(join(import.meta.dirname, 'proc.mjs')).href;
const signalsUrl = pathToFileURL(join(import.meta.dirname, 'signals.mjs')).href;

let dir;
const pidsToClean = [];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'numee-proc-'));
});
afterEach(() => {
  for (const pid of pidsToClean.splice(0)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // déjà mort
    }
  }
  rmSync(dir, { recursive: true, force: true });
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function until(predicate, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('délai dépassé');
    await sleep(25);
  }
}

/** Écrit l'orchestrateur (comme ci-local), l'enfant direct (comme pnpm) et le petit-enfant. */
function writeScripts({ stubborn }) {
  const grandchild = join(dir, 'grandchild.mjs');
  const child = join(dir, 'child.mjs');
  const parent = join(dir, 'parent.mjs');
  writeFileSync(
    grandchild,
    `import { writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(dir, 'grandchild.pid'))}, String(process.pid));
const stubborn = ${stubborn};
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(s, () => {
    if (stubborn) return;
    setTimeout(() => {
      writeFileSync(${JSON.stringify(join(dir, 'cleaned'))}, s);
      process.exit(0);
    }, 400);
  });
}
setInterval(() => {}, 1000);
`,
  );
  // L'enfant direct quitte tout de suite sur signal (cas d'un pnpm qui part avant son petit-enfant).
  writeFileSync(
    child,
    `import { spawn } from 'node:child_process';
spawn(process.execPath, [${JSON.stringify(grandchild)}], { stdio: 'ignore' });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
setInterval(() => {}, 1000);
`,
  );
  writeFileSync(
    parent,
    `import { startPiped } from ${JSON.stringify(procUrl)};
import { TERMINATION_SIGNALS, decideSignal } from ${JSON.stringify(signalsUrl)};
const step = startPiped(process.execPath, [${JSON.stringify(child)}], { killAfterMs: 1500 });
let received = null;
for (const [signal] of TERMINATION_SIGNALS) {
  process.on(signal, () => {
    const d = decideSignal(received, signal);
    if (!d.relay) return;
    received = d.code;
    step.relay(signal);
  });
}
const { code } = await step.done;
process.exit(received ?? code);
`,
  );
  return parent;
}

async function run({ stubborn = false, signals }) {
  const parent = writeScripts({ stubborn });
  const proc = spawn(process.execPath, [parent], { stdio: 'ignore' });
  pidsToClean.push(proc.pid);
  const exited = new Promise((resolve) => proc.once('exit', (code) => resolve(code)));
  const pidFile = join(dir, 'grandchild.pid');
  await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8') !== '');
  const grandchildPid = Number(readFileSync(pidFile, 'utf8'));
  pidsToClean.push(grandchildPid);
  await sleep(100);
  for (const signal of signals) {
    proc.kill(signal); // au seul orchestrateur, pas au groupe
    await sleep(60);
  }
  const code = await exited;
  return { code, grandchildPid };
}

describe('startPiped : relais d’un signal au groupe de l’étape', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ])(
    '%s reçu par l’orchestrateur : le petit-enfant finit son nettoyage avant la sortie (%i)',
    async (signal, expected) => {
      const { code, grandchildPid } = await run({ signals: [signal] });
      expect(code).toBe(expected);
      expect(readFileSync(join(dir, 'cleaned'), 'utf8')).toBe(signal);
      expect(alive(grandchildPid)).toBe(false);
    },
  );

  it('un second signal est ignoré : un seul relais, code du premier', async () => {
    const { code, grandchildPid } = await run({ signals: ['SIGINT', 'SIGTERM'] });
    expect(code).toBe(130);
    expect(readFileSync(join(dir, 'cleaned'), 'utf8')).toBe('SIGINT');
    expect(alive(grandchildPid)).toBe(false);
  });

  it('repli SIGKILL si le petit-enfant ignore le signal', async () => {
    const { code, grandchildPid } = await run({ stubborn: true, signals: ['SIGTERM'] });
    expect(code).toBe(143);
    expect(existsSync(join(dir, 'cleaned'))).toBe(false);
    expect(alive(grandchildPid)).toBe(false);
  });
});
