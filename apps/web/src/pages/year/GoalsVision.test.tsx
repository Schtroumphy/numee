import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUserOutput } from '@numee/shared';
import { auditA11y, formatViolations } from '../../test/axe';
import { TEST_USER, renderApp } from '../../test/render';

/*
 * Tests de la tâche numee-xt2.4 (vision board et liste), écrits depuis la spec (CA1 à CA8).
 * Contrats ARIA supposés : groupe « Affichage des objectifs » avec deux boutons aria-pressed
 * « Vision board » / « Liste » ; en vision board chaque domaine est une région nommée par son
 * nom ; en liste, <ul aria-label="Liste des objectifs"> sans régions ; tuile/ligne = <li>.
 */

const YEAR = new Date().getFullYear();
const T0 = Date.parse('2026-01-01T00:00:00.000Z');
const at = (n: number) => new Date(T0 + n * 1000).toISOString();

interface Domain {
  id: string;
  name: string;
  emoji: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}
interface Goal {
  id: string;
  year: number;
  domainId: string;
  title: string;
  description: string | null;
  progress: number;
  imageUrl: string | null;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

const domain = (id: string, name: string, emoji: string | null, position: number): Domain => ({
  id,
  name,
  emoji,
  position,
  createdAt: at(0),
  updatedAt: at(0),
});
const DOMAINS = (): Domain[] => [
  domain('d1', 'Santé', '🌿', 0),
  domain('d2', 'Voyages', '✈️', 1),
  domain('d3', 'Maison', null, 2),
];
let created = 0;
const goal = (id: string, title: string, extra: Partial<Goal> = {}): Goal => ({
  id,
  year: YEAR,
  domainId: 'd2',
  title,
  description: null,
  progress: 0,
  imageUrl: null,
  status: 'active',
  createdAt: at((created += 1)),
  updatedAt: at(0),
  ...extra,
});

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const png = () => new File([PNG_BYTES], 'photo.png', { type: 'image/png' });

function fakeServer(domains: Domain[], initial: Goal[], sessionUser: SessionUserOutput) {
  let goals = [...initial];
  let seq = 0;
  const mutations: { method: string; url: string }[] = [];
  const json = (status: number, body: unknown) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      const path = url.split('?')[0] ?? url;
      if (path === '/api/auth/get-session') return json(200, { user: sessionUser });
      if (path === '/api/life-domains') return json(200, domains);
      if (!path.startsWith('/api/annual-goals')) return json(404, { error: 'not_found' });
      if (method !== 'GET') mutations.push({ method, url });
      const parts = path.split('/').filter(Boolean);
      const id = parts[2];
      const action = parts[3];
      const raw = init?.body;
      const patch = (p: Partial<Goal>) => {
        goals = goals.map((g) => (g.id === id ? { ...g, ...p } : g));
        return json(
          200,
          goals.find((g) => g.id === id),
        );
      };
      if (method === 'GET' && !id) {
        const wanted = Number(new URL(url, 'http://x').searchParams.get('year') ?? YEAR);
        return json(
          200,
          goals.filter((g) => g.year === wanted),
        );
      }
      if (method === 'POST' && !id) {
        const b = JSON.parse(raw as string) as Partial<Goal>;
        const made = goal(`n${(seq += 1)}`, b.title ?? '', {
          year: b.year ?? YEAR,
          domainId: b.domainId ?? 'd1',
          progress: b.progress ?? 0,
        });
        goals.push(made);
        return json(201, made);
      }
      if (method === 'PATCH') return patch(JSON.parse(raw as string) as Partial<Goal>);
      if (method === 'POST' && action === 'archive') return patch({ status: 'archived' });
      if (method === 'POST' && action === 'unarchive') return patch({ status: 'active' });
      if (method === 'PUT' && action === 'image')
        return patch({ imageUrl: `/annual-goals/${id}/image?v=${(seq += 1)}` });
      if (method === 'DELETE' && action === 'image') return patch({ imageUrl: null });
      return json(405, {});
    }),
  );
  return { mutations };
}

