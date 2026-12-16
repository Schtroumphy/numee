import { describe, expect, it } from 'vitest';
import { once } from './once.mjs';

describe('once (nettoyage unique, attendu par tous les appelants)', () => {
  it('exécute fn une seule fois', async () => {
    let calls = 0;
    const run = once(async () => {
      calls += 1;
    });
    await Promise.all([run(), run(), run()]);
    expect(calls).toBe(1);
  });

  it('le second appelant attend la fin du premier travail (pas de retour immédiat)', async () => {
    let finished = false;
    const run = once(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      finished = true;
    });
    const first = run();
    await run();
    expect(finished).toBe(true);
    await first;
  });

  it('propage la même erreur à tous les appelants', async () => {
    const run = once(async () => {
      throw new Error('boum');
    });
    await expect(run()).rejects.toThrow('boum');
    await expect(run()).rejects.toThrow('boum');
  });
});
