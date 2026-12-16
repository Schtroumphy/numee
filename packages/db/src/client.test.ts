import { describe, expect, it, vi } from 'vitest';
import { createDb } from './client.js';
import { MESSAGES } from './errors.js';

describe('createDb', () => {
  it('ne plante pas sur une erreur du pool et journalise une ligne française', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { pool, close } = createDb('postgresql://u:p@127.0.0.1:1/x');
    expect(() => pool.emit('error', new Error('terminating connection'))).not.toThrow();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]?.[0])).toContain('Connexion à la base perdue');
    expect(String(spy.mock.calls[0]?.[0])).toContain(MESSAGES.unexpected);
    await close();
    spy.mockRestore();
  });
});
