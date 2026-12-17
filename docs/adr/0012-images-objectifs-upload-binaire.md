# ADR 0012 — Images d'objectifs : upload binaire brut, stockage disque, service authentifié

- **Statut** : proposé
- **Date** : 2026-12-17
- **Tâche** : numee-xt2.3

## Contexte

US-A2 : une image par objectif annuel (PRD §3, §8.4, §13 décision 6 : fichiers locaux, chemin en base). ADR 0011 §7 a livré la grammaire de chemin, `UPLOADS_DIR`, le volume `uploads` et le repository (`setImage` / `clearImage` ne touchent jamais le disque). Restent : réception du fichier, contrôle, écriture, remplacement, service de lecture, limite nginx. Contraintes : aucune confiance dans le client (nom, `Content-Type`), isolation par utilisatrice (PRD §8.3), pas de nouvelle dépendance sans nécessité (PRD §8.1), formats de la spec : JPEG, PNG, WebP, GIF, 5 Mo maximum.

## Décision

1. **Réception : corps binaire brut**, `PUT /annual-goals/:id/image` avec `Content-Type: image/jpeg|png|webp|gif`, un seul fichier, aucun autre champ. Un parser Fastify `parseAs: 'buffer'` est déclaré dans un **scope encapsulé** (modèle `routes/auth.ts`) avec `bodyLimit = 5 Mio` : Fastify refuse sur `Content-Length` puis compte en flux (413), sans charger plus que la limite. Aucune dépendance (`@fastify/multipart` écarté).
2. **Type réel par signature** (octets magiques) dans `packages/domain` (fonction pure `detectImageFormat`) : JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, GIF `GIF87a`/`GIF89a`, WebP `RIFF....WEBP`. Le `Content-Type` du client sert uniquement à aiguiller le parser ; la signature décide du format accepté, de l'extension stockée et du type servi. SVG, HTML et tout autre format : refus (415).
3. **Nom généré côté serveur** : `<userId>/<uuid>.<ext>` (`ext` ∈ `jpg|png|webp|gif`, déduite de la signature). Jamais de nom, d'extension ni de chemin venant du client. Chemin validé par `isSafeUploadRelativePath`, résolu par `resolveUploadPath`. Le nom change à chaque dépôt : pas de cache périmé après remplacement.
4. **Écriture atomique** : fichier temporaire caché dans le dossier cible (`.<uuid>.tmp`, mode `0o600`), `rename` vers le nom final, puis mise à jour en base. Ordre : écrire, **enregistrer en base**, **puis** supprimer l'ancien fichier (meilleur effort, échec journalisé sans PII, la requête réussit). Échec en base : le nouveau fichier est supprimé.
5. **Service : `GET /annual-goals/:id/image` authentifié** (cookie de session, même origine), propriété vérifiée par le repository **et** préfixe `<userId>/` du chemin stocké. Réponse en flux avec `Content-Type` fixé par l'extension stockée, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, max-age=31536000, immutable` (URL versionnée par le nom de fichier). Pas de `location /uploads` dans nginx : le volume n'est jamais exposé.
6. **Sortie JSON** : `imagePath` (chemin disque) n'est plus exposé ; remplacé par `imageUrl` (`/annual-goals/:id/image?v=<uuid>` ou `null`).
7. **nginx** : `client_max_body_size 6m` dans `location /api/` uniquement (5 Mio + marge d'en-têtes) ; la limite exacte et le message viennent de l'API.
8. Repository : `setImage` et `clearImage` renvoient `{ goal, previousPath }` lu sous `FOR UPDATE` dans la même transaction, pour supprimer exactement l'ancien fichier même en cas de dépôts concurrents.

## Alternatives écartées

- **`@fastify/multipart`** : dépendance supplémentaire et surface plus large (champs, noms, parties multiples) pour un seul fichier sans métadonnée. À reconsidérer si un envoi groupé apparaît.
- **URL statique publique non devinable** (nginx sert le volume) : image lisible sans session par quiconque a l'URL, contraire au cloisonnement par utilisatrice.
- **Image en base (`bytea`)** : contredit la décision 6 du PRD, alourdit sauvegardes et requêtes.
- **Se fier à `Content-Type` ou à l'extension** : falsifiables ; contournement trivial (HTML déguisé).
- **Redimensionner / ré-encoder côté serveur** (sharp) : dépendance native, hors périmètre v1 (pas de recadrage).

## Conséquences

- Aucune dépendance ni migration ; ADR 0011 §7 complété (les liens symboliques restent non résolus : seul le serveur écrit dans `uploads`).
- Un GIF animé ou une image à très grande dimension est accepté tel quel (limite : 5 Mio). Pas de contrôle de dimensions en v1.
- Le web doit envoyer un `Blob` brut avec un `Content-Type` image (helper dédié, délai de 60 s au lieu de 10 s).
- Un nginx qui répondrait 413 avant l'API (fichier > 6 Mio) renvoie du HTML : le client web traite tout 413 comme « image refusée ».
- **Dettes** : fichier orphelin possible si le processus s'arrête entre `rename` et la base (ou fichiers `.tmp`) ; purge des fichiers d'un compte supprimé ; sauvegarde du volume (numee-c9g.2) : beads de suivi.
