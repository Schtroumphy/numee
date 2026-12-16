import { readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../vite.config.ts';

const webRoot = resolve(import.meta.dirname, '../..');

interface Project {
  test: { include: string[]; exclude?: string[] };
}

/** Glob minimal (`**`, `*`, `{a,b}`) vers expression régulière : suffit aux motifs des projets. */
function globToRegExp(glob: string): RegExp {
  const source = glob
    .replace(/[.+^$()|[\]\\]/g, '\\$&')
    .replace(/\{([^}]+)\}/g, (_m, alts: string) => `(?:${alts.split(',').join('|')})`)
    .replace(/\*\*\//g, '<<GLOBSTAR_SLASH>>')
    .replace(/\*\*/g, '<<GLOBSTAR>>')
    .replace(/\*/g, '[^/]*')
    .replace(/<<GLOBSTAR_SLASH>>/g, '(?:.*/)?')
    .replace(/<<GLOBSTAR>>/g, '.*');
  return new RegExp(`^${source}$`);
}

const matches = (file: string, globs: string[]) => globs.some((g) => globToRegExp(g).test(file));

describe('projets Vitest', () => {
  it('chaque fichier de test de src/ est couvert par exactement un projet', () => {
    const resolved =
      typeof config === 'function' ? config({ mode: 'test', command: 'serve' }) : config;
    const projects = (resolved as unknown as { test: { projects: Project[] } }).test.projects;
    const files = readdirSync(resolve(webRoot, 'src'), { withFileTypes: true, recursive: true })
      .filter((e) => e.isFile() && /\.test\.tsx?$/.test(e.name))
      .map((e) => relative(webRoot, resolve(e.parentPath, e.name)));
    expect(files.length).toBeGreaterThan(0);
    const counts = files.map((f) => ({
      f,
      n: projects.filter((p) => matches(f, p.test.include) && !matches(f, p.test.exclude ?? []))
        .length,
    }));
    expect(counts.filter((c) => c.n !== 1)).toEqual([]);
  });
});
