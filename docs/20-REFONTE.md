# Refonte : audit, décisions, état

## Verdict sur l'ancienne version

| Élément | Verdict | Pourquoi |
|---|---|---|
| Moteur de règles (`packages/engine`) | gardé, repris | déterministe, testé ; bilans, sorts, grammaire et butins corrigés |
| Contenu (`packages/content`) | gardé, enrichi | créatures, héros et textes solides |
| Ordinateur (`packages/bots`) | gardé | bat le niveau « Promenade » sans tricher |
| Serveur, protocole | gardés | parties asynchrones et reprise fiables |
| Ancien affichage de la carte (2D) | jeté, refait | plat, flou sur grand écran, déplacements instantanés |
| Ancien écran de combat | jeté, refait | illisible, trop rapide |
| Ancienne cité | jetée, refaite | bâtiments flottants, noms superposés |
| Toute l'interface | jetée, refaite | trop d'écrans, trop de clics |
| Dessins peints | gardés | c'est la signature du jeu ; ils ont reçu du volume |

## Ce qui est en 3D, exactement

- **La carte** : vrai relief, vraies forêts, eau, brume, ombres, heures du jour, saisons du ciel.
- **Le combat** : arène en 3D taillée dans le terrain où l'on se bat, avec cinq sites (pré, lande, forêt, roche, lac) :
  vallée ou versant, rochers, pins, muret, étendards, crêtes et brume au loin ; murs, tours et portes en volume.
  Explosions et éclairs éclairent vraiment le sol et les troupes.
- **Créatures, héros, bâtiments de la carte** : dessins peints soulevés en relief à partir d'une carte de
  profondeur, éclairés, animés, et tournés vers le joueur. Ce ne sont pas des modèles sculptés à 360 degrés.
- **La cité** : peinture dépliée en volume, caméra mobile, ouvrages en relief posés dedans.

La conversion automatique de chaque dessin en modèle complet a été essayée puis abandonnée : résultat moins
beau que la peinture, et beaucoup plus lourd à afficher sur un téléphone.

## Budget technique

| | Léger | Moyen | Haut | Somptueux |
|---|---|---|---|---|
| Cible | vieux PC, petite batterie | iPhone, portable | carte graphique correcte | carte graphique dédiée |
| Définition | adaptative | adaptative | jusqu'à 2 pixels par point | pleine |

Le jeu mesure sa cadence et ajuste la définition tout seul. Le réglage reste modifiable dans les options.

## Matières tierces

Sols : Poly Haven (CC0). Rochers et pins des batailles : kit nature de Quaternius (CC0), rangés par `tools/decor-bataille.py`. Profondeur : Depth Anything V2 Small (Apache-2.0), en local. Moteur : Three.js (MIT).
Aucun dessin du projet n'est envoyé à un service extérieur.

## Suite

Les demandes de la seconde passe sont suivies dans `docs/21-SECONDE-PASSE.md`.
