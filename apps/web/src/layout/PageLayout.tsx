import type { ReactNode } from 'react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

interface PageLayoutProps {
  /** Titre déjà traduit : h1 de la page et titre du document. */
  readonly title: string;
  readonly mainColumnLabel: string;
  readonly sideColumnLabel: string;
  /** Contenu de la première colonne. */
  readonly children: ReactNode;
}

/** Zone principale à deux colonnes (PRD §4) : un seul h1 puis deux régions nommées. */
export function PageLayout({ title, mainColumnLabel, sideColumnLabel, children }: PageLayoutProps) {
  useDocumentTitle(title);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      <div className="grid grid-cols-2 gap-6">
        <section
          aria-label={mainColumnLabel}
          className="rounded-card border border-border bg-surface p-6"
        >
          {children}
        </section>
        <section
          aria-label={sideColumnLabel}
          className="rounded-card border border-border bg-surface p-6"
        />
      </div>
    </div>
  );
}
