interface ProgressBarProps {
  /** Valeur 0..100 (bornée à l'affichage). */
  readonly value: number;
  /** Nom accessible de la barre. */
  readonly label: string;
  /** Texte de la valeur, ex. « 50 % ». */
  readonly valueText: string;
  readonly className?: string;
}

/** Barre de progression : accent unique, jamais de couleur de charge (PRD §7). */
export function ProgressBar({ value, label, valueText, className = '' }: ProgressBarProps) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className={`flex items-center gap-2 ${className}`.trim()}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={width}
        aria-valuetext={valueText}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 flex-1 overflow-hidden rounded-control border border-border bg-canvas"
      >
        <div className="h-full bg-accent" style={{ width: `${width}%` }} />
      </div>
      <span className="text-sm font-medium text-ink">{valueText}</span>
    </div>
  );
}
