import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditA11y, formatViolations } from '../../test/axe';
import { TEST_USER, renderApp } from '../../test/render';

/*
 * Libellés ARIA supposés (spec xt2.3 + plan §3.8) :
 *  - bouton « Nouvel objectif » ; champs « Titre », « Domaine » (select, option vide « Choisir un domaine »),
 *    « Description », « Progression » (champ numérique ET curseur portent ce libellé) ;
 *  - soumission : « Créer l'objectif » (création) / « Enregistrer » (modification) ;
 *  - tuile : « Modifier {titre} », « Archiver {titre} », « Désarchiver {titre} »,
 *    « Choisir une image » / « Remplacer l'image de {titre} », « Retirer l'image de {titre} » ;
 *  - barre de progression : role="progressbar" avec aria-valuenow ;
 *  - bloc « Archivés » : bouton aria-expanded ; année : « Année précédente » / « Année suivante » ;
 *  - zone de dépôt : data-testid="goal-dropzone" dans la tuile.
 */

const YEAR = new Date().getFullYear();
const NOW = '2026-01-01T00:00:00.000Z';
const MSG_TITLE = "Le titre de l'objectif est obligatoire.";
const MSG_DOMAIN = 'Choisissez un domaine pour cet objectif.';
const MSG_PROGRESS = 'La progression doit être un entier entre 0 et 100.';
const MSG_IMAGE = 'Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum.';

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
interface Call {
  method: string;
  url: string;
  body: unknown;
  contentType?: string | null;
}

const domain = (id: string, name: string, emoji: string | null, position: number): Domain => ({
  id,
  name,
  emoji,
  position,
  createdAt: NOW,
  updatedAt: NOW,
});
const DOMAINS = (): Domain[] => [domain('d1', 'Santé', '🌿', 0), domain('d2', 'Voyages', '✈️', 1)];
const goal = (id: string, title: string, extra: Partial<Goal> = {}): Goal => ({
  id,
  year: YEAR,
  domainId: 'd2',
  title,
  description: null,
  progress: 0,
  imageUrl: null,
  status: 'active',
  createdAt: NOW,
  updatedAt: NOW,
  ...extra,
});

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const png = (name = 'photo.png') => new File([PNG_BYTES], name, { type: 'image/png' });

