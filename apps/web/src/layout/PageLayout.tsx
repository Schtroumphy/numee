import type { ReactNode } from 'react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

interface PageLayoutProps {
  /** Titre déjà traduit : h1 de la page et titre du document. */
  readonly title: string;
  readonly mainColumnLabel: string;
  /** Contenu de la première colonne. */
  readonly children: ReactNode;
}

/** Zone principale à deux colonnes (PRD §4) : un seul h1 puis deux colonnes (la secondaire n'est nommée qu'une fois remplie). */
export function PageLayout({ title, mainColumnLabel, children }: PageLayoutProps) {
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
        {/* Colonne secondaire vide : pas de région nommée tant qu'elle n'a pas de contenu. */}
        <div className="rounded-card border border-border bg-surface p-6" />
      </div>
    </div>
  );
}
