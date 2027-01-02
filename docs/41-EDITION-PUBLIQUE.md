# 41. Lords of Forez, l'édition publique

« Lords of Forez » est la démo anglaise, gratuite et ouverte à tous, du jeu de la famille. Un inconnu clique sur « Play », prend une ville en dix minutes, puis joue une partie courte, seul ou avec des amis.

**Un seul code, deux jeux.** `EDITION=publique` au moment de construire donne Lords of Forez. Sans cette variable, on obtient le jeu de la famille, en français et complet ; il reçoit aussi les corrections faites au code commun. Les deux sites ne partagent ni adresse, ni base, ni jeton.

## Ce que la démo contient

| | La démo | Gardé pour la version complète |
|---|---|---|
| Parties | le siège d'ouverture, la leçon, la partie courte (35 jours) | la grande guerre, sa carte, le pays d'en bas |
| Clans | Châtellenie, Ermitage | les Fades |
| Ordinateur | Promenade, Chevalier | Baron, Comte |
| En ligne | tables de 2 ou 3 | tables de 4 et 5 |

Ce choix est écrit à un seul endroit pour l'écran (`apps/client/src/edition/index.ts`) et un seul pour le serveur (`apps/server/src/edition/index.ts`), qui refuse ce que l'écran cache.

Le nom n'est jamais exigé. On le propose au classement, à la fin d'une partie et à la table en ligne.

## L'anglais

Les sources restent en français. `tools/edition/greffons.mjs` remplace les phrases pendant la construction, à partir des dictionnaires de `tools/edition/en/`.

- **Changer une phrase du jeu** : la modifier en français, puis ajouter sa traduction. S'il en manque une, la construction s'arrête et la nomme. `node tools/edition/extraire.mjs --manque` en donne la liste.
- **Une traduction propre à un fichier** s'écrit `"combat.tsx::la phrase"`.
- **Un changement de grammaire ou de code** va dans `en/retouches.mjs` : un remplacement exact, trouvé une seule fois, sinon la construction s'arrête.
- **Un texte que seul le public voit** s'écrit directement en anglais dans `apps/client/src/edition/` ou `apps/server/src/edition/`.
- Le vocabulaire est fixé par `en/GLOSSAIRE.md`.
- Les images propres au public sont dans `apps/client/public-publique/`, au même chemin que celles qu'elles remplacent.

> **Une fois le site public ouvert**, ne plus changer la traduction d'un nom de lieu ni d'une phrase du journal de bataille sans nouvelle version de carte ou de règles : ces textes entrent dans l'empreinte des parties en cours, que le serveur vérifie.

## Construire et contrôler

```bash
tools/edition/construire.sh /tmp/lords          # une minute et demie
node tools/edition/controler.mjs /tmp/lords     # aucun prénom de la famille, aucun français, aucune image de la maison
node tools/edition/verifier.mjs                 # la traduction ne change que les mots
node tools/edition/jumelles.mjs                 # la même partie en français et en anglais : aucun écart
node tools/edition/parcours.mjs /tmp/lords siege    # puis siege --pc, partie, table
```

`parcours.mjs` joue la démo compilée derrière son vrai serveur, comme un inconnu : sans nom, sans cookie avant la première partie, sans appel hors du site.

Pour la voir : `PORT=8090 CLIENT_DIST=/tmp/lords/client STORAGE_MEMORY=1 node /tmp/lords/serveur/server.js`.

## Mettre en ligne

Seulement quand le propriétaire le demande. Il faut un **projet Railway séparé**, avec sa propre base Postgres et son propre jeton.

| Variable du service | Ce que c'est |
|---|---|
| `EDITION` | `publique` ; le Dockerfile la lit à la construction |
| `SESSION_SECRET` | `openssl rand -hex 32` ; sans elle, le service refuse de démarrer |
| `DATABASE_URL` | la base du même projet ; sans elle, le service refuse de démarrer |
| `MESURES_CLEF` | 20 signes au moins ; ouvre `/mesures` et le diagnostic |
| `EDITEUR_MODE`, `EDITEUR_COURRIEL`, `HEBERGEUR_ADRESSE` | les mentions légales ; pour un professionnel, aussi `EDITEUR_NOM`, `EDITEUR_ADRESSE`, `EDITEUR_NUMERO` |
| `BASE_MAX_MO` | facultatif : au-delà, le site n'enregistre plus (4000 par défaut). C'est le poids de ce que la base contient, pesé chaque minute ; le disque en prend davantage : prévoir un volume au moins double |
| `CADRES` | facultatif : les sites qui peuvent montrer la démo dans leur page, séparés par une espace (`https://itch.io https://*.itch.zone`). Sans elle, aucun. Dans un tel cadre, « Play with friends » ouvre notre adresse à part, car le navigateur y retient notre cookie |

```bash
RAILWAY_TOKEN=… SERVICE_PUBLIC=… ADRESSE_PUBLIQUE=https://… tools/deployer-publique.sh
```

Le script refuse l'adresse de la famille, vérifie les variables sans en montrer la valeur, rejoue tous les contrôles ci-dessus, envoie, attend que le site annonce ce commit, puis l'éprouve (`tools/fumee-publique.mjs` : pages, base, une table jouée, limites).

**itch.io** refuse plus de 1 000 fichiers, et le jeu en compte 1 750 : on n'y dépose que `tools/edition/vitrine.html`, qui montre notre site dans la page. Essayé dans un cadre : l'accueil, le siège, et l'ouverture à part de « Play with friends ».

## Faire vivre le site

- **Combien de monde ?** `https://…/mesures`, avec n'importe quel nom et `MESURES_CLEF` pour mot de passe. Des compteurs par jour, sans cookie ni identifiant : arrivées, sièges lancés et finis, parties, retours, provenance, réponses à « la version complète vous intéresse ? ».
- **Sauvegarder** : activer la sauvegarde quotidienne de Railway, et garder une copie ailleurs avant chaque mise en ligne :
  `DATABASE_URL=… CLEF_SAUVEGARDE=… node tools/sauver.mjs sauver <dossier>`. La copie est chiffrée ; sans la clef, elle est perdue. `restaurer <fichier>` n'écrit que dans une base vide.
- **Ménage** : `apps/server/src/edition/menage.ts` efface chaque jour ce que la page « Privacy » promet d'effacer. Changer une durée, c'est changer la page.
- **Protections** (`edition/limites.ts`, essayées dans `service.test.ts`) : par adresse et par heure, un nombre de requêtes, de visiteurs nouveaux, de tables créées, d'octets envoyés et de codes de partie ratés ; une sauvegarde fabriquée est refusée avant d'être calculée ; on ne prend pas la place d'un joueur présent ; filtre des noms (`edition/noms.ts`) ; plafond de la base.
- Ces limites lisent l'adresse du visiteur dans `X-Real-IP`, que l'hébergeur doit écrire lui-même. Le contrôle après la mise en ligne envoie de fausses adresses et exige d'être arrêté quand même : s'il échoue là-dessus, ne rien annoncer.

## Ce qui attend le propriétaire

Le nom de domaine, le projet Railway public et son jeton, l'adresse de contact à afficher, et la façon dont il signe le site (`EDITEUR_MODE`).

Répondu le 2 janvier 2027 : les prénoms de l'édition publique lui conviennent ; les portraits de Mimi et Lilette viennent de vraies photos, donc jamais ici (Babette et Zélie les remplacent) ; la démo va sur un projet Railway à part.