function fakeServer(
  domains: Domain[],
  initialGoals: Goal[],
  opts: { putStatus?: number; putBody?: unknown } = {},
) {
  let goals = [...initialGoals];
  const calls: Call[] = [];
  let seq = 0;
  const json = (status: number, body: unknown) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  const fn = vi.fn<typeof fetch>((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.split('?')[0] ?? url;
    if (path === '/api/auth/get-session') return json(200, { user: TEST_USER });
    if (path === '/api/life-domains') return json(200, domains);
    if (!path.startsWith('/api/annual-goals'))
      return json(404, { error: 'not_found', message: 'x' });
    const headers = new Headers(init?.headers);
    const raw = init?.body;
    calls.push({
      method,
      url,
      body: typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw,
      contentType: headers.get('content-type'),
    });
    const parts = path.split('/').filter(Boolean); // api, annual-goals, id?, action?
    const id = parts[2];
    const action = parts[3];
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
      const created = goal(`n${(seq += 1)}`, b.title ?? '', {
        year: b.year ?? YEAR,
        domainId: b.domainId ?? 'd1',
        description: b.description ?? null,
        progress: b.progress ?? 0,
      });
      goals.push(created);
      return json(201, created);
    }
    if (method === 'PATCH') return patch(JSON.parse(raw as string) as Partial<Goal>);
    if (method === 'POST' && action === 'archive') return patch({ status: 'archived' });
    if (method === 'POST' && action === 'unarchive') return patch({ status: 'active' });
    if (method === 'PUT' && action === 'image') {
      if (opts.putStatus && opts.putStatus !== 200)
        return json(
          opts.putStatus,
          opts.putBody ?? { error: 'image_rejected', message: MSG_IMAGE },
        );
      return patch({ imageUrl: `/annual-goals/${id}/image?v=${(seq += 1)}` });
    }
    if (method === 'DELETE' && action === 'image') return patch({ imageUrl: null });
    return json(405, {});
  });
  vi.stubGlobal('fetch', fn);
  return {
    calls,
    mutations: () => calls.filter((c) => c.method !== 'GET'),
    goals: () => goals,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(
  goals: Goal[],
  domains: Domain[] = DOMAINS(),
  opts?: Parameters<typeof fakeServer>[2],
) {
  const server = fakeServer(domains, goals, opts);
  const utils = renderApp('/annee', { installFetch: false, session: TEST_USER });
  return { server, ...utils };
}

const fileInput = (root: ParentNode = document) =>
  root.querySelector<HTMLInputElement>('input[type="file"]')!;

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Nouvel objectif/i }));
}
const submitCreate = /^(créer l'objectif|enregistrer)/i;

describe('CA1 · création', () => {
  it('crée un objectif (titre + domaine) : POST puis apparition dans la liste de l’année', async () => {
    const user = userEvent.setup();
    const { server } = open([]);
    await openForm(user);
    await user.type(screen.getByLabelText(/^titre/i), 'Courir un semi');
    await user.selectOptions(screen.getByLabelText(/^domaine/i), 'd1');
    await user.click(screen.getByRole('button', { name: submitCreate }));
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({
      method: 'POST',
      body: { year: YEAR, domainId: 'd1', title: 'Courir un semi' },
    });
    expect(await screen.findByText('Courir un semi')).toBeVisible();
  });

  it('état vide : « Aucun objectif pour cette année » et action « Nouvel objectif »', async () => {
    open([]);
    expect(await screen.findByText('Aucun objectif pour cette année')).toBeVisible();
    expect(screen.getByRole('button', { name: /Nouvel objectif/i })).toBeEnabled();
  });

  it('sans aucun domaine : action désactivée et « Créez d’abord un domaine de vie. »', async () => {
    open([], []);
    expect(await screen.findByText(/Créez d.abord un domaine de vie\./)).toBeVisible();
    expect(screen.getByRole('button', { name: /Nouvel objectif/i })).toBeDisabled();
  });

  it('un objectif d’une autre année n’apparaît pas ; changer d’année recharge', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Cette année')]);
    expect(await screen.findByText('Cette année')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Année suivante/i }));
    await waitFor(() => expect(screen.queryByText('Cette année')).toBeNull());
    const gets = server.calls.filter((c) => c.method === 'GET' && c.url.includes('annual-goals'));
    expect(gets.some((c) => c.url.includes(`year=${YEAR + 1}`))).toBe(true);
  });

  it('création avec image : POST puis PUT de l’image', async () => {
    const user = userEvent.setup();
    const { server } = open([]);
    await openForm(user);
    await user.type(screen.getByLabelText(/^titre/i), 'Avec photo');
    await user.selectOptions(screen.getByLabelText(/^domaine/i), 'd2');
    await user.upload(fileInput(), png());
    await user.click(screen.getByRole('button', { name: submitCreate }));
    await waitFor(() => expect(server.mutations()).toHaveLength(2));
    expect(server.mutations()[0]?.method).toBe('POST');
    expect(server.mutations()[1]).toMatchObject({ method: 'PUT', contentType: 'image/png' });
    expect(server.mutations()[1]?.url).toContain('/image');
  });
});

describe('CA2 · validation côté client', () => {
  it('titre d’espaces : message, focus sur le champ, aucun appel', async () => {
    const user = userEvent.setup();
    const { server } = open([]);
    await openForm(user);
    await user.type(screen.getByLabelText(/^titre/i), '   ');
    await user.selectOptions(screen.getByLabelText(/^domaine/i), 'd1');
    await user.click(screen.getByRole('button', { name: submitCreate }));
    expect(await screen.findByText(MSG_TITLE)).toBeVisible();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText(/^titre/i)).toHaveFocus();
    expect(server.mutations()).toHaveLength(0);
  });

  it('aucun domaine choisi : message exact, aucun appel', async () => {
    const user = userEvent.setup();
    const { server } = open([]);
    await openForm(user);
    await user.type(screen.getByLabelText(/^titre/i), 'Sans domaine');
    await user.click(screen.getByRole('button', { name: submitCreate }));
    expect(await screen.findByText(MSG_DOMAIN)).toBeVisible();
    expect(server.mutations()).toHaveLength(0);
  });
});

describe('CA3 · modification et progression', () => {
  it('modifie titre, description et progression ; PATCH envoyé, valeurs affichées', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon', { progress: 10 })]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Modifier Japon/i }));
    const title = screen.getByLabelText(/^titre/i);
    await user.clear(title);
    await user.type(title, 'Japon 2027');
    await user.type(screen.getByLabelText(/^description/i), 'Deux semaines');
    const [num] = screen.getAllByLabelText(/^progression/i);
    await user.clear(num!);
    await user.type(num!, '55');
    await user.click(screen.getByRole('button', { name: /^enregistrer/i }));
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({
      method: 'PATCH',
      body: { title: 'Japon 2027', description: 'Deux semaines', progress: 55 },
    });
    expect(await screen.findByText('Japon 2027')).toBeVisible();
  });

  it('progression 101 ou décimale : message exact, aucun appel, valeur non corrigée', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Modifier Japon/i }));
    const [num] = screen.getAllByLabelText(/^progression/i);
    for (const bad of ['101', '1.5']) {
      await user.clear(num!);
      await user.type(num!, bad);
      await user.click(screen.getByRole('button', { name: /^enregistrer/i }));
      expect(await screen.findByText(MSG_PROGRESS)).toBeVisible();
      expect((num as HTMLInputElement).value).toBe(bad);
    }
    expect(server.mutations()).toHaveLength(0);
  });

  it('champ numérique et curseur sont synchronisés', async () => {
    const user = userEvent.setup();
    open([goal('g1', 'Japon', { progress: 20 })]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Modifier Japon/i }));
    const num = screen.getByRole('spinbutton', { name: /^progression/i });
    const slider = screen.getByRole('slider', { name: /^progression/i });
    expect((slider as HTMLInputElement).value).toBe('20');
    fireEvent.change(slider, { target: { value: '70' } });
    expect((num as HTMLInputElement).value).toBe('70');
    await user.clear(num);
    await user.type(num, '35');
    expect((slider as HTMLInputElement).value).toBe('35');
  });
});

