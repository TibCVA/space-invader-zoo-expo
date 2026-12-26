# Outils 3D

Tout ce qui fabrique les volumes et les matières du jeu. Rien ici ne tourne en production ;
le jeu ne lit que les fichiers produits dans `apps/client/public/{modeles,tex}`.

| Script | Rôle |
|---|---|
| `sols.py` | assemble les sols (sources Poly Haven, CC0) en deux tableaux de textures |
| `feuillage.py` | peint l'atlas des arbres, herbes et fleurs |
| `modeles/decoupe.py` | détoure les créatures peintes de leurs planches |
| `modeles/gen.py` | dessin → volume, avec TRELLIS.2 (Microsoft, licence MIT) porté sur processeur |
| `modeles/fini.py` | volume → modèle de jeu : enveloppe, élagage, décimation, dépliage, cuisson, GLB |
| `modeles/usine.py` | enchaîne les deux précédents sur `liste.txt`, reprend où elle s'est arrêtée |
| `modeles/voir.mjs` | planche de contrôle à quatre vues |

Les poids de TRELLIS.2-4B et son dépôt ne sont pas archivés ici : les placer dans `w/` et `T2/`
à côté des scripts. L'inférence est locale, aucun dessin ne sort de la machine.
