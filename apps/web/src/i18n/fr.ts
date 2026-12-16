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
    generic: 'Une erreur est survenue.',
  },
  auth: {
    loading: 'Chargement…',
    sessionError: 'Impossible de vérifier votre session.',
    retry: 'Réessayer',
    login: {
      title: 'Connexion',
      documentTitle: 'Connexion · Numee',
      submit: 'Se connecter',
      submitting: 'Connexion…',
      switchPrompt: 'Pas encore de compte ?',
      switchLink: "S'inscrire",
    },
    signUp: {
      title: 'Inscription',
      documentTitle: 'Inscription · Numee',
      submit: 'Créer mon compte',
      submitting: 'Création…',
      switchPrompt: 'Déjà un compte ?',
      switchLink: 'Se connecter',
    },
    fields: {
      name: 'Nom (facultatif)',
      email: 'E-mail',
      password: 'Mot de passe',
      showPassword: 'Afficher le mot de passe',
      hidePassword: 'Masquer le mot de passe',
    },
    validation: {
      required: 'Ce champ est obligatoire.',
      emailInvalid: 'Saisissez une adresse e-mail valide.',
      passwordLength: 'Le mot de passe doit contenir entre 8 et 128 caractères.',
      nameTooLong: 'Le nom ne peut pas dépasser 100 caractères.',
      invalid: 'Cette valeur est invalide.',
    },
    errors: {
      invalidCredentials: 'E-mail ou mot de passe incorrect.',
      signUpRefused: 'Impossible de créer le compte avec ces informations.',
      validation: 'Données invalides.',
      tooManyRequests: 'Trop de tentatives. Réessayez dans quelques instants.',
      tooManyRequestsDelay: 'Trop de tentatives. Réessayez dans {seconds} s.',
    },
    signOut: {
      action: 'Se déconnecter',
      pending: 'Déconnexion…',
      error: 'La déconnexion a échoué. Réessayez.',
    },
    userMenu: {
      label: 'Compte',
    },
  },
} as const;

export type Messages = typeof fr;
