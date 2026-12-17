/** Année civile d'un instant dans un fuseau IANA (affichage ; `Intl` est interdit dans le domaine pur). */
export function yearOf(date: Date, timeZone: string): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' })
    .formatToParts(date)
    .find((p) => p.type === 'year');
  return Number(part?.value);
}

/** Année courante dans le fuseau du navigateur. */
export function currentYear(now = new Date()): number {
  return yearOf(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
}
