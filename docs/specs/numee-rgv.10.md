# numee-rgv.10 · CI locale (lint, typecheck, tests unitaires/intégration) et Playwright

Statut : auto-validée (mode autonome). Références PRD : §8.1 (tests : Vitest, Vitest + Postgres Docker, Playwright), §9 (`pnpm test`, `pnpm test:int`, `pnpm test:e2e`), §10.6 (testeur : E2E pour chaque parcours clé), §7 (fiabilité). S'appuie sur rgv.3 (Postgres Docker), rgv.6 (API d'auth) et rgv.9 (UI d'authentification).

## Contexte et user story

Tâche d'outillage (pas d'écran nouveau).

> En tant que développeuse de Numee, je veux lancer une seule commande qui vérifie tout le projet (qualité statique, tests unitaires, intégration et parcours de bout en bout), afin de savoir de façon fiable, sans CI distante, si mon travail est livrable.

## Périmètre

- Une commande unique de CI locale enchaînant, dans cet ordre : lint, typecheck, tests unitaires, tests d'intégration (Postgres Docker), tests e2e.
- Les e2e sont lancés par `pnpm test:e2e` (commande également utilisable seule).
- Un premier parcours e2e : le parcours d'authentification (inscription, déconnexion, connexion, mauvais mot de passe, accès protégé).
- Une pile e2e isolée : base, API et web dédiés aux e2e, distincts de la base de dev et de la base des tests d'intégration.
- Nettoyage des données créées par les e2e.

## Hors périmètre

- CI distante (GitHub Actions, etc.), publication de rapports, matrice multi-navigateurs (un seul navigateur suffit en v1).
- Parcours e2e autres que l'authentification (ils viendront avec leurs fonctionnalités).
- Seuils de couverture (règle domain ≥ 90 % déjà portée par `packages/domain`).
- Aucun `git push`, aucun commit par cette spec.

## Critères d'acceptation

- **CA1 · Commande unique et ordre.** Given un dépôt installé et Docker démarré, When je lance la commande de CI locale, Then elle exécute successivement lint, typecheck, tests unitaires, tests d'intégration puis e2e, affiche avant chaque étape son nom en français et, à la fin, un récapitulatif (étape, résultat, durée).
- **CA2 · Échec rapide et code de sortie fiable.** Given une étape en échec (ex. une erreur de lint), When la CI locale tourne, Then les étapes suivantes ne sont pas lancées, le récapitulatif nomme l'étape fautive, et le code de sortie est non nul ; Given toutes les étapes vertes, Then le code de sortie est 0. Une étape qui ne s'exécute pas réellement (aucun test trouvé, script absent) n'est jamais comptée comme verte sans le signaler.
- **CA3 · Prérequis explicites.** Given Docker non démarré ou `.env` absent, When je lance la CI locale ou `pnpm test:int` / `pnpm test:e2e`, Then l'échec survient tôt, avec un message en français indiquant la cause et l'action à faire (cohérent avec rgv.3), et un code de sortie non nul ; les étapes qui n'ont pas besoin de Docker (lint, typecheck, unitaires) restent exécutables sans lui.
- **CA4 · Intégration sur base dédiée.** Given Postgres Docker démarré, When `pnpm test:int` s'exécute, Then les tests d'intégration existants (db, api) passent sur la base de test dédiée, sans toucher à la base de dev, et sont relançables plusieurs fois de suite avec le même résultat.
- **CA5 · Isolation de la pile e2e.** Given les bases de dev, des tests d'intégration et des e2e, When `pnpm test:e2e` tourne (y compris pendant qu'un `pnpm dev` est actif), Then les e2e utilisent leur propre base, leur propre API et leur propre web sur des ports distincts, démarrés automatiquement et arrêtés à la fin (succès comme échec) ; aucune ligne n'est lue ni écrite dans la base de dev ni dans celle des tests d'intégration, et le schéma de la base e2e est à jour des migrations avant les tests.
- **CA6 · Parcours e2e de connexion.** Given la pile e2e vide, When le parcours s'exécute, Then : (a) ouvrir une page protégée sans session redirige vers `/connexion` ; (b) l'inscription d'un compte au e-mail unique par exécution connecte et arrive sur l'accueil ; (c) « Se déconnecter » ramène à `/connexion` et l'accès à une page protégée est de nouveau redirigé ; (d) la connexion avec le bon mot de passe réussit et revient sur la page demandée initialement ; (e) un mauvais mot de passe affiche « E-mail ou mot de passe incorrect. » sans connecter ; (f) tout se fait par l'interface, avec sélecteurs accessibles (rôles, libellés) plutôt que par structure interne.
- **CA7 · Données de test nettoyées et tests indépendants.** Given une exécution e2e terminée (verte ou rouge), When j'inspecte la base e2e, Then elle ne contient plus de données issues de l'exécution (comptes, sessions) ; Given deux exécutions consécutives ou des tests lancés dans un autre ordre, Then les résultats sont identiques (aucun e-mail fixe partagé, aucune dépendance entre tests).
- **CA8 · Diagnostic des échecs e2e.** Given un test e2e en échec, When l'exécution se termine, Then une trace/capture est conservée dans un dossier de résultats ignoré par git, le chemin est indiqué en sortie, et un échec ne laisse aucun processus ni conteneur e2e en cours.

