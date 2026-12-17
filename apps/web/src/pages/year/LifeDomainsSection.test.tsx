import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditA11y, formatViolations } from '../../test/axe';
import { TEST_USER, renderApp } from '../../test/render';

interface Domain {
  id: string;
  name: string;
  emoji: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

const NOW = '2026-01-01T00:00:00.000Z';
const mk = (id: string, name: string, emoji: string | null, position: number): Domain => ({
  id,
  name,
  emoji,
  position,
  createdAt: NOW,
  updatedAt: NOW,
});

const SIX = (): Domain[] => [
  mk('d1', 'Santé', '🌿', 0),
  mk('d2', 'Voyages', '✈️', 1),
  mk('d3', 'Carrière', '🚀', 2),
];

interface Call {
  method: string;
  url: string;
  body: unknown;
}

/** API simulée, avec état : /api/life-domains (liste, création, modification, ordre, suppression). */
function fakeServer(
  initial: Domain[],
  opts: { goalsIn?: string[]; orderStatus?: number; goneOnDelete?: boolean } = {},
) {
  let domains = [...initial];
  const calls: Call[] = [];
  let seq = 100;
  const json = (status: number, body: unknown) =>
    Promise.resolve(
      status === 204
        ? new Response(null, { status })
        : new Response(JSON.stringify(body), {
            status,
            headers: { 'content-type': 'application/json' },
          }),
    );
  const fn = vi.fn<typeof fetch>((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.split('?')[0] ?? url;
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    if (path === '/api/auth/get-session') return json(200, { user: TEST_USER });
    if (!path.startsWith('/api/life-domains'))
      return json(404, { error: 'not_found', message: 'x' });
    calls.push({ method, url, body });
    const sorted = () => [...domains].sort((a, b) => a.position - b.position);
    if (method === 'GET') return json(200, sorted());
    if (method === 'POST') {
      const b = body as { name: string; emoji?: string | null };
      const d = mk(`n${(seq += 1)}`, b.name, b.emoji ?? null, domains.length);
      domains.push(d);
      return json(201, d);
    }
    if (method === 'PUT') {
      if (opts.orderStatus && opts.orderStatus !== 200) {
        return json(opts.orderStatus, {
          error: 'invalid_reorder',
          message: 'Liste de domaines invalide pour le réordonnancement.',
        });
      }
      const ids = (body as { ids: string[] }).ids;
      domains = ids.map((id, position) => ({ ...domains.find((d) => d.id === id)!, position }));
      return json(200, sorted());
    }
    const id = path.split('/').pop()!;
    if (method === 'PATCH') {
      domains = domains.map((d) => (d.id === id ? { ...d, ...(body as object) } : d));
      return json(
        200,
        domains.find((d) => d.id === id),
      );
    }
    if (method === 'DELETE') {
      const target = new URL(url, 'http://x').searchParams.get('moveGoalsTo');
      if (opts.goneOnDelete) {
        domains = domains.filter((d) => d.id !== id);
        return json(404, { error: 'not_found', message: 'Domaine introuvable.' });
      }
      if ((opts.goalsIn ?? []).includes(id)) {
        if (domains.length === 1) {
          return json(409, {
            error: 'life_domain_last_with_goals',
            message:
              'Impossible de supprimer votre seul domaine tant qu’il contient des objectifs.',
          });
        }
        if (!target) {
          return json(409, {
            error: 'life_domain_in_use',
            message:
              'Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer.',
          });
        }
      }
      domains = domains.filter((d) => d.id !== id).map((d, position) => ({ ...d, position }));
      return json(204, null);
    }
    return json(405, {});
  });
  vi.stubGlobal('fetch', fn);
  return {
    calls,
    mutations: () => calls.filter((c) => c.method !== 'GET'),
    domains: () => domains,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const names = () =>
  screen
    .getAllByRole('listitem')
    .map((li) => li.textContent ?? '')
    .filter((t) => /Santé|Voyages|Carrière|Sport/.test(t));

function open(initial: Domain[], opts?: Parameters<typeof fakeServer>[1]) {
  const server = fakeServer(initial, opts);
  const utils = renderApp('/annee', { installFetch: false, session: TEST_USER });
  return { server, ...utils };
}

describe('CA2 · liste des domaines', () => {
  it('affiche les domaines dans l’ordre avec emoji et nom', async () => {
    open(SIX());
    await screen.findByText('Santé');
    const items = await screen.findAllByRole('listitem');
    const text = items.map((i) => i.textContent ?? '').join('|');
    expect(text.indexOf('Santé')).toBeLessThan(text.indexOf('Voyages'));
    expect(text.indexOf('Voyages')).toBeLessThan(text.indexOf('Carrière'));
    expect(text).toContain('🌿');
    expect(text).toContain('🚀');
  });

  it('aucun domaine : « Aucun domaine pour l’instant » et une action pour en créer', async () => {
    open([]);
    expect(await screen.findByText(/Aucun domaine pour l.instant/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Ajouter un domaine/i })).toBeVisible();
  });
});

describe('CA3 · création', () => {
  it('crée un domaine (emoji facultatif) ; il apparaît en dernier', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Ajouter un domaine/i }));
    await user.type(screen.getByLabelText(/nom/i), 'Sport');
    await user.click(screen.getByRole('button', { name: /^(ajouter|créer|enregistrer)/i }));
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({ method: 'POST', body: { name: 'Sport' } });
    await waitFor(() => expect(names().at(-1)).toContain('Sport'));
  });

  it('nom d’espaces : message d’erreur affiché, aucun appel d’écriture', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Ajouter un domaine/i }));
    await user.type(screen.getByLabelText(/nom/i), '   ');
    await user.click(screen.getByRole('button', { name: /^(ajouter|créer|enregistrer)/i }));
    expect(await screen.findByText('Le nom du domaine est obligatoire.')).toBeVisible();
    expect(server.mutations()).toHaveLength(0);
  });
});

