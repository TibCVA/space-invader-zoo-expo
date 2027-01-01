# Pour tout agent qui travaille sur ce dépôt

**Le jeu** : « Les Comtes du Forez », stratégie tour par tour façon Heroes of Might and Magic 3, dans le navigateur, sur iPhone et PC. En ligne, avec de vraies parties en cours : https://auvergne-web-production.up.railway.app

**La branche** : tout est sur `claude/hmm-auvergne-game-uesdlz`. `main` contient un **autre jeu** (un seul `index.html`) : on n'en part pas, on n'y pousse pas, on n'y ouvre aucune demande de fusion. Chacun travaille sur sa propre branche, tirée de celle du jeu, sans push forcé.

## Ce qu'on ne fait jamais

- Supprimer, renommer ou écraser un fichier existant sans l'accord écrit du propriétaire. On ajoute à côté.
- Toucher à `packages/engine`, `content`, `map`, `game`, `bots`, `protocol` pour une question d'image : une partie en cours garde son état et sa carte, que le serveur vérifie par empreinte.
- « Mettre à jour » une empreinte pour faire passer un essai. S'il rougit, c'est le changement qui est faux.
- Mettre en ligne. C'est le propriétaire qui le demande.
- Écrire un secret, une photo, un nom de famille ou un visage de vraie personne : le dépôt est **public**. Les héros portent des prénoms de la famille ; leurs visages sont inventés.
- Ajouter une matière dont la licence n'est pas claire. Chaque source se note à côté de l'outil qui s'en sert.

## Commandes

```bash
pnpm install
pnpm dev:client                                   # le jeu seul, sur 5173
pnpm typecheck && npx eslint .                    # une quarantaine de secondes
npx vitest run apps/client --maxWorkers=3         # une demi-minute
pnpm build && pnpm e2e                            # le jeu compilé, joué au clic derrière le vrai serveur
```

Les images et `pnpm e2e` demandent un Chromium : `npx playwright install chromium`, une fois par machine. S'il est déjà installé ailleurs : `CHROMIUM=/chemin/vers/chrome`.

## À lire

`README.md`, puis [`docs/32-REFONTE-3D.md`](docs/32-REFONTE-3D.md) pour tout ce qui est en volume. Les documents 25 à 32 décrivent le jeu d'aujourd'hui.

**La refonte 3D est le jeu de tous depuis le 1er janvier 2027**, sur décision du propriétaire : bâtiments, cités, sièges, vaches et Loup des Bois Noirs. `?refonte=0` remontre les modèles d'origine, `?loup=0` le seul loup d'origine : les deux servent à comparer et à dépanner, et les fichiers d'origine restent indispensables (ils s'affichent d'abord, et prennent le relais si un volume neuf manque). Les documents 34 à 38 ont été écrits quand elle était encore facultative (`?refonte=1`). Elle est décrite par [`34-PROPOSITION-3D`](docs/34-PROPOSITION-3D.md), [`35-BATIMENTS-3D`](docs/35-BATIMENTS-3D.md), [`36-CORRECTIONS-BATIMENTS`](docs/36-CORRECTIONS-BATIMENTS.md), [`37-DIX-BATIMENTS`](docs/37-DIX-BATIMENTS.md) et [`38-LOUP-DES-BOIS-NOIRS`](docs/38-LOUP-DES-BOIS-NOIRS.md). Les autres personnages gardent leur modèle d'origine : le propriétaire a refusé l'Arbalétrier et arrêté ces essais. L'autre document 36 est le classement.

 Les documents 24 et 28 sont d'anciennes commandes de dessins, déjà livrées : **ne pas les exécuter**, elles ne servent plus que de modèle pour le ton des invites d'images. Les documents 00 à 11, 90 et `PASSATION-CODEX.md` décrivent l'ancienne version 2D (PixiJS, dossiers `art/`, `battle/`, `town/`) : n'en garder que l'intention, la palette et la lumière.

Le propriétaire ne programme pas : lui répondre en français, court, avec des images.
