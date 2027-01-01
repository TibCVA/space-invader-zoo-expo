# Les Comtes du Forez

> *Les Comtes du Forez — La Maison du Trésor*
>
> Jeu de stratégie fantasy médiévale au tour par tour, dans un Forez légendaire :
> Arconsat, Chabreloche, Le Lac, Cervières, Viscomtat, Noirétable, Vollore-Montagne,
> La Renaudie, Notre-Dame de l'Hermitage — et la Maison du Trésor.

## Démarrer

```bash
pnpm install
pnpm dev            # client (5173) + serveur (8080)
```

Client seul : `pnpm dev:client` · Serveur seul : `pnpm dev:server`

## Construire et lancer en production

```bash
pnpm build          # apps/client/dist + apps/server/dist
pnpm start          # sert le client et l'API sur $PORT (8080 par défaut)
```

## Contrôles qualité

```bash
pnpm typecheck      # TypeScript strict sur tous les paquets
pnpm test           # Vitest (moteur, contenu, carte, protocole)
pnpm e2e            # le jeu compilé, joué au clic : seul (ordinateur, téléphone), puis à trois en ligne
pnpm sim            # simulations d'équilibrage en masse
```

## Architecture

```
apps/
  client/     React 19 + Vite 8 + Three.js — carte, combats, cités, interface
  server/     Fastify 5 — sert le jeu, les sauvegardes et les parties en ligne
  worker/     simulations d'équilibrage hors ligne
packages/
  engine/     bibliothèque pure : état, commandes, événements, hash déterministe
  content/    données du jeu : créatures, héros, sorts, compétences, bâtiments…
  map/        génération des cartes du Forez depuis les ancrages géographiques
  bots/       intelligence artificielle
  protocol/   schémas Zod + sérialisation partagés client/serveur
  game/       assemble moteur, contenu, carte et bots
  ui/         portraits, icônes, jetons de style
  test-fixtures/ jeux d'essai partagés
```

Le moteur ne dépend ni du DOM, ni de React, ni du réseau. Une commande et un état
produisent une liste d'événements, un nouvel état et un hash. C'est ce qui permet
les tests, les rejeux, les bots et la vérification d'intégrité des sauvegardes.

À lire d'abord : [`AGENTS.md`](AGENTS.md) (les règles du dépôt), [`docs/32-REFONTE-3D.md`](docs/32-REFONTE-3D.md) (tout ce qui est en volume),
[`docs/37-DIX-BATIMENTS.md`](docs/37-DIX-BATIMENTS.md) et [`docs/38-LOUP-DES-BOIS-NOIRS.md`](docs/38-LOUP-DES-BOIS-NOIRS.md) (la refonte des volumes ; `?refonte=0` remontre les modèles d'origine),
[`docs/30-CLARTE-DE-LA-CARTE.md`](docs/30-CLARTE-DE-LA-CARTE.md) (la carte en service), [`docs/21-SECONDE-PASSE.md`](docs/21-SECONDE-PASSE.md) (demandes et preuves),
[`docs/SONS.md`](docs/SONS.md) (origine des bruitages). Les documents 25 à 32 décrivent le jeu d'aujourd'hui ; les plus anciens, `plan.md` compris, racontent les versions précédentes.

## Déploiement Railway

Le dépôt se déploie tel quel : `railway.json` sélectionne le `Dockerfile`, qui
construit le client et le serveur puis lance `node apps/server/dist/server.js`.

Variables attendues sur le service web :

| Variable | Rôle | Obligatoire |
|---|---|---|
| `PORT` | fourni par Railway | oui (automatique) |
| `DATABASE_URL` | PostgreSQL des sauvegardes ; sans elle le serveur bascule sur un stockage fichier | non |
| `SESSION_SECRET` | signature du cookie d'identité anonyme | recommandé |
| `NODE_ENV` | `production` | recommandé |

Aucun secret n'est lu depuis le dépôt. `RAILWAY_TOKEN` n'est utilisé que depuis
l'environnement du processus, jamais écrit dans un fichier.

```bash
RAILWAY_TOKEN=… tools/deployer.sh   # types, lint, tests, jeu joué au clic, puis envoi
```

Point de santé : `GET /health` · Diagnostic sans secret : `GET /api/diagnostic`.

## Licence et contenu

Créatures, sorts, héros, textes et dessins sont originaux : rien ne vient d'une œuvre existante.
Les sols (Poly Haven), les pièces de charpente et de pierre du MegaKit médiéval et les arbres de Quaternius, la musique et les bruitages (voir `docs/SONS.md`) sont des matières libres, sous licence CC0. Les lieux de la carte sont modelés par programme : `tools/lieux3d/LISEZMOI.md`.
