import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fr } from '../i18n/fr';
import { renderApp, TEST_USER } from '../test/render';

const NAV = [
  { name: /^Aujourd.hui$/, path: '/aujourdhui', title: /Aujourd.hui/ },
  { name: /^Semaine$/, path: '/semaine', title: /Semaine/ },
  { name: /^Mois$/, path: '/mois', title: /Mois/ },
  { name: /^Année$/, path: '/annee', title: /Année/ },
  { name: /^Suivi$/, path: '/suivi', title: /Suivi/ },
] as const;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function navLinks() {
  const nav = screen.getByRole('navigation');
  return within(nav).getAllByRole('link');
}

describe('CA1 · racine', () => {
  it('affiche cinq entrées dans l’ordre et la page Aujourd’hui', async () => {
    const { router } = renderApp('/');
    const links = navLinks();
    expect(links).toHaveLength(5);
    NAV.forEach((n, i) => expect(links[i]).toHaveAccessibleName(n.name));
    expect(await screen.findByRole('heading', { level: 1, name: NAV[0].title })).toBeVisible();
    expect(router.state.location.pathname).toBe('/aujourdhui');
  });
});

describe('CA2 · navigation et page courante', () => {
  it.each(NAV)('clic sur $path : adresse, page, un seul aria-current', async (n) => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: n.name }));
    expect(router.state.location.pathname).toBe(n.path);
    expect(await screen.findByRole('heading', { level: 1, name: n.title })).toBeVisible();
    const current = navLinks().filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName(n.name);
  });

  it.each(NAV)('activation clavier (Entrée) de $path', async (n) => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    within(screen.getByRole('navigation')).getByRole('link', { name: n.name }).focus();
    await user.keyboard('{Enter}');
    expect(router.state.location.pathname).toBe(n.path);
    expect(await screen.findByRole('heading', { level: 1, name: n.title })).toBeVisible();
  });

  it('seule l’entrée active porte la classe sémantique bg-accent', async () => {
    renderApp('/mois');
    await screen.findByRole('heading', { level: 1 });
    for (const link of navLinks()) {
      const active = link.getAttribute('aria-current') === 'page';
      expect(link.className.split(/\s+/).includes('bg-accent'), link.textContent ?? '').toBe(
        active,
      );
    }
  });

  it('titre de document par page', async () => {
    renderApp('/mois');
    await screen.findByRole('heading', { level: 1 });
    expect(document.title).toBe('Mois · Numee');
  });
});

