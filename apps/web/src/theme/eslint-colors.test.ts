import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const target = fileURLToPath(new URL('../test/lint-target.tsx', import.meta.url));

async function lint(code: string, filePath = target) {
  const eslint = new ESLint({ cwd: repoRoot });
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages ?? [];
}

const ids = (messages: { ruleId: string | null }[]) => messages.map((m) => m.ruleId);

describe('règle ESLint apps/web : couleurs en dur (retour rapide, complète le scan)', () => {
  it.each([
    ['hex', "export const c = '#4A6B4E';"],
    ['rgb()', "export const c = 'rgb(1, 2, 3)';"],
    ['hsl() en gabarit', 'export const c = `hsl(120 40% 50%)`;'],
    ['oklch()', "export const c = 'oklch(0.7 0.1 140)';"],
    ['classe de palette', "export const c = 'bg-red-500';"],
    ['classe arbitraire', "export const c = 'bg-[#fff]';"],
    ['bg-white', "export const c = 'bg-white';"],
  ])('signale : %s', async (_label, code) => {
    const messages = await lint(code);
    expect(ids(messages)).toContain('no-restricted-syntax');
  });

  it('ne signale pas des classes sémantiques ni une ancre', async () => {
    const messages = await lint("export const c = 'bg-canvas text-ink'; export const h = '#main';");
    expect(ids(messages)).not.toContain('no-restricted-syntax');
  });
});

describe('règle ESLint apps/web : textes littéraux (CA6)', () => {
  it('react/jsx-no-literals interdit un texte littéral dans le JSX', async () => {
    const messages = await lint('export const A = () => <p>Bonjour</p>;');
    expect(ids(messages)).toContain('react/jsx-no-literals');
  });

  it.each(['aria-label', 'title', 'alt'])('interdit une chaîne littérale dans %s', async (attr) => {
    const messages = await lint(`export const A = () => <img ${attr}="Texte" />;`);
    expect(ids(messages)).toContain('no-restricted-syntax');
  });

  it('accepte un texte venant d’une expression (t(...))', async () => {
    const messages = await lint(
      "declare function t(k: string): string; export const A = () => <p aria-label={t('a')}>{t('b')}</p>;",
    );
    expect(ids(messages)).not.toContain('react/jsx-no-literals');
    expect(ids(messages)).not.toContain('no-restricted-syntax');
  });
});

describe('règle ESLint apps/web : accessibilité (jsx-a11y)', () => {
  it('signale une image sans alternative', async () => {
    const messages = await lint('export const A = () => <img src={x} />; declare const x: string;');
    expect(ids(messages).some((id) => id?.startsWith('jsx-a11y/'))).toBe(true);
  });
});

describe('ESLint ignore apps/web/dist', () => {
  it('ne lint pas les fichiers de dist', async () => {
    const eslint = new ESLint({ cwd: repoRoot });
    expect(await eslint.isPathIgnored(`${repoRoot}apps/web/dist/assets/index.js`)).toBe(true);
  });
});
