# Outils 3D

Ce qui fabrique les sols, les feuillages et les reliefs des peintures. Rien ici ne tourne en production ;
le jeu ne lit que les fichiers produits dans `apps/client/public/{img,tex}`.

| Script | Rôle |
|---|---|
| `sols.py` | assemble les sols (sources Poly Haven, CC0) en deux tableaux de textures |
| `feuillage.py` | peint l'atlas des arbres, herbes et fleurs |
| `decoupe.py` | détoure les créatures peintes de leurs planches |
| `reliefs.py` | estime la profondeur de chaque dessin (Depth Anything V2, Apache-2.0) et écrit `relief/<nom>.webp` ; pas pour `creatures` |
| `contours.py` | cerne pieds, sabots et serres pris dans la poussière peinte (SAM 2.1, Apache-2.0) ; sert à `tools/figures.py` |
| `profondeurs.py` | estime la profondeur des figures nettoyées ; sert à `tools/figures.py` |
| `masques.py` | masques d'incrustation des cités |
| `panoramas.py` | horizons des cités et des combats |

L'inférence est locale : aucun dessin ne sort de la machine. Les volumes, eux, viennent de `tools/creatures3d`, `tools/figures3d` et `tools/lieux3d`.