## Cas limites et messages (français)

- Docker non lancé : « Docker n'est pas démarré. » (message de rgv.3, réutilisé) ; `.env` absent : « Fichier .env introuvable. Copiez .env.example en .env puis relancez. »
- Port e2e déjà occupé : échec explicite nommant le port et la variable pour le changer ; jamais de réutilisation silencieuse d'un serveur déjà présent (ce serait peut-être celui de dev).
- Navigateur de test non installé : message indiquant la commande d'installation.
- Limitation de débit de l'API (429) : les e2e ne doivent pas être rendus instables par elle ; le choix technique revient à l'archi.
- Interruption (Ctrl+C) : la pile e2e est arrêtée et nettoyée.
- La CI locale n'a pas d'effet sur le dépôt (aucune modification de fichiers versionnés, aucun commit).

## Décisions prises par défaut (2026-12-16)

1. **Ordre de la CI** : du plus rapide au plus lent (lint, typecheck, unitaires, intégration, e2e) pour échouer vite.
2. **Prettier** : le format est vérifié dans la CI locale si `pnpm check` le fait déjà ; sinon ajouté à l'étape lint (même exigence que le pre-commit). Décision de forme laissée à l'archi.
3. **Échec rapide** plutôt que « tout exécuter puis résumer » : plus clair et plus court ; le récapitulatif précise les étapes non lancées.
4. **Un seul navigateur** pour les e2e en v1 (desktop uniquement, PRD §4).
5. **Compte de test à e-mail unique par exécution** (pas de compte fixe) pour garantir l'indépendance des exécutions.
6. **Aucune CI distante** : le PRD parle de CI locale, pas de GitHub Actions.
7. **Les e2e démarrent leur propre pile**, jamais celle de dev, même si elle tourne déjà (sécurité des données de Prysca).
8. **Les e2e vérifient le comportement visible** (textes français, redirections), pas les détails de l'API déjà couverts par les tests d'intégration de rgv.6.

## Questions pour l'archi

- Nom et implémentation de la commande de CI locale (script Node dans `tools/` comme les autres, alias Makefile éventuel), et son récapitulatif.
- Mécanisme d'isolation de la base e2e (base distincte dans le même Postgres Docker, schéma, ports), démarrage/arrêt de l'API et du web, migrations, nettoyage.
- Gestion de la limitation de débit en e2e, variables d'environnement dédiées dans `.env.example`.
- Configuration Playwright dans `e2e/`, dossier de résultats, ajout à `.gitignore`, installation du navigateur.
- Passage de `typecheck` pour `e2e/` et prise en compte de `e2e/` par ESLint.

## Questions ouvertes

Aucune.
