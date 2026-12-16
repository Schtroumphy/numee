import type { FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { createSessionResolver } from './resolve-session';

type GetSessionArgs = { headers: Headers };

function fakeAuth(result: unknown) {
  const getSession = vi.fn<(args: GetSessionArgs) => Promise<unknown>>(() =>
    Promise.resolve(result),
  );
  return { auth: { api: { getSession } } as never, getSession };
}

const request = (headers: Record<string, string | string[] | undefined>) =>
  ({ headers }) as unknown as FastifyRequest;

describe('createSessionResolver', () => {
  it("CA4 · session valide : renvoie uniquement l'id de l'utilisateur", async () => {
    const { auth } = fakeAuth({
      session: { id: 's1', token: 'secret-token' },
      user: { id: 'u1', email: 'a@b.fr' },
    });
    const user = await createSessionResolver(auth)(request({ cookie: 'x=y' }));
    expect(user).toEqual({ id: 'u1' });
  });

  it('CA7 · aucune session : null (jamais de repli)', async () => {
    const { auth } = fakeAuth(null);
    await expect(createSessionResolver(auth)(request({}))).resolves.toBeNull();
  });

  it('CA4 · transmet le cookie de la requête à Better Auth', async () => {
    const { auth, getSession } = fakeAuth(null);
    await createSessionResolver(auth)(request({ cookie: 'better-auth.session_token=abc' }));
    expect(getSession).toHaveBeenCalledTimes(1);
    const arg = getSession.mock.calls[0]?.[0];
    expect(arg?.headers).toBeInstanceOf(Headers);
    expect(arg?.headers.get('cookie')).toBe('better-auth.session_token=abc');
  });

  it("CA8 · l'identité vient de la session, pas des en-têtes x-user-id/user_id", async () => {
    const { auth } = fakeAuth({ session: { id: 's' }, user: { id: 'u-session' } });
    const user = await createSessionResolver(auth)(
      request({ cookie: 'c=1', 'x-user-id': 'u-autre', 'x-test-session': 'u-autre' }),
    );
    expect(user).toEqual({ id: 'u-session' });
  });
});
