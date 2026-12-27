# L'atelier des lieux en volume

Chaque lieu de la carte est un petit programme Python qui assemble des pièces (murs, toits, tours, rochers, feuillages, eau) puis calcule l'ombre des creux, la crasse et la mousse. Le jeu lit le résultat : un `.bin` par modèle dans `apps/client/public/modeles/`, une ligne par modèle dans `apps/client/src/rendu/batis.json`. **Dès qu'un nom figure dans `batis.json`, le jeu montre le volume à la place de la peinture** ; les vignettes de l'interface restent peintes.

| Fichier | Rôle |
| --- | --- |
| `matieres.py` | fabrique les seize matières (`matieres-*.webp`, `reliefs-*.webp`) |
| `atelier.py` | l'établi : la classe `Ouvrage`, ses primitives et sa finition |
| `exemples.py`, … | les lieux eux-mêmes, une fonction par modèle |
| `voir.mjs` | photographie des modèles sous la vraie lumière du jeu, à côté de la peinture d'origine |

```bash
python tools/lieux3d/exemples.py auberge            # Python avec numpy et bpy (mathutils)
npx vite --port 5174                                # dans apps/client
node tools/lieux3d/voir.mjs sortie.jpg auberge source      # vue de jeu, deux vues de près, la nuit
node tools/lieux3d/voir.mjs sortie.jpg --detail auberge    # six angles
```

## Règles de style

- **La peinture fait foi** pour la silhouette, les couleurs et l'histoire racontée : on doit reconnaître le lieu au premier regard, sur un iPhone, vu de haut (environ 50°). Les joueurs voient d'abord les toits et les dessus.
- **Trapu et lisible** : portes, fenêtres, enseignes, marches et accessoires plus grands que nature (une porte fait la moitié d'un étage), toits de 35 à 45° au plus pour ne pas cacher la façade, peu de détails mais francs. Rien de fin comme un fil.
- **Vivant** : rien n'est droit ni répété. Un faîtage qui ploie, des pierres de tailles inégales, un accessoire de travers, de la mousse, un buisson au pied des murs. Chaque lieu a une chose qu'on remarque et qui fait sourire ou rêver.
- **Posé au sol** : un parvis (`dalles`), des rochers ou des buissons cassent la ligne entre le mur et l'herbe. Les murs descendent un peu sous zéro si le terrain penche.
- **La façade regarde +z**, l'ouvrage est centré sur l'origine, et l'empreinte reste à peu près carrée : la carte met tout à l'échelle de la plus grande dimension au sol.
- **La nuit** : au moins une fenêtre ou une lanterne qui luit dans les lieux habités.
- **Couleurs du pays** : granit gris-blond, ardoise et lauze grises au Granit (bannières rouges `0xA52330`, or), bardeaux verts moussus et eaux turquoise à l'Ermitage, tuile rouge en accent seulement.
- **Budget** : 7 000 triangles pour un lieu, 14 000 pour une capitale, 2 000 pour un objet ramassé ou un rocher. `biseau=0` sur les petites pièces en économise les trois quarts.

## Sources

Pièces de maison : *Medieval Village MegaKit* de Quaternius (CC0). Textures : le même kit, son *Ultimate Stylized Nature* (CC0) et Poly Haven (CC0).