describe('CA4 · modification', () => {
  it('renomme un domaine', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Modifier Santé/i }));
    const field = screen.getByLabelText(/nom/i);
    await user.clear(field);
    await user.type(field, 'Bien-être');
    await user.click(screen.getByRole('button', { name: /^(enregistrer|modifier|valider)/i }));
    await waitFor(() =>
      expect(server.mutations()[0]).toMatchObject({
        method: 'PATCH',
        body: { name: 'Bien-être' },
      }),
    );
    expect(await screen.findByText('Bien-être')).toBeVisible();
  });

  it('retire l’emoji (champ vidé => null ou chaîne vide acceptée par le schéma)', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Modifier Santé/i }));
    await user.clear(screen.getByLabelText(/emoji/i));
    await user.click(screen.getByRole('button', { name: /^(enregistrer|modifier|valider)/i }));
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    const body = server.mutations()[0]?.body as { emoji?: string | null };
    expect(['', null]).toContain(body.emoji);
  });

  it('nom vidé : erreur affichée, aucun appel', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Modifier Santé/i }));
    await user.clear(screen.getByLabelText(/nom/i));
    await user.click(screen.getByRole('button', { name: /^(enregistrer|modifier|valider)/i }));
    expect(await screen.findByText('Le nom du domaine est obligatoire.')).toBeVisible();
    expect(server.mutations()).toHaveLength(0);
  });
});

describe('CA5 · réordonnancement', () => {
  it('« Descendre Santé » (clavier : Entrée) envoie le nouvel ordre et l’annonce', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    const down = screen.getByRole('button', { name: /Descendre Santé/i });
    down.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({
      method: 'PUT',
      body: { ids: ['d2', 'd1', 'd3'] },
    });
    await waitFor(() => expect(names()[0]).toContain('Voyages'));
    const live = document.querySelector('[aria-live="polite"]');
    await waitFor(() => expect(live?.textContent).toMatch(/Santé.*position 2 sur 3/));
  });

  it('« Monter » désactivé sur le premier, « Descendre » désactivé sur le dernier', async () => {
    open(SIX());
    await screen.findByText('Santé');
    expect(screen.getByRole('button', { name: /Monter Santé/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Descendre Carrière/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Monter Voyages/i })).toBeEnabled();
  });

  it('erreur 400 invalid_reorder : message affiché, liste rechargée dans l’ordre serveur', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX(), { orderStatus: 400 });
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Descendre Santé/i }));
    expect(await screen.findByText(/La liste a changé, elle a été rechargée/)).toBeVisible();
    await waitFor(() => expect(names()[0]).toContain('Santé'));
    expect(server.calls.filter((c) => c.method === 'GET').length).toBeGreaterThan(1);
  });
});