describe('CA4 · image', () => {
  it('« Choisir une image » envoie les octets (PUT, type issu de la signature)', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    expect(screen.getByRole('button', { name: /Choisir une image/i })).toBeVisible();
    await user.upload(fileInput(), png());
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({ method: 'PUT', contentType: 'image/png' });
    expect(server.mutations()[0]?.url).toContain('/api/annual-goals/g1/image');
    expect(await screen.findByRole('img')).toBeInTheDocument();
    expect(await screen.findByText(/Image enregistrée/)).toBeInTheDocument();
  });

  it('le type envoyé vient de la signature, pas du type déclaré du fichier', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    const liar = new File([PNG_BYTES], 'photo.jpg', { type: 'image/jpeg' });
    await user.upload(fileInput(), liar);
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]?.contentType).toBe('image/png');
  });

  it('dépôt sur la zone : même effet (événement drop simulé)', async () => {
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    const zone = screen.getByTestId('goal-dropzone');
    fireEvent.dragOver(zone, { dataTransfer: { files: [png()], types: ['Files'] } });
    fireEvent.drop(zone, { dataTransfer: { files: [png()], types: ['Files'] } });
    await waitFor(() => expect(server.mutations()).toHaveLength(1));
    expect(server.mutations()[0]).toMatchObject({ method: 'PUT' });
  });

  it('image affichée à la place de l’emoji ; retirer rend l’emoji du domaine', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon', { imageUrl: '/annual-goals/g1/image?v=1' })]);
    await screen.findByText('Japon');
    expect(screen.getByRole('img', { hidden: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retirer l.image de Japon/i }));
    await waitFor(() => expect(server.mutations()[0]).toMatchObject({ method: 'DELETE' }));
    await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
    const tile = screen.getByText('Japon').closest('li, article') as HTMLElement;
    expect(within(tile).getByText('✈️')).toBeInTheDocument();
    expect(await screen.findByText(/Image retirée/)).toBeInTheDocument();
  });

  it('remplacer : nouvelle image envoyée', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon', { imageUrl: '/annual-goals/g1/image?v=1' })]);
    await screen.findByText('Japon');
    expect(screen.getByRole('button', { name: /Remplacer l.image de Japon/i })).toBeVisible();
    await user.upload(fileInput(), png('nouvelle.png'));
    await waitFor(() => expect(server.mutations()[0]).toMatchObject({ method: 'PUT' }));
  });
});

