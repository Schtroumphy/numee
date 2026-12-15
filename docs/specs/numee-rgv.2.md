# numee-rgv.2 · Monorepo et outillage qualité

Statut : brouillon pour annotation. Référence PRD : §7 (Qualité), §8.1-8.2, §10.2 (gitmoji), §10.3 (gitflow).

## Contexte et user story

Tâche d'outillage (pas d'écran). Elle pose le socle sur lequel toutes les autres tâches s'appuient.

> En tant que développeuse de Numee (Prysca, et les agents qui codent pour elle), je veux un dépôt organisé en espaces de travail avec des contrôles qualité automatiques à chaque commit, afin que le code et l'historique restent propres et homogènes dès le premier jour.

## Périmètre

- Dépôt organisé en espaces de travail suivant l'arborescence du PRD §8.2 : `apps/web`, `apps/api`, `packages/domain`, `packages/shared`, `packages/db`, `e2e`. Chaque espace existe, est reconnu par le dépôt et peut être ciblé individuellement. Contenu minimal (coquilles vides) : leur contenu réel relève des tâches suivantes.
- Règles de typage strict communes à tout le code.
- Règles de lint et de format communes, avec commandes manuelles pour vérifier et pour corriger.
- Contrôle automatique avant chaque commit sur les fichiers modifiés (lint et format).
- Contrôle automatique du message de chaque commit selon le format du skill gitmoji.
- La branche `develop` existe (déjà créée).

## Hors périmètre

- Contenu applicatif des espaces (web, api, domain, db) : tâches numee-rgv.3, .5, .7, .8.
- Docker, base de données, authentification.
- CI distante (le PRD prévoit une « CI locale » : lancer les contrôles à la main suffit ici).
- Tests unitaires/E2E (outillage de test : tâches dédiées), hormis les tests du contrôle des messages de commit.
- Aucun `git push`.

## Format de commit à faire respecter (skill gitmoji)

```
<emoji> <type>(<scope>): <description>

<corps optionnel>

Refs: <id beads | none>
```

- Couples emoji/type autorisés : 🎉 init, ✨ feat, 🐛 fix, ♻️ refactor, 💄 ui, ✅ test, 📝 docs, 🗃️ db, 🔧 config, 🐳 docker, 🚀 deploy, 🔒 security, 🏗️ archi, ⬆️ deps, 🔥 remove, 🚧 wip.
- Première ligne : 72 caractères maximum, scope obligatoire, description non vide, sans point final.
- Trailer `Refs:` obligatoire (id beads, ou `none` hors tâche).
- Une ligne d'attribution `Co-Authored-By:` est tolérée **après** `Refs:`.

## Critères d'acceptation

**CA1 · Espaces de travail.** Given un clone neuf du dépôt, When j'installe les dépendances une fois à la racine, Then les six espaces (`apps/web`, `apps/api`, `packages/domain`, `packages/shared`, `packages/db`, `e2e`) sont tous reconnus comme espaces de travail (la commande de liste des espaces les affiche).

**CA2 · Typage strict.** Given une erreur de typage volontaire (ex. valeur implicitement `any`) dans un espace, When je lance la vérification des types à la racine, Then la commande échoue et indique le fichier fautif ; sans erreur, elle réussit pour tous les espaces.

**CA3 · Lint.** Given un fichier contenant une violation des règles de lint, When je lance la commande de lint à la racine, Then elle échoue en nommant la règle et la ligne ; sur du code conforme elle réussit.

**CA4 · Format.** Given un fichier mal formaté, When je lance la vérification du format, Then elle échoue ; When je lance la commande de correction, Then le fichier est reformaté et la vérification réussit.

**CA5 · Contrôle avant commit.** Given un fichier indexé qui viole le lint, When je lance `git commit`, Then le commit est refusé avec le détail de l'erreur et rien n'est enregistré.

**CA6 · Correction automatique du format.** Given un fichier indexé simplement mal formaté, When je lance `git commit`, Then le fichier est reformaté automatiquement et le commit passe.

**CA7 · Portée du contrôle.** Given plusieurs fichiers dans le dépôt dont un seul est indexé, When je commite, Then seuls les fichiers indexés sont contrôlés.

**CA8 · Commit bien formé accepté.** Given un message `🔧 config(web): ajouter la config du lint` suivi de `Refs: numee-rgv.2`, When je commite, Then le commit est accepté. Idem avec `Refs: none`, et avec `Co-Authored-By:` placé après `Refs:`.

**CA9 · Commit mal formé refusé.** Given un message invalide, When je lance `git commit`, Then le commit est refusé avec un message d'erreur en français indiquant la règle violée. Cas à couvrir, chacun étant un refus :
 a. sans emoji (`feat(web): ajouter x`) ;
 b. type inconnu (`✨ truc(web): ajouter x`) ;
 c. emoji qui ne correspond pas au type (`🐛 feat(web): ajouter x`) ;
 d. sans scope (`✨ feat: ajouter x`) ;
 e. description vide ;
 f. première ligne de plus de 72 caractères ;
 g. point final à la description ;
 h. trailer `Refs:` absent ou vide ;
 i. `Co-Authored-By:` placé avant `Refs:`.

**CA10 · Pas de contournement silencieux.** Given les contrôles installés, When un nouveau clone installe les dépendances, Then les contrôles avant commit et sur le message sont actifs sans manipulation manuelle supplémentaire.

**CA11 · Documentation.** Given le dépôt prêt, When Prysca lit le README (ou CLAUDE.md), Then les commandes de vérification (types, lint, format) et le format de commit y sont décrits en français.

## Cas limites et messages

- Commits de fusion (`Merge …`) et de rebase automatique (`fixup!`, `squash!`) : voir question Q2.
- Messages affichés en français, par exemple : « Le message de commit doit suivre le format gitmoji : `<emoji> <type>(<scope>): <description>` » et « Le trailer `Refs: <id>` est obligatoire (ou `Refs: none`) ».
- Le commit `🎉 init` initial existant n'est pas réécrit.

## Questions pour l'archi

- Choix des outils, versions, organisation des fichiers de configuration, nom des scripts, mécanisme de déclenchement des contrôles.
- Comment tester la règle de message (CA9) de façon automatisée.
- Stratégie pour l'emoji composé (♻️, 🗃️, 🏗️, ⬆️ avec ou sans sélecteur de variation).
- Coquilles minimales de chaque espace pour que CA1 et CA2 soient vérifiables.

## Questions ouvertes et hypothèses (15 décembre 2026)

- **Hypothèse H1** : le scope est obligatoire et libre (pas de liste fermée), le PRD citant « paquet ou écran » avec « … ».
- **Hypothèse H2** : l'attribution `Co-Authored-By:` est tolérée après `Refs:`.
- **Hypothèse H3** : l'emoji est obligatoire et doit correspondre au type.
- **Hypothèse H4** : pas de CI distante dans cette tâche.
- Q1 : une liste fermée de scopes est-elle souhaitée ? (défaut : non, scope libre)
- Q2 : les commits de fusion (`Merge …`) et `fixup!`/`squash!` sont-ils exemptés du format ? (défaut : oui, exemptés, car le gitflow impose des merges `--no-ff`)
- Q3 : les commits `🚧 wip` sont-ils acceptés sur toute branche ? (défaut : acceptés ; l'interdiction sur `develop` relève du gitflow, hors de cette tâche)
