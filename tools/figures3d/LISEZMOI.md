# Les cavaliers en volume

Chaque héros est une peinture. Ici, on lui donne un corps : une forme en volume, calée sur sa peinture, qui la porte de tous côtés. Le jeu lit `apps/client/public/modeles/heros_<nom>.bin` et sa ligne dans `apps/client/src/rendu/cavaliers.json` ; `rendu/cavalier.ts` l'anime. Un héros sans modèle garde sa peinture.

| Fichier | Rôle |
| --- | --- |
| `relever.py` | la forme brute + la peinture → le modèle du jeu : calage, coque fermée, allègement, peinture reportée, pattes repérées |
| `voir.mjs` | photographie les cavaliers sous la lumière de la carte, à côté de leur peinture, sous plusieurs caps |

## Refaire ou ajouter un héros

1. **La forme brute.** Elle vient de TRELLIS.2 (Microsoft, licence MIT, poids ouverts), qui tourne sur cette machine sans carte graphique : une dizaine de minutes par héros. On n'en garde que la forme ; ses couleurs sont moins belles que nos peintures. Elle s'écrit dans un `.npz` à deux tableaux, `v` (points) et `f` (faces).
2. **La peinture** doit déjà être dans le jeu (`img/creatures/heros_<nom>.webp`, son relief, et sa ligne dans `anatomie.ts` par `tools/figures.py`).
3. `python tools/figures3d/relever.py heros_paul paul.vox.npz apps/client/public/img/creatures/heros_paul.webp apps/client/public/modeles/heros_paul.bin --vue apercu.png`
4. `node tools/figures3d/voir.mjs sortie.jpg heros_paul` (il faut `npx vite --port 5174` dans `apps/client`).

La ligne « ressemblance » dit à quel point les deux silhouettes se recouvrent : au-dessus de 0,8, le visage tombe sur le visage. La forme brute sort parfois tournée d'un quart de tour, ou de biais : `relever.py` essaie les quatre sens, puis remet l'échine dans l'axe de la marche.

Une forme peut être mauvaise d'emblée : tête de monture qui ne tient que par les rênes, sabot détaché (« forme en morceaux »), ressemblance sous 0,8. La recalculer avec une autre graine suffit d'ordinaire (Georges, Lise).

Regarder toujours la planche deux fois, en rouge puis avec `TEINTE='#2f62b8'` : une cape mal repérée ne se voit qu'aux couleurs d'un autre joueur.

## Comment la peinture couvre tout

- **Ce que le peintre voyait** la porte telle quelle.
- **Ce qui est mince** (cape, patte, lame) a l'envers de la même couleur que l'endroit.
- **L'autre flanc** reprend la peinture en miroir, de part et d'autre de l'échine.
- **Le reste** (dessus, poitrail) prend la couleur des points voisins, sans détail : c'est peu de surface.
- **Le visage** n'existe qu'une fois : autour de la tête, on ne reprend jamais la peinture en miroir.
- **Une tête peinte vers nous sur un volume qui regarde devant** montrerait un visage vide de face : la table `TETES` de `relever.py` dit où elle est peinte, de combien la tourner, sa taille et la couleur des cheveux (Lise, la Dame de la Vaure).
- **Une silhouette un peu différente** (lanterne plus haute, museau plus long) : pour les héros de la table `SOUPLES`, la peinture glisse doucement jusqu'à épouser le volume. La ligne « assoupli » dit le recouvrement avant et après.
- **Une lance tenue autrement** prendrait la couleur de la cape qu'elle croise : la table `HAMPES` dit où elle est sur la forme et sur la peinture (Brezonne).
- **Une robe noire** se zébrerait des reflets dorés du dessin : la table `SOMBRES` dit où prendre sa vraie couleur (la jument de Brezonne).
- **L'étoffe** se décide point par point, à la majorité : la couleur devinée d'une cape ne vient que de la cape, jamais de la main qui la touche. Les reflets pâles au milieu d'une cape en font partie.
- **Vers la gauche**, le jeu retourne le modèle comme dans un miroir (`Cavalier.orienter`) : on voit toujours le flanc que le peintre a peint.

Une peinture nouvelle demande donc un héros vu de trois quarts, entier, sans rien qui cache sa monture.
