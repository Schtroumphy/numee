/** Textes de l'interface en français : unique source des libellés (frontière de la future i18n). */
export const fr = {
  app: {
    name: 'Numee',
  },
  nav: {
    label: 'Navigation principale',
    today: "Aujourd'hui",
    week: 'Semaine',
    month: 'Mois',
    year: 'Année',
    tracking: 'Suivi',
  },
  a11y: {
    skipToContent: 'Aller au contenu principal',
  },
  layout: {
    mainColumn: 'Colonne principale',
    sideColumn: 'Colonne secondaire',
    rightPanel: 'Panneau contextuel',
  },
  rightPanel: {
    empty: 'Rien à afficher pour le moment.',
  },
  comingSoon: 'Cette section arrive bientôt.',
  notFound: {
    title: "Cette page n'existe pas.",
    back: "Retour à Aujourd'hui",
  },
  health: {
    label: 'État du serveur',
    loading: 'Vérification en cours…',
    up: 'Serveur disponible',
    down: 'Serveur indisponible',
  },
  errors: {
    network: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
    unavailable: 'Le service est momentanément indisponible. Réessayez dans quelques instants.',
    invalidResponse: 'Le serveur a renvoyé une réponse inattendue.',
    unknown: "Une erreur inattendue s'est produite.",
  },
} as const;

export type Messages = typeof fr;