function open(goals: Goal[], domains: Domain[] = DOMAINS(), user: SessionUserOutput = TEST_USER) {
  const server = fakeServer(domains, goals, user);
  const utils = renderApp('/annee', { installFetch: false, session: user });
  return { server, ...utils };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const toggleGroup = () => screen.findByRole('group', { name: 'Affichage des objectifs' });
const boardBtn = () => screen.getByRole('button', { name: 'Vision board' });
const listBtn = () => screen.getByRole('button', { name: 'Liste' });
// Le layout rend déjà une région : on ne compte que les groupes nommés par un domaine.
const domainRegions = () =>
  ['Santé', 'Voyages', 'Maison', 'Finances']
    .map((name) => screen.queryByRole('region', { name }))
    .filter((r): r is HTMLElement => r !== null);
const listEl = () => screen.queryByRole('list', { name: 'Liste des objectifs' });
const itemOf = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

async function toList(user: ReturnType<typeof userEvent.setup>) {
  await user.click(listBtn());
  await waitFor(() => expect(listEl()).not.toBeNull());
}

const SAMPLE = () => [
  goal('g1', 'Marathon', { domainId: 'd1', progress: 50 }),
  goal('g2', 'Japon', { domainId: 'd2', progress: 0 }),
  goal('g3', 'Italie', { domainId: 'd2', progress: 100 }),
];

describe('CA1 · vision board par défaut', () => {
  it('CA1 : le vision board est la vue par défaut ; toggle présent', async () => {
    open(SAMPLE());
    await screen.findByText('Japon');
    await toggleGroup();
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(listBtn()).toHaveAttribute('aria-pressed', 'false');
    expect(listEl()).toBeNull();
  });

  it('CA1 : chaque tuile a l’emoji du domaine, le titre, la barre avec valeur et le pourcentage', async () => {
    open(SAMPLE());
    await screen.findByText('Japon');
    const marathon = itemOf('Marathon');
    expect(within(marathon).getByText('🌿')).toBeInTheDocument();
    expect(within(marathon).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(within(marathon).getByText(/50\s?%/)).toBeInTheDocument();
    const japon = itemOf('Japon');
    expect(within(japon).getByText('✈️')).toBeInTheDocument();
    expect(within(japon).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(within(itemOf('Italie')).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
  });

  it('CA1 : archivés et objectifs d’une autre année absents du board', async () => {
    const user = userEvent.setup();
    open([
      goal('g1', 'Actif'),
      goal('g2', 'Rangé', { status: 'archived' }),
      goal('g3', 'Autre année', { year: YEAR + 1 }),
    ]);
    await screen.findByText('Actif');
    expect(screen.queryByRole('button', { name: /Modifier Rangé/i })).toBeNull();
    expect(screen.queryByText('Autre année')).toBeNull();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    await toList(user);
    expect(screen.queryByText('Autre année')).toBeNull();
    expect(within(listEl()!).queryByText('Rangé')).toBeNull();
  });

  it('CA1 : objectif à 100 % reste actif, barre pleine', async () => {
    open([goal('g1', 'Fini', { progress: 100 })]);
    await screen.findByText('Fini');
    expect(screen.getByRole('button', { name: /Archiver Fini/i })).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});

describe('CA2 · image à la place de l’emoji', () => {
  for (const view of ['board', 'list'] as const) {
    it(`CA2 : image (alt = titre) remplace l’emoji en vue ${view}`, async () => {
      const user = userEvent.setup();
      open([goal('g1', 'Japon', { imageUrl: '/annual-goals/g1/image?v=1' })]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      const item = itemOf('Japon');
      const img = within(item).getByRole('img', { name: 'Japon' });
      expect(img).toHaveAttribute('alt', 'Japon');
      expect(img.getAttribute('src')).toContain('/annual-goals/g1/image');
      expect(within(item).queryByText('✈️')).toBeNull();
    });

    it(`CA2 : retirer l’image rend l’emoji en vue ${view}`, async () => {
      const user = userEvent.setup();
      const { server } = open([goal('g1', 'Japon', { imageUrl: '/annual-goals/g1/image?v=1' })]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      await user.click(screen.getByRole('button', { name: /Retirer l.image de Japon/i }));
      await waitFor(() => expect(server.mutations[0]).toMatchObject({ method: 'DELETE' }));
      await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
      expect(within(itemOf('Japon')).getByText('✈️')).toBeInTheDocument();
      expect(listEl() !== null).toBe(view === 'list');
    });

    it(`CA2 : image qui ne charge pas : retour à l’emoji en vue ${view}`, async () => {
      const user = userEvent.setup();
      open([goal('g1', 'Japon', { imageUrl: '/annual-goals/g1/image?v=1' })]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      const img = within(itemOf('Japon')).getByRole('img', { name: 'Japon' });
      fireEvent.error(img);
      await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
      expect(within(itemOf('Japon')).getByText('✈️')).toBeInTheDocument();
    });
  }

  it('CA2 : domaine sans emoji : emoji de repli 🎯', async () => {
    open([goal('g1', 'Peindre', { domainId: 'd3' })]);
    await screen.findByText('Peindre');
    expect(within(itemOf('Peindre')).getByText('🎯')).toBeInTheDocument();
  });
});

describe('CA3 · regroupement par domaine', () => {
  it('CA3 : groupes nommés, dans l’ordre des domaines (pas celui de l’API), sans groupe vide', async () => {
    // Domaines renvoyés dans le désordre : l’ordre vient de `position`.
    const domains = [...DOMAINS()].reverse();
    open(
      [
        goal('g1', 'Japon', { domainId: 'd2' }),
        goal('g2', 'Marathon', { domainId: 'd1' }),
        goal('g3', 'Italie', { domainId: 'd2' }),
      ],
      domains,
    );
    await screen.findByText('Japon');
    expect(domainRegions()).toHaveLength(2);
    const sante = screen.getByRole('region', { name: 'Santé' });
    const voyages = screen.getByRole('region', { name: 'Voyages' });
    expect(screen.queryByRole('region', { name: 'Maison' })).toBeNull();
    expect(sante.compareDocumentPosition(voyages) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(sante).getAllByRole('listitem')).toHaveLength(1);
    expect(within(voyages).getAllByRole('listitem')).toHaveLength(2);
  });

  it('CA3 : dans un groupe, ordre de création (plus ancien d’abord)', async () => {
    open([
      goal('g1', 'Récent', { domainId: 'd2', createdAt: at(500) }),
      goal('g2', 'Ancien', { domainId: 'd2', createdAt: at(100) }),
      goal('g3', 'Milieu', { domainId: 'd2', createdAt: at(300) }),
    ]);
    await screen.findByText('Récent');
    const titles = within(screen.getByRole('region', { name: 'Voyages' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    const order = ['Ancien', 'Milieu', 'Récent'].map((t) =>
      titles.findIndex((text) => text.includes(t)),
    );
    expect(order).toEqual([0, 1, 2]);
  });

  it('CA3 : objectif au domaine inconnu : jamais perdu', async () => {
    open([goal('g1', 'Orphelin', { domainId: 'inconnu' }), goal('g2', 'Japon')]);
    await screen.findByText('Japon');
    expect(screen.getByText('Orphelin')).toBeVisible();
  });

  it('CA3 : en liste, même ordre (domaine puis création), sans régions', async () => {
    const user = userEvent.setup();
    open([
      goal('g1', 'Japon', { domainId: 'd2', createdAt: at(10) }),
      goal('g2', 'Marathon', { domainId: 'd1', createdAt: at(20) }),
      goal('g3', 'Italie', { domainId: 'd2', createdAt: at(30) }),
    ]);
    await screen.findByText('Japon');
    await toList(user);
    const texts = within(listEl()!)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    const idx = ['Marathon', 'Japon', 'Italie'].map((t) => texts.findIndex((x) => x.includes(t)));
    expect(idx).toEqual([0, 1, 2]);
    expect(domainRegions()).toHaveLength(0);
  });
});

describe('CA4 · toggle vision board / liste', () => {
  it('CA4 : bascule en liste (emoji, titre, domaine, barre) puis retour aux tuiles', async () => {
    const user = userEvent.setup();
    open(SAMPLE());
    await screen.findByText('Japon');
    await toList(user);
    expect(listBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'false');
    expect(domainRegions()).toHaveLength(0);
    const row = itemOf('Marathon');
    expect(within(row).getByText('🌿')).toBeInTheDocument();
    expect(within(row).getByText(/Santé/)).toBeInTheDocument();
    expect(within(row).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(within(row).getByText(/50\s?%/)).toBeInTheDocument();
    expect(within(listEl()!).getAllByRole('listitem')).toHaveLength(3);

    await user.click(boardBtn());
    await waitFor(() => expect(listEl()).toBeNull());
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Santé' })).toBeInTheDocument();
  });

  it('CA4 : le choix « Liste » est conservé après rechargement (remontage)', async () => {
    const user = userEvent.setup();
    const first = open(SAMPLE());
    await screen.findByText('Japon');
    await toList(user);
    first.unmount();
    cleanup();
    open(SAMPLE());
    await screen.findByText('Japon');
    expect(listEl()).not.toBeNull();
    expect(listBtn()).toHaveAttribute('aria-pressed', 'true');
  });

  it('CA4 : le retour au vision board est aussi conservé', async () => {
    const user = userEvent.setup();
    const first = open(SAMPLE());
    await screen.findByText('Japon');
    await toList(user);
    await user.click(boardBtn());
    first.unmount();
    cleanup();
    open(SAMPLE());
    await screen.findByText('Japon');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(listEl()).toBeNull();
  });

  it('CA4 : valeur stockée invalide : vision board', async () => {
    const user = userEvent.setup();
    const first = open(SAMPLE());
    await screen.findByText('Japon');
    await toList(user);
    first.unmount();
    cleanup();
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, '???');
    open(SAMPLE());
    await screen.findByText('Japon');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
  });

  it('CA4 : stockage indisponible : vision board par défaut et bascule toujours possible', async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    open(SAMPLE());
    await screen.findByText('Japon');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    await toList(user);
    expect(listBtn()).toHaveAttribute('aria-pressed', 'true');
  });

  it('CA4 · CA7 : le choix est propre à chaque utilisatrice', async () => {
    const user = userEvent.setup();
    const userB: SessionUserOutput = { ...TEST_USER, id: 'user-b', email: 'b@example.com' };
    const a = open(SAMPLE());
    await screen.findByText('Japon');
    await toList(user);
    a.unmount();
    cleanup();
    const b = open(SAMPLE(), DOMAINS(), userB);
    await screen.findByText('Japon');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    b.unmount();
    cleanup();
    open(SAMPLE());
    await screen.findByText('Japon');
    expect(listBtn()).toHaveAttribute('aria-pressed', 'true');
  });

  it('CA4 : le toggle reste visible dans l’état vide, avec le même message dans les deux vues', async () => {
    const user = userEvent.setup();
    open([]);
    expect(await screen.findByText('Aucun objectif pour cette année')).toBeVisible();
    await toggleGroup();
    expect(screen.getByRole('button', { name: /Nouvel objectif/i })).toBeEnabled();
    await user.click(listBtn());
    expect(screen.getByText('Aucun objectif pour cette année')).toBeVisible();
    expect(screen.getByRole('button', { name: /Nouvel objectif/i })).toBeEnabled();
  });

  it('CA4 : sans domaine, message et lien vers les domaines dans les deux vues', async () => {
    const user = userEvent.setup();
    open([], []);
    expect(await screen.findByText(/Créez d.abord un domaine de vie\./)).toBeVisible();
    await user.click(listBtn());
    expect(screen.getByText(/Créez d.abord un domaine de vie\./)).toBeVisible();
    expect(screen.getByRole('button', { name: /Nouvel objectif/i })).toBeDisabled();
  });
});

describe('CA5 · actions conservées dans les deux vues', () => {
  for (const view of ['board', 'list'] as const) {
    const prepare = async (goals: Goal[]) => {
      const user = userEvent.setup();
      const ctx = open(goals);
      await screen.findByText(goals[0]!.title);
      if (view === 'list') await toList(user);
      return { user, ...ctx };
    };
    const stillInView = () => {
      expect(listEl() !== null).toBe(view === 'list');
      expect(boardBtn()).toHaveAttribute('aria-pressed', String(view === 'board'));
    };

    it(`CA5 : Nouvel objectif (${view}) : créé, vue inchangée`, async () => {
      const { user, server } = await prepare([goal('g1', 'Japon')]);
      await user.click(screen.getByRole('button', { name: /Nouvel objectif/i }));
      await user.type(screen.getByLabelText(/^titre/i), 'Courir un semi');
      await user.selectOptions(screen.getByLabelText(/^domaine/i), 'd1');
      await user.click(screen.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }));
      expect(await screen.findByText('Courir un semi')).toBeVisible();
      expect(server.mutations[0]).toMatchObject({ method: 'POST' });
      stillInView();
      expect(within(itemOf('Courir un semi')).getByText('🌿')).toBeInTheDocument();
    });

    it(`CA5 : Modifier (${view}) : formulaire à la place de la tuile, mise à jour, vue inchangée`, async () => {
      const { user, server } = await prepare([goal('g1', 'Japon', { progress: 10 })]);
      await user.click(screen.getByRole('button', { name: /Modifier Japon/i }));
      const title = screen.getByLabelText(/^titre/i);
      await user.clear(title);
      await user.type(title, 'Japon 2027');
      const [num] = screen.getAllByLabelText(/^progression/i);
      await user.clear(num!);
      await user.type(num!, '70');
      await user.click(screen.getByRole('button', { name: /^enregistrer/i }));
      await waitFor(() => expect(server.mutations[0]).toMatchObject({ method: 'PATCH' }));
      expect(await screen.findByText('Japon 2027')).toBeVisible();
      expect(within(itemOf('Japon 2027')).getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '70',
      );
      stillInView();
    });

    it(`CA5 : choisir puis retirer une image (${view}) : vue inchangée`, async () => {
      const { user, server } = await prepare([goal('g1', 'Japon')]);
      await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, png());
      await waitFor(() => expect(server.mutations[0]).toMatchObject({ method: 'PUT' }));
      expect(await within(itemOf('Japon')).findByRole('img', { name: 'Japon' })).toBeVisible();
      stillInView();
      await user.click(screen.getByRole('button', { name: /Retirer l.image de Japon/i }));
      await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
      expect(within(itemOf('Japon')).getByText('✈️')).toBeInTheDocument();
      stillInView();
    });

    it(`CA5 : dépôt d’une image sur la zone (${view})`, async () => {
      const { server } = await prepare([goal('g1', 'Japon')]);
      const zone = screen.getByTestId('goal-dropzone');
      fireEvent.drop(zone, { dataTransfer: { files: [png()], types: ['Files'] } });
      await waitFor(() => expect(server.mutations[0]).toMatchObject({ method: 'PUT' }));
      stillInView();
    });

    it(`CA5 : Archiver (${view}) : annulation puis confirmation, focus, vue inchangée`, async () => {
      const { user, server } = await prepare([goal('g1', 'Japon'), goal('g2', 'Italie')]);
      await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
      let dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: /annuler/i }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /Archiver Japon/i })).toHaveFocus(),
      );
      expect(server.mutations).toHaveLength(0);

      await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
      dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: /^archiver/i }));
      await waitFor(() => expect(server.mutations[0]?.url).toContain('/g1/archive'));
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: /Modifier Japon/i })).toBeNull(),
      );
      expect(screen.getByRole('button', { name: /Modifier Italie/i })).toBeVisible();
      await waitFor(() => expect(document.activeElement?.tagName).toBe('H2'));
      stillInView();
    });

    it(`CA5 : archives (${view}) : voir et désarchiver, retour dans la vue courante`, async () => {
      const { user } = await prepare([
        goal('g1', 'Actif'),
        goal('g2', 'Japon', { status: 'archived' }),
      ]);
      const toggle = screen.getByRole('button', { name: /Archivés/i });
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(await screen.findByText('Japon')).toBeVisible();
      await user.click(screen.getByRole('button', { name: /Désarchiver Japon/i }));
      expect(await screen.findByRole('button', { name: /Modifier Japon/i })).toBeVisible();
      stillInView();
    });
  }
});

