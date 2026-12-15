# Numee — PRD v1

> **Pour Claude Code** : ce document est la source de vérité du projet. Commence par la section [12. Démarrage pour Claude Code](#12-démarrage-pour-claude-code), qui liste dans l'ordre ce qu'il faut mettre en place avant d'écrire la moindre fonctionnalité.

|                          |                                                                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Produit**              | Numee, un « personal OS » desktop pour planifier son année, ses mois, ses semaines et ses journées                                                                         |
| **Propriétaire produit** | Prysca                                                                                                                                                                     |
| **Statut**               | v1 à construire. Intégration Claude prévue en v2                                                                                                                           |
| **Maquettes (design)**   | [Ouvrir l'artefact de design](https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U) · [lien alternatif](https://claude.ai/code/artifact/2f565276-925a-40f8-a34b-8d90849adafd) |
| **Dépôt**                | `Schtroumphy/numee`                                                                                                                                                        |
| **Date**                 | 15 décembre 2026                                                                                                                                                           |

> 🎨 **Design de référence** : [https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U](https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U)

Les maquettes montrent Année (vision board), Mois, Semaine et Aujourd'hui. Elles font foi pour la mise en page et l'ambiance visuelle. Les chiffres et contenus qu'elles affichent sont des exemples.

---

## 1. Vision

Numee réunit au même endroit les objectifs de l'année, le « menu » du mois, la préparation de la semaine et le quotidien. L'app ne se veut pas une pile d'outils : elle suit un **cycle Bilan → Plan à chaque échelle** (année, mois, semaine). On regarde d'abord ce qui s'est passé, puis on décide de la suite.

Elle aide aussi à **ne pas se surcharger**. Un score de charge colore chaque semaine, trois priorités par mois suffisent, et les envies non urgentes partent « au frigo ».

### Objectifs v1

1. Planifier son mois comme un menu, puis remplir sa semaine en piochant dedans.
2. Voir sur une seule vue ses rendez-vous perso et ses calendriers pro (en lecture seule) pour connaître ses vraies disponibilités.
3. Faire un bilan court et régulier (semaine, mois) avant de planifier.
4. Suivre ses objectifs annuels sous forme de vision board.
5. Saisir quelques indicateurs clés et recevoir des rappels discrets.

### Hors périmètre v1

- Intégration Claude (v2) : préparer les bilans, proposer un plan de semaine, signaler les objectifs en retard, proposer un déplacement quand deux semaines rouges s'enchaînent.
- Application mobile.
- Écriture dans les calendriers externes (lecture seule uniquement).
- Partage ou collaboration entre utilisateurs. Le modèle reste toutefois **multi-utilisateur dès le départ** (voir §8).
- Déploiement en ligne. La v1 tourne en local.

---

## 2. Utilisatrice et principes

**Utilisatrice v1** : Prysca, sur desktop, qui travaille et veut piloter sa vie hors travail en tenant compte de son agenda pro.

**Principes produit**

- **Un écran, une décision.** Chaque écran sert un moment précis du cycle.
- **Rien ne bloque.** Les limites (3 priorités, seuil de charge) déclenchent un rappel doux, jamais un refus.
- **Rien ne se perd.** Ce qui n'est pas fait ou pas prioritaire va au frigo et revient au bilan suivant.
- **Saisie rapide.** Un temps fort, une humeur ou une note se saisit en quelques secondes.
- **Sobre mais joyeux.** Palette calme, emojis pour la touche de fun.

---

## 3. Glossaire métier

| Terme                  | Définition                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Domaine de vie**     | Catégorie personnelle avec un nom et un emoji (🌿 Santé, ✈️ Voyages, 🚀 Carrière, 💰 Finances, 🏡 Maison, 💛 Relations). Personnalisable. |
| **Objectif annuel**    | Objectif rattaché à une année et à un domaine, avec une progression et une image optionnelle.                                             |
| **Élément du menu**    | Chose à faire dans le mois. Types : ✅ À faire, 💭 Envie, 🏃 Sport, 🎬 Sortie, 🧹 Tâche.                                                  |
| **Mes 3 du mois**      | Les trois éléments prioritaires du mois. Une 4e est acceptée avec un rappel doux.                                                         |
| **Frigo** 🧊           | Réserve par domaine de vie, qui traverse les mois, pour les envies non urgentes. Un élément au frigo ne compte pas dans la charge.        |
| **Placement**          | Action d'affecter un élément du menu à un jour de la semaine.                                                                             |
| **Charge**             | Score de points d'une semaine, comparé à un seuil réglable.                                                                               |
| **Bilan**              | Retour sur une période (semaine, mois, année) en quatre champs : ✨ temps forts, 👍 ce qui a marché, 🔧 à améliorer, 🙏 gratitude.        |
| **Temps fort**         | Moment marquant, saisissable à tout moment. Il alimente automatiquement les bilans de sa semaine et de son mois.                          |
| **Humeur**             | Valeur du jour (échelle de 5 emojis) avec une note libre optionnelle, affichée sur la vue Mois.                                           |
| **Indicateur**         | Mesure suivie par l'utilisatrice (ex. budget dépensé, heures de sommeil).                                                                 |
| **Rappel**             | Action récurrente à faire (ex. « Faire mon budget »), affichée en carte sur Aujourd'hui.                                                  |
| **Jour off**           | Jour sans travail. Réduit la capacité de la semaine.                                                                                      |
| **Calendrier externe** | Calendrier Google, Outlook ou iOS importé en lecture seule.                                                                               |

---

## 4. Navigation et écrans

Layout desktop : **barre latérale gauche** (Aujourd'hui, Semaine, Mois, Année, Suivi), zone principale en deux colonnes, panneau latéral droit contextuel (calendrier, rappels, éléments à placer).

L'ordre de construction est **Année → Mois → Semaine → Aujourd'hui → Suivi**. Les sections suivantes sont dans cet ordre. Chaque section donne les user stories et leurs critères d'acceptation. Le PO les découpe en tâches beads (§10).

### 4.1 Année — vision board

**US-A1** En tant qu'utilisatrice, je vois mes objectifs de l'année sous forme de tuiles, une par domaine.

- Chaque tuile affiche l'emoji du domaine en grand, le titre de l'objectif et une barre de progression vert sauge.
- Si une image est déposée sur la tuile, elle remplace l'emoji.
- Un toggle bascule entre **vision board** et **liste**.

**US-A2** Je crée, modifie, archive un objectif (titre, domaine, description, progression en %, image).

**US-A3** Je gère mes domaines de vie (nom, emoji, ordre).

**US-A4** Je fais le bilan de l'année (mêmes quatre champs) et je passe à l'année suivante.

### 4.2 Mois — bilan puis menu

**US-M1 Bilan du mois précédent.** En ouvrant un nouveau mois, l'app propose le bilan du mois écoulé, pré-rempli avec les temps forts saisis pendant le mois. On peut le passer et y revenir.

**US-M2 Menu du mois.** Des cartes par type (✅ À faire, 💭 Envies, 🏃 Sport, 🎬 Sorties, 🧹 Tâches). J'ajoute un élément en une ligne (titre, emoji optionnel, domaine optionnel).

- Le sport porte un objectif de séances (« 6/10 séances ») avec une jauge.

**US-M3 Mes 3 du mois.** Une bande en haut du menu affiche trois pastilles étoilées, choisies parmi À faire et Envies.

- Une 4e est acceptée et déclenche le message : « Une 4e ? Rien ne bloque, pense juste au frigo. »

**US-M4 Frigo.** Une carte à part (bleu givré, contour pointillé), avec **un frigo par domaine de vie** (onglets ou groupes par emoji de domaine). J'y envoie une envie d'un geste : elle va dans le frigo de son domaine, ou dans « Sans domaine » si elle n'en a pas. Elle sort du menu actif et ne compte plus dans la charge.

- Au bilan du mois suivant, l'app demande pour chaque élément du frigo : « Je le ressors » ou « Il reste au frigo ».

**US-M5 Semaines du mois.** Le mois affiche ses semaines, chacune colorée selon sa charge (§5). Quand je place un élément, la couleur se met à jour en direct.

**US-M6 Humeurs.** Chaque jour du mois affiche l'humeur saisie sur Aujourd'hui. Au survol, la note d'humeur s'affiche.

### 4.3 Semaine — préparation, calendriers, charge

**US-S1 Vue calendrier.** Sept colonnes. Les événements des calendriers externes sont en gris, chacun avec une bordure de la couleur de sa source. Les éléments perso sont en vert sauge avec leur emoji. Les jours off ont un bandeau 🛋️.

**US-S2 Sélection puis placement.** Le panneau « À placer cette semaine » liste les éléments du menu du mois pas encore placés.

- Je clique sur un élément, puis un bouton « Placer ici » apparaît dans chaque jour. Un clic place l'élément.
- Un clic sur un élément placé le renvoie dans le panneau.
- **Bonus** : glisser-déposer d'un élément sur un jour.

**US-S3 Rendez-vous perso.** J'ajoute un rendez-vous (titre, emoji, date, heure de début et de fin, ou journée entière).

**US-S4 Jours off.** Je marque un jour comme off (avec un libellé optionnel).

**US-S5 Jauge de charge.** En haut de la semaine, une pastille « Légère », « Presque chargée » ou « Chargée », mise à jour à chaque ajout. Si un ajout fait passer au rouge, un message le signale sans bloquer.

**US-S6 Courses et préparation.** Deux listes à cocher pour la semaine : 🥕 courses et préparation. J'ajoute, coche, supprime.

**US-S7 Bilan de la semaine.** Le dimanche (jour réglable), l'app ouvre le bilan de la semaine (quatre champs, pré-remplis avec les temps forts), affiche la charge prévue et la charge réelle, puis enchaîne sur le plan de la semaine suivante.

### 4.4 Aujourd'hui

**US-J1 Priorités du jour.** Jusqu'à 3 priorités, à choisir parmi les éléments placés ce jour ou à saisir librement. Je les coche.

**US-J2 Rendez-vous du jour.** Liste chronologique (perso et externes).

**US-J3 Humeur.** Je choisis mon humeur parmi 5 emojis et j'ajoute, si je veux, une note libre (« fatiguée mais contente »). Elle s'affiche sur la vue Mois.

**US-J4 Notes.** Une zone de notes libres pour la journée, enregistrée automatiquement.

**US-J5 Temps fort.** Un bouton « ✨ Ajouter un temps fort » rapide.

**US-J6 Rappels.** Les rappels dus apparaissent en cartes en haut de l'écran (« Faire mon budget »). Je peux les marquer faits ou les reporter. En v1, les rappels s'affichent **uniquement dans l'app**. Les notifications du navigateur viendront dans une version ultérieure, sans priorité.

**US-J7 Indicateurs à saisir.** Les indicateurs du jour s'affichent avec un champ de saisie.

### 4.5 Suivi

**US-T1 Indicateurs.** Je crée un indicateur (nom, unité, fréquence quotidienne, hebdo ou mensuelle, cible optionnelle) et je vois son historique en graphique.

**US-T2 Rappels.** Je crée un rappel (titre, récurrence, écran lié). Exemples à proposer par défaut : faire mon budget (mensuel), planifier ma semaine (hebdo), bilan du mois (mensuel).

**US-T3 Historique des bilans.** Je relis mes bilans passés, filtrés par échelle.

**US-T4 Charge dans le temps.** Je vois la couleur des semaines passées et je règle mon seuil.

### 4.6 Transverse

**US-X1 Calendriers externes.** Dans les réglages, j'ajoute une source (nom, couleur, URL iCal). Une synchronisation manuelle et une synchronisation périodique (toutes les 30 min quand l'app est ouverte) importent les événements en lecture seule.

- Google : « Adresse secrète au format iCal ».
- Outlook : calendrier publié au format ICS.
- iOS / iCloud : calendrier public (lien `webcal://`). CalDAV iCloud est une évolution possible.
- Les API OAuth Google et Microsoft sont hors v1.

**US-X2 Réglages.** Fuseau horaire, premier jour de la semaine, jour du bilan hebdo, seuil de charge, points par défaut de chaque type d'élément.

**US-X3 Compte.** Création de compte et connexion (e-mail et mot de passe), déconnexion.

---

## 5. Règles métier

### 5.1 Score de charge

- Chaque élément placé dans la semaine rapporte des points. **Les points se règlent à la création de l'élément** : le formulaire pré-remplit la valeur par défaut de son type, que l'utilisatrice ajuste (0 à 5). Valeurs par défaut, modifiables dans les réglages :

| Type              | Points                                                             |
| ----------------- | ------------------------------------------------------------------ |
| Rendez-vous perso | 1                                                                  |
| Sortie            | 1                                                                  |
| Tâche / À faire   | 1                                                                  |
| Séance de sport   | 1 (réglable à 0 si l'utilisatrice veut le compter comme bien-être) |
| Événement externe | 1 par tranche de 2 h, arrondi au supérieur                         |

- Les points restent modifiables ensuite sur l'élément. Un élément à 0 point (ex. une séance de sport vécue comme du bien-être) ne compte pas dans la charge.
- **Capacité** = seuil × (jours ouvrés non off / jours ouvrés). Un jour off réduit donc la capacité au lieu d'ajouter des points.
- **Niveaux** : vert si score < 70 % de la capacité, ambre de 70 % à 100 %, rouge au-delà de 100 %.
- **Seuil par défaut** : 12.
- **Alerte d'enchaînement** : deux semaines rouges d'affilée affichent une alerte qui propose de déplacer l'élément le moins prioritaire vers la semaine la plus légère du mois. L'utilisatrice accepte ou ignore.
- La charge prévue est figée au début de la semaine. La charge réelle est calculée au bilan.

Ce calcul est une fonction pure dans le domaine métier, couverte par des tests unitaires exhaustifs.

### 5.2 Priorités

- 3 priorités par mois, 3 par jour. Au-delà : rappel doux, jamais de refus.

### 5.3 Frigo et report

- Un frigo par domaine de vie, qui traverse les mois. Les éléments sans domaine vont dans un frigo « Sans domaine ».
- Un élément du mois non fait à la fin du mois est proposé au bilan : reporter au mois suivant, mettre au frigo ou abandonner.

### 5.4 Bilans

- Même format pour semaine, mois et année.
- Les temps forts saisis pendant la période sont rattachés automatiquement par leur date.
- Un bilan peut rester en brouillon.

### 5.5 Dates

- Toutes les dates sont stockées en UTC, avec le fuseau de l'utilisatrice dans ses réglages.
- Semaines ISO 8601 (lundi par défaut, réglable).

---

## 6. Design

- **Fond** crème, cartes blanches, texte gris chaud.
- **Un seul accent** : vert sauge (navigation active, progression, priorités, sport, éléments perso).
- **Rouge, ambre, vert clair** : réservés à la charge, pour garder leur sens d'alerte.
- **Frigo** : bleu givré, contour pointillé (seule exception).
- **Référence visuelle** : [artefact de design](https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U). En cas de doute, la maquette prime sur ce texte pour la mise en page.
- **Emojis** par domaine, par type de carte, par bilan, par événement et sur les courses. Pas d'emoji sur la pastille « Chargée ».
- Sources externes : gris, avec une bordure de couleur par source.
- Les tokens de design (couleurs, espacements, rayons, typo) sont centralisés dans un seul fichier de thème. Aucune couleur en dur dans les composants.
- Accessibilité : contraste AA, navigation clavier complète, sélection puis placement utilisable sans souris.

---

## 7. Exigences non fonctionnelles

- **Local d'abord** : toute l'app tourne en local avec `docker compose up`.
- **Performance** : changement d'écran en moins de 200 ms sur les données d'une année.
- **Fiabilité** : sauvegarde automatique, aucune saisie perdue. Script de sauvegarde et de restauration de la base.
- **Sécurité** : mots de passe hachés (argon2), sessions en cookie httpOnly, URL iCal chiffrées en base, isolation stricte des données par utilisateur.
- **Qualité** : TypeScript strict, lint et format en pre-commit, tests verts avant chaque merge.
- **Langue** : interface en français. Textes centralisés pour permettre l'i18n plus tard.

---

## 8. Architecture technique

Proposition à valider par l'agent architecte au démarrage. Toute déviation est consignée dans un ADR (`docs/adr/`).

### 8.1 Stack

| Couche            | Choix                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------- |
| Monorepo          | pnpm workspaces                                                                               |
| Front             | React + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS avec tokens de thème    |
| Back              | Node.js + TypeScript, Fastify, API REST                                                       |
| Validation        | Zod, schémas partagés front/back                                                              |
| Base              | PostgreSQL 16 en Docker                                                                       |
| ORM et migrations | Drizzle ORM + drizzle-kit                                                                     |
| Auth              | Better Auth (e-mail et mot de passe, sessions en base)                                        |
| Calendriers       | Parsing ICS côté serveur (`node-ical` ou équivalent)                                          |
| Tests             | Vitest + Testing Library (unitaire), Vitest + Postgres Docker (intégration), Playwright (E2E) |
| Qualité           | ESLint, Prettier, Husky + lint-staged, commitlint (gitmoji)                                   |

L'app reste une app web ouverte dans le navigateur en local. Un empaquetage desktop (Tauri) est une évolution possible sans changer le code front.

### 8.2 Arborescence cible

```
numee/
├── apps/
│   ├── web/              # React
│   └── api/              # Fastify
├── packages/
│   ├── domain/           # règles métier pures (charge, priorités, bilans)
│   ├── shared/           # schémas Zod, types
│   └── db/               # schéma Drizzle, migrations, seed
├── e2e/                  # Playwright
├── docker/
├── docs/
│   ├── PRD.md
│   ├── adr/
│   ├── specs/            # spec raffinée par tâche
│   ├── increments/       # documentation vivante
│   └── architecture/
├── .claude/
│   ├── agents/
│   └── skills/
├── .beads/
├── docker-compose.yml
├── CLAUDE.md
└── AGENTS.md
```

### 8.3 Multi-utilisateur dès le départ

- Une table `users` et une authentification réelle, même avec une seule utilisatrice.
- **Chaque table métier porte `user_id`** (clé étrangère, non nulle, indexée).
- L'API lit l'utilisateur depuis la session, jamais depuis le corps de la requête.
- Tous les accès passent par une couche repository qui filtre par `user_id`. Un test d'intégration vérifie qu'un utilisateur ne voit jamais les données d'un autre.
- Identifiants en UUID v7.
- Row Level Security Postgres envisageable plus tard. Le schéma doit le permettre.

### 8.4 Modèle de données (première version)

Toutes les tables ont `id`, `user_id`, `created_at`, `updated_at`.

| Table               | Champs principaux                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`             | email, name, (tables d'auth gérées par Better Auth)                                                                                                                                                                                               |
| `user_settings`     | timezone, week_start, review_day, load_threshold, load_points (json)                                                                                                                                                                              |
| `life_domains`      | name, emoji, position                                                                                                                                                                                                                             |
| `annual_goals`      | year, domain_id, title, description, progress, image_path (fichier local), status                                                                                                                                                                 |
| `items`             | type (todo, wish, sport, outing, chore), title, emoji, domain_id, goal_id, month (YYYY-MM, nul si au frigo), status (menu, fridge, done, dropped), is_month_priority, target_count, done_count, load_points (défaut du type, réglé à la création) |
| `placements`        | item_id, date, start_time, end_time                                                                                                                                                                                                               |
| `events`            | title, emoji, starts_at, ends_at, all_day                                                                                                                                                                                                         |
| `days_off`          | date, label                                                                                                                                                                                                                                       |
| `calendar_sources`  | name, provider, ics_url (chiffré), color, last_synced_at                                                                                                                                                                                          |
| `external_events`   | source_id, uid, title, starts_at, ends_at, all_day                                                                                                                                                                                                |
| `week_lists`        | week (YYYY-Www), kind (groceries, prep), label, emoji, checked, position                                                                                                                                                                          |
| `daily_priorities`  | date, item_id ou label, done, position                                                                                                                                                                                                            |
| `moods`             | date (unique par user), value (1 à 5), note (texte libre, optionnel)                                                                                                                                                                              |
| `notes`             | date, content                                                                                                                                                                                                                                     |
| `highlights`        | date, text                                                                                                                                                                                                                                        |
| `reviews`           | scope (week, month, year), period (YYYY-Www, YYYY-MM, YYYY), worked, improve, gratitude, highlights_summary, load_planned, load_actual, status (draft, done)                                                                                      |
| `indicators`        | name, unit, frequency, target                                                                                                                                                                                                                     |
| `indicator_entries` | indicator_id, date, value                                                                                                                                                                                                                         |
| `reminders`         | title, rrule, linked_screen, next_due_at, last_done_at                                                                                                                                                                                            |

---

## 9. Environnement local et déploiement

- `docker-compose.yml` lance `db` (Postgres 16, volume persistant), `api` et `web`.
- Un `docker-compose.override.yml` de dev permet de lancer seulement la base et d'utiliser `pnpm dev` pour le hot reload.
- Commandes attendues (scripts pnpm ou Makefile) :
  - `pnpm dev` : base en Docker, api et web en local avec hot reload
  - `pnpm db:migrate`, `pnpm db:seed` (seed : un compte de démo, les domaines par défaut, un mois exemple)
  - `pnpm test`, `pnpm test:int`, `pnpm test:e2e`
  - `pnpm deploy:local` : build, `docker compose up -d`, migrations, vérification de santé
  - `pnpm db:backup` / `pnpm db:restore`
  - `pnpm docs:serve` : sert la documentation vivante en local
- Variables d'environnement dans `.env` (non versionné) et `.env.example` (versionné).
- Endpoint `GET /health` qui vérifie la connexion à la base.

---

## 10. Mise en place Claude Code

### 10.1 Fichiers à créer

```
CLAUDE.md                       # règles du projet, renvoie vers ce PRD et vers le process
.claude/
├── settings.json               # permissions, hooks beads et Plannotator
├── skills/
│   ├── gitmoji/SKILL.md
│   ├── gitflow/SKILL.md
│   └── living-doc/SKILL.md     # documentation vivante par incrément (§10.8)
└── agents/
    ├── po.md
    ├── architect.md
    ├── tester.md
    ├── documentalist.md
    └── deployer.md
docs/
├── PRD.md
├── adr/                        # décisions d'architecture
├── specs/<id-beads>.md         # spec raffinée de chaque tâche
└── increments/                 # documentation vivante (§10.8)
```

`CLAUDE.md` doit contenir au minimum : la référence à `docs/PRD.md`, la stack, les commandes, la règle « une tâche beads = une branche feature », le process par tâche (§10.5), l'usage de Plannotator (§10.7), la doc vivante (§10.8) et l'interdiction de pousser sur le dépôt distant sans accord explicite de Prysca.

### 10.2 Skill `gitmoji`

**Quand l'utiliser** : à chaque commit.

**Format** :

```
<emoji> <type>(<scope>): <description à l'impératif, en français>

<corps optionnel : le pourquoi>

Refs: <id beads>
```

**Correspondances principales** :

| Emoji | Type     | Usage                                   |
| ----- | -------- | --------------------------------------- |
| 🎉    | init     | Initialisation du projet                |
| ✨    | feat     | Nouvelle fonctionnalité                 |
| 🐛    | fix      | Correction de bug                       |
| ♻️    | refactor | Refactorisation                         |
| 💄    | ui       | Style, UI                               |
| ✅    | test     | Ajout ou mise à jour de tests           |
| 📝    | docs     | Documentation (dont doc vivante)        |
| 🗃️    | db       | Schéma, migrations                      |
| 🔧    | config   | Configuration                           |
| 🐳    | docker   | Docker                                  |
| 🚀    | deploy   | Déploiement                             |
| 🔒    | security | Sécurité                                |
| 🏗️    | archi    | Changement d'architecture               |
| ⬆️    | deps     | Mise à jour de dépendances              |
| 🔥    | remove   | Suppression de code ou de fichiers      |
| 🚧    | wip      | Travail en cours (jamais sur `develop`) |

**Règles** : un commit = un changement logique ; description de 72 caractères max ; scope = paquet ou écran (`web`, `api`, `domain`, `db`, `mois`, `semaine`…) ; toujours le `Refs:` beads. commitlint vérifie le format en hook `commit-msg`.

### 10.3 Skill `gitflow`

**Branches** :

- `main` : versions livrées, taguées (`v0.1.0`…)
- `develop` : intégration
- `feature/<id-beads>-<slug>` : **une branche par tâche ou feature**, depuis `develop`
- `release/<version>` : préparation de version, depuis `develop`
- `hotfix/<version>` : correctif urgent, depuis `main`

**Règles** :

1. Avant de coder : `git switch develop && git pull` (si un remote existe), puis `git switch -c feature/<id>-<slug>`.
2. Quand plusieurs tâches avancent en parallèle, chacune a son **worktree git** (`git worktree add ../numee-<id> feature/<id>-<slug>`), pour ne jamais mélanger deux branches dans le même dossier.
3. Commits avec le skill gitmoji.
4. Avant le merge : rebase sur `develop`, tests verts (unitaires, intégration, E2E concernés), revue Plannotator validée.
5. Merge dans `develop` en `--no-ff`, **une branche à la fois**, puis suppression de la branche et du worktree.
6. Release : `release/x.y.z` → merge dans `main` et `develop`, tag `vx.y.z`.
7. Jamais de commit direct sur `main` ni `develop`.
8. Jamais de `git push` sans accord explicite de Prysca.

### 10.4 Beads pour le backlog

[Beads](https://github.com/steveyegge/beads) (`bd`) sert de backlog et de suivi d'avancement. Pas de TODO en Markdown.

- Installation : `brew install beads` ou `npm install -g @beads/bd`, puis `bd init` et `bd setup claude` dans le repo.
- Une **epic par écran ou socle** (§11), des tâches enfants par user story, des dépendances avec `bd dep add`.
- Cycle d'une tâche : `bd ready` → `bd update <id> --claim` → travail → `bd close <id>`.
- Chaque agent ajoute ses notes et décisions sur la tâche, pour garder la trace. L'étape en cours du process (§10.5) est visible sur la tâche.
- Les dépendances beads décident de ce qui peut avancer en parallèle : deux tâches sans lien de dépendance et présentes ensemble dans `bd ready` peuvent être menées de front.
- Les faits durables du projet vont dans `bd remember`.

### 10.5 Process par tâche

Chaque tâche beads suit ce cycle. Les étapes sur la même ligne tournent **en parallèle**. Les points marqués 🖍️ sont des revues de Prysca dans Plannotator.

```mermaid
flowchart TD
    A[bd ready → claim<br/>branche + worktree] --> B1[PO : questions métier<br/>critères d'acceptation]
    A --> B2[Archi : contexte de l'existant<br/>brief annotable]
    B1 --> C[🖍️ Raffinage annoté<br/>spec docs/specs/id.md]
    B2 --> C
    C --> D[Archi : plan technique<br/>🖍️ revue du plan]
    D --> E1[Archi : implémentation]
    D --> E2[Testeur : tests écrits<br/>depuis les critères]
    E1 --> F[Testeur : exécution<br/>unitaire, intégration, E2E]
    E2 --> F
    F -->|échec| E1
    F --> G[🖍️ Revue de code guidée<br/>Plannotator]
    G -->|commentaires| E1
    G --> H1[Documentaliste :<br/>doc vivante de l'incrément]
    G --> H2[Deployer : merge develop<br/>déploiement local]
    H1 --> I[bd close + résumé]
    H2 --> I
```

| #   | Étape                      | Qui            | En parallèle avec           | Sortie                                                                |
| --- | -------------------------- | -------------- | --------------------------- | --------------------------------------------------------------------- |
| 1   | Prise de la tâche          | Orchestrateur  | Autres tâches indépendantes | Tâche claimée, branche et worktree                                    |
| 2a  | Questions métier           | PO             | 2b                          | Critères d'acceptation Given/When/Then                                |
| 2b  | Contexte de l'existant     | Archi          | 2a                          | Brief : fichiers, flux et décisions déjà en place que la tâche touche |
| 3   | 🖍️ Raffinage annoté        | Prysca + PO    | —                           | Spec `docs/specs/<id>.md` validée                                     |
| 4   | Plan technique, 🖍️ revu    | Archi          | —                           | Plan validé dans Plannotator                                          |
| 5a  | Implémentation             | Archi          | 5b                          | Code et commits gitmoji                                               |
| 5b  | Écriture des tests         | Testeur        | 5a                          | Tests rouges tirés des critères                                       |
| 6   | Exécution des tests        | Testeur        | —                           | Tests verts ou retour à 5a                                            |
| 7   | 🖍️ Revue de code guidée    | Prysca + Archi | —                           | Commentaires traités, revue validée                                   |
| 8a  | Doc vivante                | Documentaliste | 8b                          | `docs/increments/<id>-<slug>/`                                        |
| 8b  | Merge et déploiement local | Deployer       | 8a                          | App à jour en local                                                   |
| 9   | Clôture                    | Orchestrateur  | —                           | `bd close`, résumé court pour Prysca                                  |

**Règles de parallélisme**

- Dans une tâche : les paires 2a/2b, 5a/5b et 8a/8b tournent en sous-agents simultanés.
- Entre tâches : l'orchestrateur peut mener jusqu'à **2 tâches** de front si `bd ready` les donne sans dépendance entre elles, chacune dans son worktree. Les revues 🖍️ restent une à la fois pour ne pas noyer Prysca.
- Le merge dans `develop` reste séquentiel. La seconde tâche se rebase avant son propre merge.
- Une tâche qui touche le schéma de base n'avance jamais en parallèle d'une autre tâche qui le touche aussi.

### 10.6 Agents

L'agent principal joue l'**orchestrateur** : il choisit les tâches avec `bd ready`, lance les agents selon §10.5, ouvre les revues Plannotator et s'arrête quand Prysca doit répondre.

#### `po` — Product Owner

- **Rôle** : transformer une tâche en besoin clair.
- **Fait** : relit le PRD et la tâche, pose à Prysca les **questions métier** qui manquent (une à la fois, avec une proposition par défaut), rédige la spec `docs/specs/<id>.md` avec les critères d'acceptation Given/When/Then, l'ouvre dans Plannotator pour l'annotation, intègre les annotations, découpe si la tâche est trop grosse.
- **Ne fait pas** : de choix technique, pas de code.
- **Sortie** : spec validée par Prysca, liée à la tâche beads.

#### `architect` — Architecte / développeur

- **Rôle** : concevoir et intégrer la fonctionnalité selon les bonnes pratiques.
- **Fait** :
  - au raffinage, quand la tâche touche une feature existante, rédige un **brief de contexte** (fichiers concernés, flux actuel, décisions et ADR liés, doc vivante des incréments précédents) que Prysca annote dans Plannotator ;
  - crée la branche (skill gitflow), écrit le plan technique en plan mode (revu dans Plannotator), écrit un ADR pour toute décision structurante ;
  - implémente en petites étapes avec des commits gitmoji, garde les règles métier dans `packages/domain`, respecte l'isolation par `user_id` ;
  - ouvre la revue guidée, puis traite chaque commentaire.
- **Bonnes pratiques attendues** : TypeScript strict, séparation domaine / infra / UI, pas de logique métier dans les composants, validation Zod aux frontières, accessibilité, tokens de design.
- **Sortie** : code revu et validé, description des changements dans la tâche beads.

#### `tester` — Testeur

- **Rôle** : prouver que les critères d'acceptation sont tenus.
- **Fait** : écrit les tests depuis la spec **pendant** l'implémentation, puis les exécute :
  - **unitaires** pour toute règle métier et tout composant avec logique ;
  - **intégration** pour toute route API ou requête base (avec Postgres Docker), dont le test d'isolation entre utilisateurs ;
  - **E2E** Playwright pour chaque parcours utilisateur clé (placement, bilan, priorités…).
- Renvoie à l'architecte avec un rapport précis si un test échoue. Ne désactive jamais un test pour passer.
- **Sortie** : tests verts, couverture du domaine ≥ 90 %, rapport dans la tâche beads.

#### `documentalist` — Documentation vivante

- **Rôle** : rendre chaque incrément compréhensible en quelques minutes.
- **Fait** : après la revue de code, produit la présentation de l'incrément avec le skill `living-doc` (§10.8), met à jour l'index et la vue d'ensemble de l'architecture.
- **Sortie** : `docs/increments/<id>-<slug>/` commité (`📝 docs(...)`), lien ajouté à la tâche beads.

#### `deployer` — Déploiement local

- **Rôle** : livrer en local.
- **Fait** : rebase et merge la branche dans `develop` (skill gitflow), lance `pnpm deploy:local` (build, Docker, migrations, health check), vérifie que l'app répond, supprime le worktree.
- **Plus tard** : déploiement distant, quand Prysca le décidera.
- **Sortie** : app à jour en local.

### 10.7 Plannotator pour l'annotation et la revue

[Plannotator](https://github.com/backnotprop/plannotator) est une surface de revue locale, dans le navigateur, branchée sur Claude Code. Les annotations de Prysca repartent directement à l'agent.

- **Installation** : `curl -fsSL https://plannotator.ai/install.sh | bash`. L'installeur configure les hooks, skills et commandes slash de Claude Code.
- **Raffinage (étape 3)** : `/plannotator-annotate docs/specs/<id>.md` sur la spec et sur le brief de contexte. Prysca surligne, commente, corrige, puis envoie. Le PO intègre et recommence jusqu'à validation.
- **Plan technique (étape 4)** : en plan mode, le plan s'ouvre automatiquement dans Plannotator via le hook.
- **Feature existante** : `/plannotator-annotate` sur les fichiers ou le dossier concernés, ou `plannotator annotate http://localhost:5173` sur l'app qui tourne, pour pointer à l'agent l'endroit exact à changer.
- **Revue de code (étape 7)** : `/plannotator-review` sur les changements de la branche, en **revue guidée** (bouton Guide) : l'agent découpe le diff en chapitres, le cœur du changement d'abord. Prysca commente le diff, l'architecte corrige, et la revue recommence jusqu'à validation.
- **Doc vivante** : la présentation d'un incrément peut aussi être annotée (`/plannotator-annotate docs/increments/<id>-<slug>/index.html --render-html`).
- Une revue non validée bloque le merge.

### 10.8 Documentation vivante par incrément

Chaque tâche livrée ajoute une **mini présentation locale**, lisible en 2 à 3 minutes, qui explique ce qui a été fait.

**Emplacement** : `docs/increments/<id-beads>-<slug>/index.html`, un fichier HTML autonome (pas de build), avec des slides navigables au clavier. Les schémas sont en Mermaid, rendu dans la page.

**Contenu, une slide par point** :

1. **Titre** : tâche beads, date, branche, lien vers la spec.
2. **Le besoin** : la user story et les critères d'acceptation, en une phrase chacun.
3. **Ce qui a changé** : capture ou description de l'écran, avant et après.
4. **Schéma d'architecture** : les composants touchés et leurs appels (front, API, domaine, base).
5. **Flux** : diagramme de séquence du parcours principal.
6. **Données** : extrait du schéma de base modifié (diagramme entité-relation).
7. **⚠️ Points critiques** : règles métier sensibles, cas limites, risques, dette laissée volontairement.
8. **Tests** : ce qui est couvert (unitaire, intégration, E2E) et le résultat.
9. **Décisions** : ADR créés ou impactés.
10. **Et ensuite** : tâches beads débloquées.

**Vue d'ensemble** :

- `docs/increments/index.html` liste tous les incréments, du plus récent au plus ancien, avec leur epic.
- `docs/architecture/index.html` garde un schéma global à jour, que le documentaliste modifie quand un incrément change l'architecture.
- `pnpm docs:serve` sert le dossier `docs/` en local (par exemple sur `http://localhost:4000`).

Cette documentation sert aussi d'entrée au **brief de contexte** de l'architecte quand une tâche future touche la même feature.

---

## 11. Jalons (epics beads)

| #   | Epic                     | Contenu                                                                                                                                                                         |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | **Socle**                | Monorepo, Docker Postgres, Drizzle, Fastify, React, auth multi-utilisateur, thème et layout (sidebar), CI locale (lint, tests), skills, agents, beads, Plannotator, doc vivante |
| 1   | **Année**                | Domaines, objectifs, vision board et liste, bilan annuel                                                                                                                        |
| 2   | **Mois**                 | Menu, Mes 3, frigo, bilan mensuel, semaines colorées, humeurs                                                                                                                   |
| 3   | **Semaine**              | Vue calendrier, sélection puis placement, rendez-vous, jours off, charge, courses et préparation, bilan hebdo                                                                   |
| 4   | **Calendriers externes** | Sources iCal, synchronisation, affichage en lecture seule                                                                                                                       |
| 5   | **Aujourd'hui**          | Priorités du jour, humeur, notes, temps forts, rappels dus, indicateurs à saisir                                                                                                |
| 6   | **Suivi**                | Indicateurs et graphiques, rappels, historique des bilans, réglage du seuil                                                                                                     |
| 7   | **Bonus**                | Glisser-déposer, sauvegarde et restauration, empaquetage desktop                                                                                                                |
| v2  | **Claude**               | Synthèse des bilans, proposition de plan de semaine, alertes d'objectifs, rééquilibrage de charge                                                                               |

---

## 12. Démarrage pour Claude Code

Dans l'ordre :

1. Lire ce PRD en entier et ouvrir les maquettes : [artefact de design](https://claude.ai/artifact/6r2vSX5ixFnm4uNhfamG8U).
2. Placer ce fichier dans `docs/PRD.md`.
3. Installer et initialiser beads (`bd init`, `bd setup claude`).
4. Installer Plannotator (§10.7). Créer `CLAUDE.md`, les skills `gitmoji`, `gitflow` et `living-doc`, et les agents `po`, `architect`, `tester`, `documentalist`, `deployer` selon §10.
5. Faire le commit initial sur `main` (`🎉 init: ...`), créer `develop`.
6. Créer dans beads les epics du §11 et les tâches de l'epic 0 (Socle), avec leurs dépendances.
7. Créer `docs/increments/index.html` et `docs/architecture/index.html`, puis la première doc vivante pour le Socle.
8. Dérouler le process du §10.5, en parallélisant ce qui peut l'être, en commençant par le Socle, puis Année.
9. Ne jamais pousser vers GitHub sans l'accord explicite de Prysca.

---

## 13. Décisions prises (15 décembre 2026)

| #   | Sujet        | Décision                                                                                                                  |
| --- | ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Charge       | Points par élément, réglés à la création (défaut selon le type, 0 à 5). Le sport compte selon les points qu'on lui donne. |
| 2   | Frigo        | Un frigo par domaine de vie, plus un « Sans domaine ».                                                                    |
| 3   | Humeurs      | 5 emojis et une note libre optionnelle.                                                                                   |
| 4   | Indicateurs  | Liste de départ : budget, sommeil, séances de sport. Personnalisable.                                                     |
| 5   | Rappels      | Dans l'app uniquement en v1. Notifications du navigateur dans une version ultérieure, sans priorité.                      |
| 6   | Vision board | Images stockées en local sur disque (volume Docker `uploads`), référencées par chemin en base.                            |

Les nouvelles questions métier sont posées par l'agent PO au fil des tâches.