describe('CA5 · refus d’image', () => {
  it('fichier non image (signature) : message exact, role=alert, aucun appel', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    const html = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'a.png', {
      type: 'image/png',
    });
    await user.upload(fileInput(), html);
    const alert = await screen.findByText(MSG_IMAGE);
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    expect(server.mutations()).toHaveLength(0);
  });

  it('fichier de plus de 5 Mio : refusé localement, aucun appel', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG_BYTES);
    await user.upload(fileInput(), new File([big], 'gros.png', { type: 'image/png' }));
    expect(await screen.findByText(MSG_IMAGE)).toBeVisible();
    expect(server.mutations()).toHaveLength(0);
  });

  it('413 de nginx sans corps JSON : même message', async () => {
    const user = userEvent.setup();
    const server = fakeServer(DOMAINS(), [goal('g1', 'Japon')]);
    const original = globalThis.fetch.bind(globalThis);
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input, init) =>
        (init?.method ?? 'GET').toUpperCase() === 'PUT'
          ? Promise.resolve(
              new Response('<html>413 Request Entity Too Large</html>', {
                status: 413,
                headers: { 'content-type': 'text/html' },
              }),
            )
          : original(input, init),
      ),
    );
    void server;
    renderApp('/annee', { installFetch: false, session: TEST_USER });
    await screen.findByText('Japon');
    await user.upload(fileInput(), png());
    expect(await screen.findByText(MSG_IMAGE)).toBeVisible();
  });

  it('refus serveur (415) : message affiché, objectif inchangé', async () => {
    const user = userEvent.setup();
    open([goal('g1', 'Japon')], DOMAINS(), { putStatus: 415 });
    await screen.findByText('Japon');
    await user.upload(fileInput(), png());
    expect(await screen.findByText(MSG_IMAGE)).toBeVisible();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('CA6 · archivage', () => {
  it('confirmation avec le texte exact ; annulation sans appel', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText(
        'Archiver l’objectif « Japon » ? Vous pourrez le retrouver dans les archives.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: /annuler/i }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(server.mutations()).toHaveLength(0);
  });

  it('archiver : disparaît des actifs, visible dans « Archivés » avec « Désarchiver », sans « Modifier »', async () => {
    const user = userEvent.setup();
    const { server } = open([goal('g1', 'Japon', { progress: 60 })]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^archiver/i }));
    await waitFor(() => expect(server.mutations()[0]?.url).toContain('/g1/archive'));
    expect(await screen.findByText('Aucun objectif pour cette année')).toBeVisible();
    const toggle = screen.getByRole('button', { name: /Archivés/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Japon')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Modifier Japon/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Désarchiver Japon/i }));
    await waitFor(() => expect(server.mutations().at(-1)?.url).toContain('/g1/unarchive'));
    expect(await screen.findByRole('button', { name: /Modifier Japon/i })).toBeVisible();
  });

  it('archives vides : « Aucun objectif archivé »', async () => {
    const user = userEvent.setup();
    open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Archivés/i }));
    expect(await screen.findByText('Aucun objectif archivé')).toBeVisible();
  });

  it('100 % : reste actif, aucun archivage automatique', async () => {
    const { server } = open([goal('g1', 'Fini', { progress: 100 })]);
    await screen.findByText('Fini');
    expect(screen.getByRole('button', { name: /Archiver Fini/i })).toBeVisible();
    expect(server.mutations()).toHaveLength(0);
  });
});

describe('CA8 · accessibilité', () => {
  it('barre de progression : role=progressbar avec valeur numérique', async () => {
    open([goal('g1', 'Japon', { progress: 40 })]);
    await screen.findByText('Japon');
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText(/40\s?%/)).toBeInTheDocument();
  });

  it('axe : liste, formulaire, dialogue, état vide et archives sans violation', async () => {
    const user = userEvent.setup();
    const { container } = open([
      goal('g1', 'Japon', { progress: 40, imageUrl: '/annual-goals/g1/image?v=1' }),
      goal('g2', 'Ancien', { status: 'archived' }),
    ]);
    await screen.findByText('Japon');
    expect(formatViolations(await auditA11y(container))).toBe('');

    await user.click(screen.getByRole('button', { name: /Archivés/i }));
    await screen.findByText('Ancien');
    expect(formatViolations(await auditA11y(container))).toBe('');

    await user.click(screen.getByRole('button', { name: /Nouvel objectif/i }));
    expect(formatViolations(await auditA11y(container))).toBe('');
    await user.click(screen.getByRole('button', { name: submitCreate }));
    await screen.findByText(MSG_TITLE);
    expect(formatViolations(await auditA11y(container))).toBe('');
  });

  it('axe : dialogue d’archivage et état vide', async () => {
    const user = userEvent.setup();
    const { container } = open([goal('g1', 'Japon')]);
    await screen.findByText('Japon');
    await user.click(screen.getByRole('button', { name: /Archiver Japon/i }));
    await screen.findByRole('alertdialog');
    expect(formatViolations(await auditA11y(container))).toBe('');
  });

  it('axe : état vide', async () => {
    const { container } = open([]);
    await screen.findByText('Aucun objectif pour cette année');
    expect(formatViolations(await auditA11y(container))).toBe('');
  });

  it('parcours au clavier : créer, puis ouvrir le sélecteur d’image, archiver', async () => {
    const user = userEvent.setup();
    const { server } = open([]);
    const add = await screen.findByRole('button', { name: /Nouvel objectif/i });
    add.focus();
    await user.keyboard('{Enter}');
    await user.type(screen.getByLabelText(/^titre/i), 'Clavier');
    await user.selectOptions(screen.getByLabelText(/^domaine/i), 'd1');
    screen.getByRole('button', { name: submitCreate }).focus();
    await user.keyboard('{Enter}');
    await screen.findByText('Clavier');
    expect(server.mutations()[0]?.method).toBe('POST');

    const choose = screen.getByRole('button', { name: /Choisir une image/i });
    choose.focus();
    expect(choose).toHaveFocus();

    screen.getByRole('button', { name: /Archiver Clavier/i }).focus();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('alertdialog');
    await user.keyboard('{Escape}');
    expect(dialog).not.toBeInTheDocument();
  });
});