describe('CA6 · barre de progression vert sauge', () => {
  for (const value of [0, 50, 100]) {
    for (const view of ['board', 'list'] as const) {
      it(`CA6 : ${value} % (${view}) : largeur, valeur lisible, accent seul`, async () => {
        const user = userEvent.setup();
        open([goal('g1', 'Cible', { progress: value })]);
        await screen.findByText('Cible');
        if (view === 'list') await toList(user);
        const item = itemOf('Cible');
        const bar = within(item).getByRole('progressbar');
        expect(bar).toHaveAttribute('aria-valuenow', String(value));
        expect(bar).toHaveAttribute('aria-valuemin', '0');
        expect(bar).toHaveAttribute('aria-valuemax', '100');
        expect(bar.getAttribute('aria-label') ?? bar.getAttribute('aria-labelledby')).toBeTruthy();
        const fill = bar.querySelector<HTMLElement>('[style*="width"]')!;
        expect(fill.style.width).toBe(`${value}%`);
        expect(fill.className).toContain('bg-accent');
        expect(within(item).getByText(new RegExp(`${value}\\s?%`))).toBeInTheDocument();
        const classes = bar.outerHTML.match(/class="[^"]*"/g)?.join(' ') ?? '';
        expect(classes).not.toMatch(/load-|fridge-|red|amber|green|emerald|rose|orange/);
      });
    }
  }
});

