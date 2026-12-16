// CI locale (ADR 0009 §11) : pnpm ci:local [--sans-docker] [--sans-e2e]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSteps, decideStep, exitCode, summarize } from './lib/ci.mjs';
import { requireDocker } from './lib/docker.mjs';
import { ROOT, requireEnvFile } from './lib/env.mjs';

const args = process.argv.slice(2);
const known = ['--sans-docker', '--sans-e2e'];
const unknown = args.filter((arg) => !known.includes(arg));
if (unknown.length > 0) {
  console.error(`Option inconnue : ${unknown.join(', ')}. Options : ${known.join(', ')}.`);
  process.exit(2);
}
const flags = { sansDocker: args.includes('--sans-docker'), sansE2e: args.includes('--sans-e2e') };

// Prérequis vérifiés avant la première étape (échec en quelques secondes).
if (!flags.sansDocker) {
  requireEnvFile();
  requireDocker();
}

const rootScripts = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).scripts ?? {};
const steps = buildSteps({ flags, rootScripts });

// Sortie sans couleur pour que le comptage des tests soit fiable.
const childEnv = { ...process.env, NO_COLOR: '1' };
delete childEnv.FORCE_COLOR;

// Signaux : relayés à l'étape en cours, puis sortie après sa fin réelle (pas d'orphelin).
let currentChild = null;
let pendingExit = null;
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
]) {
  process.on(signal, () => {
    pendingExit ??= code;
    console.error(`\nSignal ${signal} reçu : arrêt de l'étape en cours…`);
    if (currentChild) currentChild.kill(signal);
    else process.exit(code);
  });
}

/** Lance une étape en diffusant sa sortie et en la copiant pour l'analyse. */
function runStep(step) {
  return new Promise((resolveStep) => {
    let output = '';
    const child = spawn(step.cmd, step.args, {
      cwd: ROOT,
      env: childEnv,
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    currentChild = child;
    const forward = (stream, sink) =>
      stream.on('data', (chunk) => {
        output += chunk.toString();
        sink.write(chunk);
      });
    forward(child.stdout, process.stdout);
    forward(child.stderr, process.stderr);
    child.on('error', (error) => {
      output += `\n${error.message}\n`;
      resolveStep({ code: 1, output });
    });
    child.on('close', (code) => {
      currentChild = null;
      resolveStep({ code: code ?? 1, output });
    });
  });
}

const results = [];
let failed = false;
for (const [index, step] of steps.entries()) {
  if (failed) {
    results.push({ name: step.name, outcome: 'skipped', durationMs: 0 });
    continue;
  }
  console.log(`\n▶ Étape ${index + 1}/${steps.length} · ${step.name} (${step.id})\n`);
  const started = Date.now();
  const { code, output } = step.missing ? { code: null, output: '' } : await runStep(step);
  if (pendingExit !== null) process.exit(pendingExit);
  const decision = decideStep({
    code,
    output,
    expectsTests: step.tests,
    missing: step.missing,
    problem: step.problem,
  });
  results.push({
    name: step.name,
    outcome: decision.outcome,
    durationMs: Date.now() - started,
    ...(decision.message ? { message: decision.message } : {}),
  });
  if (decision.outcome !== 'ok') {
    failed = true;
    console.error(`\n✖ Étape « ${step.name} » en échec : ${decision.message}`);
  }
}

console.log(`\n${summarize(results, { flags })}`);
process.exit(exitCode(results));
