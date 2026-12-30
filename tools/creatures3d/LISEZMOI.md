# Les créatures en volume

Chaque créature est une peinture. Ici, on lui donne un corps et des os : une forme en volume qui épouse le contour de la peinture et la porte, et un squelette posé à la main sur le dessin. Le jeu lit `apps/client/public/modeles/<nom>.bin` et sa ligne dans `apps/client/src/rendu/creatures.json`. Une créature sans modèle garde sa peinture animée (`rendu/figurine.ts`) : on peut donc en ajouter une à la fois.

| Fichier | Rôle |
| --- | --- |
| `squelettes.py` | où sont les articulations de chaque créature sur sa peinture, et quels os elles relient |
| `sculpter.py` | la forme, sculptée trait par trait sur la peinture : la voie normale |
| `monter.py` | la forme brute + la peinture + le squelette → le modèle du jeu |
| `voir.mjs` | photographie une créature à côté de sa peinture, sous plusieurs caps et dans plusieurs gestes |
| `rendu/squelette.ts` | les os : tourner, tendre un pied ou une main vers un but, laisser traîner une queue ou une cape |
| `rendu/mouvements.ts` | les gestes, écrits comme des partitions : repos, marche, trot, galop, vol, coups, tirs, sort, coup reçu, joie, mort |
| `rendu/bestiaire.ts` | le caractère de chacune : son coup, son tir, son allure, son poids |
| `rendu/creature.ts` | l'image : la peau qui suit les os, la peinture, la livrée, l'ombre |

## Refaire ou ajouter une créature

1. **La peinture** doit déjà être dans le jeu, avec son relief (`tools/figures.py`).
2. **Le squelette** : ajouter sa fiche dans `squelettes.py`. Un point s'écrit `[u, v, rayon]`, en parts de la toile, l'origine en haut à gauche ; un quatrième nombre l'éloigne de nous. `bipede`, `quadrupede`, `cavalier`, `rampant` et `oiseau` connaissent les os habituels ; on n'ajoute que ce qui est à elle (arme, cape, bois, lanterne).
3. **La forme** : ajouter ses traits dans `sculpter.py` (voir plus bas), puis `python tools/creatures3d/sculpter.py granit_t1 coques/`.
4. `python tools/creatures3d/monter.py monter granit_t1 coques/ --vue apercu.png`.
5. `node tools/creatures3d/voir.mjs sortie.jpg granit_t1` (il faut `npx vite --port 5174` dans `apps/client`).

Le nom d'un os décide de sa vie. Finissant par `!` dans la fiche, il est raide : une arme, des bois, une hampe. `queue…`, `cape…`, `voile…`, `pan…`, `basque…`, `jupe…`, `meche…`, `barbe…`, `corde…`, `ruban…`, `flamme…`, `lanterne…`, `cloche…`, `pendant…` traînent et se balancent tout seuls (`SOUPLES` dans `creature.ts`). `pied_*` et `main_*` se posent où on leur dit.

## Comment la peinture tient sur le volume

- **Vue comme le peintre l'a vue, la créature est son dessin.** Chaque point du volume sait où il est sur la peinture.
- **La dentelle** : de petits carreaux ajoutent ce qu'aucun volume ne rend (cordes, barbes, flammes, effilochures) et portent le trait d'encre du tour. Ils suivent les mêmes os.
- **Les voiles** : une aile est trop mince pour un volume. Elle est découpée dans la peinture et tendue sur une surface courbe qui suit la forme calculée. `voiles=(…)`, dans la fiche, dit quels os en portent ; par défaut les deux ailes et les capes, `voiles=[]` pour aucune. Une cape garde son volume là où le corps la cache.
- **Un corps creux est rempli**, et une hampe pliée en profondeur est remise droite : `coque` et `monter` le font seuls.
- **Une robe est d'un seul tissu** : une fiche qui donne `botte_d` et `botte_g` (là où la botte sort de l'ourlet) et les pans `jupe_ar1` à `3`, `jupe1` à `3`, `jupe_av1` à `3` tient sa robe à la taille ; chaque pan fait la moitié du chemin de la jambe qui est dessous, et seules les bottes tiennent aux jambes.
- **Une peau trop tendue se rompt** : entre deux membres qui s'écartent, elle disparaît au lieu de filer comme une toile d'araignée.
- **L'autre côté** prend la couleur des points voisins du même membre, jamais celle d'à côté.
- **Vers la gauche**, le jeu retourne la créature comme dans un miroir : on voit toujours le flanc que le peintre a peint.
- **Petite à l'écran, ou dans son ombre**, elle se contente d'un quart de ses faces.

## Ce qu'il faut regarder

L'aperçu de `monter.py` colorie chaque morceau selon l'os qui le tient : une main de la couleur de la hanche, et le geste déchirera l'image. Une voile n'y compte pas comme recouvrement : le chiffre d'un ailé est donc plus bas. Regarder ensuite la marche, l'élan et la chute dans `voir.mjs`, puis une fois avec `--teinte '#2f62b8'`.

## Sculpter

On suit le corps sur la peinture, trait par trait : `[(u, v, rayon, z), …]`, `z` vers nous. `traits` donne la chair, `lames` ce qui est mince (capes, plumes, rubans). Une dizaine de secondes, et la créature est exactement son dessin. L'essentiel se déduit de la fiche :

- `GENS` : qui se tient debout. Le tronc, la tête, les bras et les jambes viennent des articulations ; on ajoute la coiffe, le visage, les plis de la robe, les mains ouvertes. De trois quarts vers la droite, son côté droit est le plus près de nous (`large`).
- `BETES` : à quatre pattes, montée, ailée. `pente` dit de combien l'avant vient vers nous.
- `TRAITS` : un corps qui n'est ni l'un ni l'autre (la vouivre lovée).

`plus` y met des os de la fiche tels quels (une arme, des bois), `z` et `r` corrigent la place et la grosseur d'un point.

Ce qui dépasse seul de la silhouette (une antenne, le bout d'une cape, une boucle de queue) se tient mieux d'une pièce, avec un os en `!`. Une aile épaisse et musclée garde son volume avec `chair=('aile_d',)` dans sa fiche.

## La forme devinée

Avant de sculpter, les premières formes venaient de TRELLIS.2 (Microsoft, licence MIT, poids ouverts), qui tourne sur cette machine sans carte graphique, un quart d'heure par créature. On n'en garde que la forme, dans un `.npz` à deux tableaux, `v` (points) et `f` (faces) ; `monter.py coque granit_t1 granit_t1.vox.npz coques/` la nettoie. Elle se trompe sur les longs corps lovés et les visages.