describe('CA6 · suppression sans objectif', () => {
  it('confirmation nommée ; annulation sans appel', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Supprimer le domaine « Santé » \?/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: /annuler/i }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(server.mutations()).toHaveLength(0);
    expect(screen.getByText('Santé')).toBeVisible();
  });

  it('confirmation : le domaine disparaît', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX());
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^supprimer/i }));
    await waitFor(() => expect(server.mutations()[0]).toMatchObject({ method: 'DELETE' }));
    await waitFor(() => expect(screen.queryByText('Santé')).toBeNull());
  });
});

describe('régressions de revue', () => {
  it('domaine déjà supprimé ailleurs (404) : dialogue refermé, actions de nouveau disponibles', async () => {
    const user = userEvent.setup();
    open(SIX(), { goneOnDelete: true });
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^supprimer/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await screen.findByRole('button', { name: /Modifier Voyages/i })).toBeVisible();
  });

  it('nom contenant « $& » : affiché tel quel dans la confirmation', async () => {
    const user = userEvent.setup();
    open([mk('d1', 'A$&B', null, 0), mk('d2', 'Voyages', null, 1)]);
    await screen.findByText('A$&B');
    await user.click(screen.getByRole('button', { name: /Supprimer A\$&B/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Supprimer le domaine « A\$&B » \?/)).toBeVisible();
  });
});

describe('CA7 · suppression avec objectifs', () => {
  it('409 : message + choix obligatoire (bouton inactif), puis appel avec moveGoalsTo', async () => {
    const user = userEvent.setup();
    const { server } = open(SIX(), { goalsIn: ['d1'] });
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^supprimer/i }));
    expect(
      await within(dialog).findByText(
        'Ce domaine contient encore des objectifs : choisissez un domaine où les déplacer.',
      ),
    ).toBeVisible();
    const select = within(dialog).getByLabelText(/Déplacer les objectifs vers/i);
    expect((select as HTMLSelectElement).value).toBe('');
    const confirm = within(dialog).getByRole('button', { name: /supprimer|déplacer/i });
    expect(confirm).toBeDisabled();
    const before = server.mutations().length;
    await user.selectOptions(select, 'd2');
    await user.click(within(dialog).getByRole('button', { name: /supprimer|déplacer/i }));
    await waitFor(() => expect(server.mutations().length).toBe(before + 1));
    expect(server.mutations().at(-1)?.url).toContain('moveGoalsTo=d2');
    await waitFor(() => expect(screen.queryByText('Santé')).toBeNull());
  });

  it('seul domaine avec objectifs : message dédié, pas de choix de destination', async () => {
    const user = userEvent.setup();
    open([mk('d1', 'Santé', '🌿', 0)], { goalsIn: ['d1'] });
    await screen.findByText('Santé');
    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^supprimer/i }));
    expect(
      await within(dialog).findByText(/Impossible de supprimer votre seul domaine/),
    ).toBeVisible();
    expect(within(dialog).queryByLabelText(/Déplacer les objectifs vers/i)).toBeNull();
  });
});

describe('CA8 · accessibilité', () => {
  it('axe : liste, formulaire, dialogue et état vide sans violation', async () => {
    const user = userEvent.setup();
    const { container } = open(SIX(), { goalsIn: ['d1'] });
    await screen.findByText('Santé');
    expect(formatViolations(await auditA11y(container))).toBe('');

    await user.click(screen.getByRole('button', { name: /Ajouter un domaine/i }));
    expect(formatViolations(await auditA11y(container))).toBe('');

    await user.click(screen.getByRole('button', { name: /Supprimer Santé/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^supprimer/i }));
    await within(dialog).findByLabelText(/Déplacer les objectifs vers/i);
    expect(formatViolations(await auditA11y(container))).toBe('');
  });

  it('axe : état vide sans violation', async () => {
    const { container } = open([]);
    await screen.findByText(/Aucun domaine pour l.instant/);
    expect(formatViolations(await auditA11y(container))).toBe('');
  });

  it('chaque action a un nom accessible explicite incluant le domaine', async () => {
    open(SIX());
    await screen.findByText('Santé');
    for (const verb of ['Monter', 'Descendre', 'Modifier', 'Supprimer']) {
      expect(
        screen.getByRole('button', { name: new RegExp(`${verb} Voyages`, 'i') }),
      ).toBeVisible();
    }
  });
});
