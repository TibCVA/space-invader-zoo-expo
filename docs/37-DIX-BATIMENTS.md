# Dix bâtiments sur les chemins du Forez

À gauche, la variante [validée après les corrections](36-CORRECTIONS-BATIMENTS.md), au commit `5ab7d85`. À droite, les dix sculptures. Dans les deux cas, `?refonte=1` est actif. Le jeu habituel conserve ses modèles.

Chaque planche commence par des extraits de la carte à la même heure, dans une partie locale en qualité moyenne. Le téléphone est simulé dans Chromium en 390 × 844 points. Les vues rapprochées dessous sont faites dans l’atelier Three.js du jeu, en qualité haute. La caméra garde la même pose et la même distance dans chaque paire.

![La façade de l’auberge et le moulin à eau](reference/refonte-3d/dix/1.webp)

![Le repaire et la tour du péage](reference/refonte-3d/dix/2.webp)

![La source de l’Ermitage et la fontaine](reference/refonte-3d/dix/3.webp)

![La grange aux grumes et la mine de fer](reference/refonte-3d/dix/4.webp)

![La filature et la halle du sel](reference/refonte-3d/dix/5.webp)

## Comment les dix ont été choisis

J’ai compté les bâtiments visitables décrits dans [l’inventaire](35-BATIMENTS-3D.md) sur 16 grandes cartes et 16 cartes de soirée, avec les graines 1 à 16 dans les deux formats. Le relevé porte sur les deux niveaux du monde. Il retient le premier modèle de chaque lieu, une fois par site. Il laisse de côté les ensembles de ville et de bourg, les objets de décor, les carrières à ciel ouvert, les roulottes, le terrain d’exercice et l’oratoire déjà refait.

Ces dix modèles occupent **4 216 des 6 620 sites** du relevé, soit **63,7 %**. C’est une estimation de ce que l’on rencontre, fondée sur les cartes générées. Aucune partie des joueurs n’a été consultée. Un lieu de départ peut rester plus longtemps à l’écran qu’un site enfoui.

| Bâtiment | Grande carte | Soirée | Total | Triangles avant | Triangles après | Fichier |
|---|---:|---:|---:|---:|---:|---:|
| Repaire des routiers | 822 | 16 | 838 | 14 609 | 12 353 | 191 ko |
| Tour du péage | 419 | 96 | 515 | 9 482 | 18 676 | 110 ko |
| Auberge | 416 | 80 | 496 | 26 730 | 22 931 | 159 ko |
| Source de l’Ermitage | 310 | 64 | 374 | 8 933 | 18 525 | 152 ko |
| Grange aux grumes | 275 | 96 | 371 | 8 997 | 13 083 | 96 ko |
| Fontaine aux rubans | 304 | 48 | 352 | 15 406 | 18 261 | 289 ko |
| Mine de fer | 304 | 48 | 352 | 10 816 | 18 354 | 326 ko |
| Atelier du Fil d’or | 266 | 48 | 314 | 15 100 | 18 662 | 112 ko |
| Moulin | 256 | 48 | 304 | 9 258 | 15 223 | 190 ko |
| Halle du sel | 252 | 48 | 300 | 10 754 | 18 676 | 109 ko |

Le modèle appelé `banque` représente le repaire au coffre. La tour sert de péage pour les écus, la grange fournit le bois et la source de l’Ermitage produit l’essence. Les nombres de triangles concernent le corps de chaque bâtiment. La roue animée du moulin ajoute 2 702 triangles dans les deux versions.

## Ce qui change sur la carte

Le nouvel atelier taille un volume entier par lieu. Les pans de toiture, les façades, les fondations et les revers appartiennent au même maillage. Les points de visite, les foyers, la fumée, les stocks, les drapeaux et l’axe du moulin utilisent toujours les fiches du jeu. Seule la roue reste indépendante. Le shader de l’eau vive anime les vasques et le bief sans texture de plus.

Pour vérifier le profil, `profils.py` projette les deux géométries sur la même grille. Il fait le tour de chaque bâtiment par pas de 45°, avec une plongée de 42° et 60 points pour la plus grande dimension de la fiche. En regroupant ces vues, **17 à 25 %** des points couverts par au moins une version ne sont occupés que dans l’une des deux. Ce calcul compare la forme brute, feuillages inclus. Il ignore les couleurs, l’éclairage et le terrain. L’atelier du Fil d’or est celui dont le contour change le moins. Son grand rouet se lit surtout de face.

## Poids et fonctionnement

Les dix fichiers pèsent ensemble **1 734 541 octets**. Ils prennent la place de 119 760 octets de compléments dans les requêtes de la variante, soit **1,61 Mo de plus** si tous les types sont demandés. L’ensemble des fichiers de bâtiments actifs de la refonte représente **2,48 Mo** en plus du jeu habituel. Les mêmes planches de matières et de relief servent à tous les lieux. Il n’y a aucun nouveau matériau externe, aucun appel de dessin supplémentaire par bâtiment, aucune modification des cartes ou des règles.

La première pose reste progressive. À l’arrivée d’une sculpture, la géométrie déjà affichée cède sa place en conservant son échelle et son matériau. En cas d’échec, le bâtiment habituel reste visible et la console prévient une fois pour la visite. Chaque fichier d’origine et chaque complément de la première version reste dans le dépôt.

## Les vaches des prés

![Les deux attitudes des Ferrandaises, au pré et dans l’atelier](reference/refonte-3d/dix/vaches.webp)

