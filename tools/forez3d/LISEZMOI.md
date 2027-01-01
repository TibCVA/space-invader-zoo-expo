# Atelier des cinq pilotes

Les recettes s’exécutent à la racine du dépôt avec Python 3, NumPy, SciPy et Pillow. Le jeu ne dépend d’aucun de ces outils. Générer dans un répertoire de travail et comparer au tirage publié avant de retenir une nouvelle version.

## Sources

Les mesures, proportions, galons et poses sont interprétés d’après les peintures du jeu, conservées telles quelles sous `apps/client/public/img/`. Aucune photo, aucune matière de banque d’images et aucun service d’inférence extérieur. Visages imaginaires. Les motifs monochromes, le tracé des sections, le placement des détails et les gestes de cette proposition sont originaux. Pour les lieux, les matières du jeu conservent leurs licences et leurs provenances dans [l’atelier des lieux](../lieux3d/LISEZMOI.md).

## Épreuves et pièces mobiles

```sh
python tools/forez3d/relief.py "$PWD/relief.glb"
python tools/forez3d/farges.py "$PWD/sections.glb"
```

Ces deux fichiers d’étude sont à garder hors du dépôt. Pour le relief, utiliser les coordonnées de texture du recto sur le dessin du soldat et laisser la couleur des sommets au verso (UV nuls). Les deux essais sont montrés à la même échelle, face, profil et dos, sous une lumière neutre. Le patron par pièces partage les matières des pilotes.

```sh
python tools/forez3d/encres.py
python tools/forez3d/farges.py
```

Ces commandes écrivent les tirages dans `apps/client/public/modeles/refonte/` uniquement. Une unité d’auteur vaut 0,01 unité locale. En jeu, la hauteur de toile règle l’échelle. Les os partent de la pose de repos. Les positions et l’ordre des articulations servent au calcul des deux segments de chaque jambe. Un seul maillage par figure. L’attribut personnalisé `_FINI` regroupe rugosité, métal, masque de livrée et lueur. Les couleurs sont linéaires. Les textures ne sont pas intégrées aux GLB. Le shader de la matière est dans `apps/client/src/rendu/refonte/atelier.ts`. La géométrie reste partagée entre les exemplaires, les transformations des os sont propres à chacun.

Le relief utilise la grille du dessin uniquement pour comparer les méthodes. Les volumes finaux sont construits indépendamment du contour de l’image, anneau par anneau, avec des coordonnées qui suivent les pièces sur les quatre côtés.
