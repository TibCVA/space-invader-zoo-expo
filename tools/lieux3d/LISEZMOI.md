# L'atelier des lieux en volume

Chaque lieu de la carte est un petit programme Python qui assemble des pièces (murs, toits, tours, rochers, feuillages, eau) puis calcule l'ombre des creux, la crasse et la mousse. Le jeu lit le résultat : un `.bin` par modèle dans `apps/client/public/modeles/`, une ligne par modèle dans `apps/client/src/rendu/batis.json`. **Dès qu'un nom figure dans `batis.json`, le jeu montre le volume à la place de la peinture** ; les vignettes de l'interface restent peintes.

| Fichier | Rôle |
| --- | --- |
| `matieres.py` | fabrique les seize matières (`matieres-*.webp`, `reliefs-*.webp`) |
| `atelier.py` | l'établi : la classe `Ouvrage`, ses primitives et sa finition |
| `exemples.py`, … | les lieux eux-mêmes, une fonction par modèle |
| `lieux_cites.py` | les cités, pièce par pièce : la cour, les maisons, les hôtels de ville, les cinq couches de l'enceinte et le donjon de chaque camp |
| `lieux_fades.py` | la cité des Fades, pièce par pièce comme les deux autres : granit sombre, cuivre, cascade et champignons |
| `monuments.py` | les douze monuments des pays, un par région : `carte/monuments.ts` leur trouve une place où personne ne marche |
| `signes.py` | les petits riens semés au bord des chemins (moutons, gerbes, ruches), 500 triangles au plus : `carte/signes.ts` les sème, `carte/pays.ts` dit où |
| `dessous.py` | le Pays d'En-Bas : la descente, la remontée, les cristaux, les champignons, les lieux et les monuments de grotte ; leurs vignettes (`carte/descente.webp`, `carte/remontee.webp`) sortent de `window.detourer` dans l'atelier |
| `obstacles.py` | ce qui barre une case en bataille (muret, ruches, tonneaux, barque…), trente-six modèles : une case fait 2,40 m, l'obstacle la remplit sans en sortir ; `combat/champs.ts` dit quel pays prend quoi |
| `voir.mjs` | photographie des modèles sous la vraie lumière du jeu, à côté de la peinture d'origine |

```bash
python tools/lieux3d/exemples.py auberge            # Python avec numpy et embreex
npx vite --port 5174                                # dans apps/client
node tools/lieux3d/voir.mjs sortie.jpg auberge source      # vue de jeu, deux vues de près, la nuit
node tools/lieux3d/voir.mjs sortie.jpg --detail auberge    # six angles
node tools/lieux3d/voir.mjs sortie.jpg --villes fades granit      # une cité entière en six étapes, --nuit pour la nuit
```

## Règles de style

- **La peinture fait foi** pour la silhouette, les couleurs et l'histoire racontée : on doit reconnaître le lieu au premier regard, sur un iPhone, vu de haut (environ 50°). Les joueurs voient d'abord les toits et les dessus.
- **Trapu et lisible** : portes, fenêtres, enseignes, marches et accessoires plus grands que nature (une porte fait la moitié d'un étage), toits de 35 à 45° au plus pour ne pas cacher la façade, peu de détails mais francs. Rien de fin comme un fil.
- **Vivant** : rien n'est droit ni répété. Un faîtage qui ploie, des pierres de tailles inégales, un accessoire de travers, de la mousse, un buisson au pied des murs. Chaque lieu a une chose qu'on remarque et qui fait sourire ou rêver.
- **Posé au sol** : un parvis (`dalles`), des rochers ou des buissons cassent la ligne entre le mur et l'herbe. Les murs descendent un peu sous zéro si le terrain penche.
- **La façade regarde +z**, l'ouvrage est centré sur l'origine, et l'empreinte reste à peu près carrée : la carte met tout à l'échelle de la plus grande dimension au sol.
- **La nuit** : au moins une fenêtre ou une lanterne qui luit dans les lieux habités.
- **Couleurs du pays** : granit gris-blond, ardoise et lauze grises au Granit (bannières rouges `0xA52330`, or), bardeaux verts moussus et eaux turquoise à l'Ermitage, tuile rouge en accent seulement.
- **Ce qu'on visite est ciselé** : les noms rangés dans `CISELES` (`atelier.py`) reçoivent ardoises, tuiles et bardeaux posés un à un, pierres en saillie, rondeurs lissées, roches taillées à pans francs et arêtes usées, sans une ligne de plus dans la recette ; leur budget est multiplié par quatre. Le décor, les cités et les monuments gardent la facture simple.
- **Budget** : 7 000 triangles pour un lieu, 14 000 pour une capitale, 2 000 pour un objet ramassé ou un rocher. `biseau=0` sur les petites pièces en économise les trois quarts.

## Les cités

Une cité de la carte n'est pas un modèle : `apps/client/src/carte/cites.ts` la compose d'après ce qui est bâti, puis `carte/chantier.ts` fond le tout en un seul maillage. Toutes les pièces de `lieux_cites.py` partagent donc la même échelle (en mètres), la même origine et le même tracé (`TRACE`, la porte devant).

- `<camp>-enceinte-1` (palissade) **se remplace** par `-2` (rempart) ; `-3` (tours), `-4` (citadelle) et `-5` (château) **s'ajoutent** par-dessus. Une couche ne redessine jamais la précédente.
- `<camp>-donjon` est à part : la carte le pose à l'angle du fond, l'écran de siège derrière les lignes.
- Les ouvrages communs (`cite-*`, `hotel-ville-*`) sont peints aux couleurs du Granit ; l'Ermitage les verdit au moment de les fondre.
- Rien ne dépasse l'emprise de la ville ni ne s'approche de la porte où le héros s'arrête (`cites.test.ts`), et la capitale entière tient sous 40 000 triangles.

Dans l'écran de la cité, les murs sont peints : `tools/enceintes.py` découpe leurs pans, leurs bastions et leurs donjons dans nos propres peintures.

## Sources

Pièces de maison : *Medieval Village MegaKit* de Quaternius (CC0). Textures : le même kit, son *Ultimate Stylized Nature* (CC0) et Poly Haven (CC0).