Les vaches ont été reprises après les dix bâtiments. La scène du pré conserve donc le nouveau repaire des deux côtés. La Ferrandaise garde sa robe pie rouge et blanche. Les taches suivent le volume des flancs. La tête a un mufle, des oreilles, deux taches autour des yeux et des cornes en lyre. Le jarret arrière, le genou avant et le sabot fendu changent le dessin des pattes.

Deux poses fixes sont réparties par case. Environ 36 % des vaches lèvent la tête, les autres broutent. Sur le bord du combat, elles broutent. Les deux fichiers pèsent ensemble **43 095 octets**. Chaque vache passe de 292 à 3 372 triangles, soit 3 080 de plus par bête visible. La fusion garde un seul appel de dessin par tuile. La robe est peinte sur les sommets, sans nouvelle texture. Le premier volume et les deux nouveaux utilisent le même repère. Le modèle historique reste le secours des deux poses.

Le fichier [vaches.test.ts](../apps/client/src/rendu/refonte/vaches.test.ts) vérifie les deux poses, l’absence d’effet sans option, le chargement tardif dans un pré et au bord du combat, le retour en cas de fichier absent et la libération des géométries abandonnées.

## Ce que coûte une partie

Relevés avec [mesurer.mjs](../tools/refonte3d/mesurer.mjs) en qualité moyenne, avec la variante activée des deux côtés. Chaque colonne donne les valeurs avant puis après. Le relevé compte les commandes et les allocations WebGL dans Chromium, en 393 × 852 points avec une densité de 3. Pour ménager le rendu logiciel, le navigateur de mesure limite la cadence entre les relevés et désactive la production des pixels. Les images présentées ici ont été rendues séparément. La fluidité, la mémoire totale sur iPhone et la durée réelle des chargements restent à vérifier sur appareil.

| Vue | Appels | Triangles | Textures en Mo | Géométrie en Mo |
|---|---:|---:|---:|---:|
| Départ | 136 → 135 | 474 181 → 472 763 | 211 → 209 | 42 → 46 |
| Carte découverte, recul 15 | 473 → 474 | 1 801 776 → 1 917 554 | 212 → 211 | 45 → 49 |
| Carte découverte, recul 34 | 849 → 859 | 3 336 555 → 3 605 968 | 213 → 213 | 46 → 50 |
| Cité | 24 → 24 | 44 247 → 44 247 | 249 → 249 | 47 → 51 |
| Bataille à quatorze troupes | 152 → 152 | 455 155 → 460 948 | 272 → 272 | 52 → 56 |

Sur la carte au recul 34, le nombre de triangles augmente de 8,1 % et le compteur relève dix appels de plus. Chaque bâtiment reste un seul maillage, hormis les pièces mobiles. Les objets effectivement visibles et les chargements au moment du relevé peuvent varier. La bataille reste sous les plafonds de 200 appels et de 900 000 triangles. La mesure ne permet pas d’isoler un troupeau, dont le coût par bête est indiqué plus haut.

Les dix bâtiments ont été contrôlés sur une même grande carte locale, en portrait et en paysage. Le contrôle vérifie le nombre de triangles réellement dessiné pour chaque bâtiment, la caméra et l’heure. Les vues de face, de dos, de haut et de nuit sont des vues de l’atelier. La carte est dégagée pour rejoindre les sites, sans modifier les parties en ligne.

Dans les captures de la copie de référence, le serveur de développement n’a pas servi certaines polices. La police de remplacement peut changer le texte des menus. Les appels de sauvegarde en ligne étaient indisponibles pendant les prises de vue locales. Ni la géométrie ni l’éclairage des modèles ne dépendent de ces réponses.

Après compilation, le siège a aussi été ouvert dans Chromium à l’adresse locale `http://127.0.0.1:8080/?qualite=moyen&refonte=1#/siege`. Le contrôle a d’abord attendu un bouton de placement alors que le premier round avait déjà commencé. Une fois le premier round reconnu, les douze fichiers de la variante ont été chargés avec succès. La console n’a signalé aucune erreur ni aucun repli. Quatre des dix nouvelles sculptures étaient demandées dans ce siège, la grange, la tour, la mine et l’auberge.

Les vérifications TypeScript, ESLint et la compilation passent. Les deux premiers passages de Vitest ont dépassé le délai de deux suites pendant les rendus logiciels. Une fois les prises de vue du jeu terminées, les **799 tests du client** ont réussi sans changer les tests existants ni leurs délais.

## Reproduire le relevé et les volumes

Depuis la racine, avec les bibliothèques déjà utilisées par l’atelier des lieux. La première commande recompte les cartes. Les cinq suivantes reconstruisent uniquement les dix fichiers de `apps/client/public/modeles/refonte/sculptures/`. La suivante compare les deux géométries. La dernière produit les deux Ferrandaises.

```bash
node tools/forez3d/frequence-batiments.mjs 16
python tools/forez3d/repaire.py
python tools/forez3d/peage.py
python tools/forez3d/charpentes.py
python tools/forez3d/rocailles.py
python tools/forez3d/metiers.py
python tools/forez3d/profils.py
python tools/forez3d/ferrandaise.py
```

Sculptures originales réalisées à partir des peintures et des matières du jeu, avec les outils de `tools/lieux3d`. Aucune bibliothèque ajoutée. Les héros, les troupes et les murs de siège restent inchangés. Le Loup attend la validation de cette étape.