describe('CA3 · layout deux colonnes et panneau droit', () => {
  it.each([...NAV.map((n) => n.path), '/inconnue'])(
    '%s : nav, main à deux colonnes, aside',
    async (path) => {
      renderApp(path);
      await screen.findByRole('heading', { level: 1 });
      expect(screen.getByRole('navigation')).toBeInTheDocument();
      const main = screen.getByRole('main');
      // Deux colonnes dans la grille ; la secondaire, vide, n'est pas une région nommée.
      const regions = within(main).getAllByRole('region');
      expect(regions).toHaveLength(1);
      expect(regions[0]).toHaveAccessibleName();
      expect(regions[0]?.parentElement?.children).toHaveLength(2);
      expect(screen.getByRole('complementary')).toBeInTheDocument();
      expect(
        within(screen.getByRole('complementary')).getByText('Rien à afficher pour le moment.'),
      ).toBeInTheDocument();
    },
  );

  it('la zone principale est un seul landmark main avec un unique h1', async () => {
    renderApp('/semaine');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('CA4 · page introuvable', () => {
  it('affiche le message FR, le lien de retour et garde le layout', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/n-importe-quoi');
    expect(await screen.findByText(/^Cette page n.existe pas\.$/)).toBeVisible();
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    const back = within(screen.getByRole('main')).getByRole('link', {
      name: /^Retour à Aujourd.hui$/,
    });
    expect(back).toHaveAttribute('href', '/aujourdhui');
    await user.click(back);
    expect(router.state.location.pathname).toBe('/aujourdhui');
  });

  it('une adresse profonde inconnue est aussi introuvable', async () => {
    renderApp('/mois/2026/x');
    expect(await screen.findByText(/^Cette page n.existe pas\.$/)).toBeVisible();
  });
});

describe('pages à venir', () => {
  it.each(NAV.filter((n) => n.path !== '/annee'))(
    '$path : « Cette section arrive bientôt. »',
    async (n) => {
      renderApp(n.path);
      expect(await screen.findByText('Cette section arrive bientôt.')).toBeVisible();
    },
  );
});

describe('CA6 · tous les textes visibles et libellés viennent de fr.ts', () => {
  const allowed = new Set<string>();
  const collect = (o: unknown) => {
    if (typeof o === 'string') allowed.add(o.trim());
    else if (o && typeof o === 'object') Object.values(o).forEach(collect);
  };
  collect(fr);
  // Identité de la personne connectée (donnée de session, pas un texte de l'interface).
  allowed.add(TEST_USER.name ?? TEST_USER.email);
  // Année affichée par la section Objectifs (donnée de calendrier, pas un texte d'interface).
  allowed.add(String(new Date().getFullYear()));

  function visibleTexts(root: Element): string[] {
    const out: string[] = [];
    const hidden = (el: Element | null) => el?.closest('[aria-hidden="true"]') != null;
    for (const el of root.querySelectorAll('*')) {
      if (hidden(el)) continue;
      for (const attr of ['aria-label', 'title', 'alt']) {
        const v = el.getAttribute(attr);
        if (v) out.push(v.trim());
      }
      for (const child of el.childNodes) {
        if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim())
          out.push(child.textContent.trim());
      }
    }
    return out;
  }

  it.each([...NAV.map((n) => n.path), '/inconnue'])('%s', async (path) => {
    const { container } = renderApp(path);
    await screen.findByRole('heading', { level: 1 });
    // Le titre de document porte « · Numee » ; on contrôle les textes du DOM rendu.
    const texts = visibleTexts(container);
    expect(texts.length).toBeGreaterThan(5);
    for (const text of texts) {
      expect(allowed.has(text), `texte hors fr.ts : « ${text} »`).toBe(true);
    }
  });
});

describe('CA7 · clavier', () => {
  it('premier Tab = lien d’évitement, Entrée place le focus sur main', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    await user.tab();
    const skip = document.activeElement as HTMLElement;
    expect(skip).toHaveAccessibleName('Aller au contenu principal');
    expect(skip.tagName).toBe('A');
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('ordre de tabulation : évitement, sidebar, principal, panneau droit', async () => {
    const user = userEvent.setup();
    renderApp('/n-importe-quoi');
    await screen.findByText(/^Cette page n.existe pas\.$/);
    const seen: HTMLElement[] = [];
    const total = document.querySelectorAll('a[href], button, [tabindex="0"]').length;
    for (let i = 0; i < total; i++) {
      await user.tab();
      seen.push(document.activeElement as HTMLElement);
    }
    // Zone 1 = sidebar entière (navigation + menu utilisateur).
    const sidebar = screen.getByRole('navigation').parentElement as HTMLElement;
    const main = screen.getByRole('main');
    const aside = screen.getByRole('complementary');
    const zone = (el: HTMLElement) =>
      sidebar.contains(el) ? 1 : main.contains(el) ? 2 : aside.contains(el) ? 3 : 0;
    const zones = seen.map(zone);
    expect(zones[0]).toBe(0); // lien d'évitement hors des landmarks
    expect(seen[0]).toHaveAccessibleName('Aller au contenu principal');
    const rest = zones.slice(1);
    expect(rest).toEqual([...rest].sort((a, b) => a - b));
    expect(rest.filter((z) => z === 1)).toHaveLength(6); // 5 liens + « Se déconnecter »
    expect(rest).toContain(2); // lien « Retour à Aujourd'hui »
  });

  it('chaque lien de la sidebar est atteignable au clavier et visible', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    for (let i = 0; i < 6; i++) await user.tab();
    expect(navLinks().some((l) => l === document.activeElement)).toBe(true);
  });
});

describe('landmarks et langue', () => {
  it('nav a un nom accessible ; un seul nav, main, aside', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByRole('navigation')).toHaveAccessibleName();
    expect(screen.getAllByRole('complementary')).toHaveLength(1);
  });
});