describe('CA7 · isolation de l’affichage', () => {
  it('CA7 : l’écran n’affiche que les objectifs renvoyés pour la session', async () => {
    const userB: SessionUserOutput = { ...TEST_USER, id: 'user-b', email: 'b@example.com' };
    open([goal('g1', 'Objectif de B')], DOMAINS(), userB);
    await screen.findByText('Objectif de B');
    expect(screen.queryByText('Objectif de A')).toBeNull();
  });
});

describe('CA8 · clavier et accessibilité', () => {
  it('CA8 : le toggle est un groupe nommé de boutons natifs aria-pressed', async () => {
    open(SAMPLE());
    const group = await toggleGroup();
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Vision board', 'Liste']);
    for (const b of buttons) expect(b).toHaveAttribute('aria-pressed');
  });

  it('CA8 : toggle atteignable à Tab, activé à Entrée puis Espace, focus conservé', async () => {
    const user = userEvent.setup();
    open(SAMPLE());
    await screen.findByText('Japon');
    for (let i = 0; i < 80 && document.activeElement !== listBtn(); i += 1) await user.tab();
    expect(listBtn()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(listBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(listBtn()).toHaveFocus();
    boardBtn().focus();
    await user.keyboard(' ');
    expect(boardBtn()).toHaveAttribute('aria-pressed', 'true');
    expect(boardBtn()).toHaveFocus();
  });

  for (const view of ['board', 'list'] as const) {
    it(`CA8 : chaque ${view === 'board' ? 'tuile' : 'ligne'} est atteignable au clavier et ouvre la modification`, async () => {
      const user = userEvent.setup();
      open([goal('g1', 'Japon', { progress: 30 })]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      const edit = screen.getByRole('button', { name: /Modifier Japon/i });
      for (let i = 0; i < 80 && document.activeElement !== edit; i += 1) await user.tab();
      expect(edit).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(screen.getByLabelText(/^titre/i)).toBeVisible();
    });

    it(`CA8 : ${view} : titre, domaine et progression numérique annoncés`, async () => {
      const user = userEvent.setup();
      open([goal('g1', 'Japon', { progress: 30 })]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      const item = itemOf('Japon');
      expect(item.textContent).toContain('Japon');
      expect(item.textContent).toContain('Voyages');
      expect(within(item).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
    });

    it(`CA8 : ${view} : titre très long tronqué visuellement, complet en info-bulle`, async () => {
      const user = userEvent.setup();
      const long = 'Un objectif au titre extrêmement long '.repeat(6).trim();
      open([goal('g1', long)]);
      await screen.findByText(long);
      if (view === 'list') await toList(user);
      const el = screen.getByText(long);
      const holder = el.closest('[title]');
      expect(holder).not.toBeNull();
      expect(holder).toHaveAttribute('title', long);
      expect(
        screen.getByRole('button', { name: new RegExp('Modifier Un objectif') }),
      ).toBeVisible();
    });

    it(`CA8 : axe sans violation en ${view} (liste, image, formulaire, dialogue, vide)`, async () => {
      const user = userEvent.setup();
      const { container } = open([
        goal('g1', 'Japon', { progress: 40, imageUrl: '/annual-goals/g1/image?v=1' }),
        goal('g2', 'Marathon', { domainId: 'd1', progress: 100 }),
        goal('g3', 'Ancien', { status: 'archived' }),
      ]);
      await screen.findByText('Japon');
      if (view === 'list') await toList(user);
      expect(formatViolations(await auditA11y(container))).toBe('');

      await user.click(screen.getByRole('button', { name: /Modifier Marathon/i }));
      expect(formatViolations(await auditA11y(container))).toBe('');
      await user.click(screen.getByRole('button', { name: /annuler/i }));

      await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
      await screen.findByRole('alertdialog');
      expect(formatViolations(await auditA11y(container))).toBe('');
    });

    it(`CA8 : axe sans violation en ${view}, état vide`, async () => {
      const user = userEvent.setup();
      const { container } = open([]);
      await screen.findByText('Aucun objectif pour cette année');
      if (view === 'list') await user.click(listBtn());
      expect(formatViolations(await auditA11y(container))).toBe('');
    });
  }
});

describe('Chargement des domaines', () => {
  function stubDomains(domainsResponse: () => Promise<Response>) {
    const json = (body: unknown) =>
      Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const path = url.split('?')[0] ?? url;
        if (path === '/api/auth/get-session') return json({ user: TEST_USER });
        if (path === '/api/life-domains') return domainsResponse();
        if (path.startsWith('/api/annual-goals')) return json([goal('g1', 'Japon')]);
        return Promise.resolve(new Response('{}', { status: 404 }));
      }),
    );
    renderApp('/annee', { installFetch: false, session: TEST_USER });
  }

  it('retient le board tant que les domaines sont en attente (pas de « Autres objectifs »)', async () => {
    stubDomains(() => new Promise<Response>(() => {}));
    await screen.findByText('Chargement des domaines…');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Japon')).toBeNull();
    expect(screen.queryByText('Autres objectifs')).toBeNull();
  });

  it('affiche une erreur avec Réessayer si les domaines échouent, puis le board au succès', async () => {
    const user = userEvent.setup();
    let failing = true;
    stubDomains(() => {
      return failing
        ? Promise.resolve(new Response(JSON.stringify({ error: 'boom' }), { status: 500 }))
        : Promise.resolve(
            new Response(JSON.stringify(DOMAINS()), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          );
    });
    await screen.findByText(
      'Impossible de charger les domaines pour regrouper les objectifs.',
      {},
      { timeout: 5000 },
    );
    expect(screen.queryByText('Japon')).toBeNull();
    failing = false;
    const retry = screen.getAllByRole('button', { name: 'Réessayer' })[0] as HTMLElement;
    await user.click(retry);
    await screen.findByText('Japon', {}, { timeout: 5000 });
    expect(
      screen.queryByText('Impossible de charger les domaines pour regrouper les objectifs.'),
    ).toBeNull();
  });
});
