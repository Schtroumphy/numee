# ADR 0013 — Préférence de vue des objectifs : localStorage borné à un module

- **Statut** : proposé
- **Date** : 2026-12-17
- **Tâche** : numee-xt2.4

## Contexte

US-A1 : toggle « Vision board » / « Liste », choix conservé après rechargement (CA4). Le PRD ne précise pas où. Deux contraintes se heurtent : (1) PRD §8.3 et décision 10 d'ADR 0008 : aucune donnée d'authentification dans le stockage du navigateur, vérifiée par un scan (`color-scan-auth.test.ts`) qui interdit toute occurrence de `localStorage` dans `apps/web/src` ; (2) une préférence d'affichage n'est pas une donnée métier et ne justifie ni table ni route (spec : « mémorisé par utilisatrice sur l'appareil »).

## Décision

1. La préférence est stockée dans `localStorage`, clé `numee.goals.view.<userId>`, valeur `board` | `list` (toute autre valeur est ignorée, repli `board`). Le `userId` vient de la session (`useSession`) : deux comptes sur le même navigateur ne partagent pas le choix.
2. Tout l'accès est confiné à un seul module, `apps/web/src/lib/view-preference.ts` (lecture/écriture dans `try/catch`, repli silencieux si le stockage est indisponible ou plein). Aucun composant n'appelle `localStorage`.
3. Le scan d'ADR 0008 garde son intention (pas de jeton, pas de session, pas de cookie) : `localStorage` est autorisé **uniquement** dans ce module, par une liste blanche d'un seul fichier dans le test, et un test vérifie que ce module n'écrit qu'une clé préfixée `numee.goals.view.` avec une valeur de l'énumération. `sessionStorage`, `document.cookie` et `indexedDB` restent interdits partout.

## Alternatives écartées

- **Préférence côté serveur** (colonne ou table `user_preferences`) : migration, route, schéma Zod et test d'isolation pour un réglage cosmétique ; hors périmètre (« web uniquement »). À reconsidérer si d'autres préférences apparaissent ou si la synchronisation entre appareils devient un besoin.
- **État React seul / paramètre d'URL** : ne survit pas au rechargement (CA4) ou pollue l'URL.
- **Contourner le scan** (accès indirect via `window['local'+...]`) : malhonnête, écarté.

## Conséquences

- La préférence est locale à l'appareil et au navigateur ; un autre appareil retrouve le vision board par défaut.
- Aucune donnée sensible n'est stockée ; la déconnexion ne l'efface pas (réglage d'affichage), ce que le module documente.
- Une règle de scan est assouplie de façon étroite et testée ; toute nouvelle occurrence de `localStorage` hors du module fait échouer le scan.
