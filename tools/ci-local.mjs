// CI locale (ADR 0009 §11) : pnpm ci:local [--sans-docker] [--sans-e2e]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSteps, decideStep, exitCode, summarize } from './lib/ci.mjs';
import { requireDocker } from './lib/docker.mjs';
import { ROOT, requireEnvFile } from './lib/env.mjs';
import { startPiped } from './lib/proc.mjs';
import { TERMINATION_SIGNALS, decideSignal } from './lib/signals.mjs';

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

// Signaux : relayés UNE fois au groupe de l'étape en cours (détachée : le terminal ne l'atteint
// pas directement), puis sortie après la fin réelle du groupe (pas d'orphelin, repli SIGKILL).
let currentStep = null;
let receivedCode = null;
for (const [signal] of TERMINATION_SIGNALS) {
  process.on(signal, () => {
    const decision = decideSignal(receivedCode, signal);
    if (!decision.relay) return;
    receivedCode = decision.code;
    console.error(`\nSignal ${signal} reçu : arrêt de l'étape en cours…`);
    if (currentStep) currentStep.relay(signal);
    else process.exit(decision.code);
  });
}

/** Lance une étape en diffusant sa sortie et en la copiant pour l'analyse. */
async function runStep(step) {
  let output = '';
  currentStep = startPiped(step.cmd, step.args, {
    env: childEnv,
    onOutput: (chunk, stream) => {
      output += chunk.toString();
      (stream === 'stdout' ? process.stdout : process.stderr).write(chunk);
    },
  });
  const { code, error } = await currentStep.done;
  currentStep = null;
  if (error) output += `\n${error.message}\n`;
  return { code, output };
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
  if (receivedCode !== null) process.exit(receivedCode);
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
