# Le Loup des Bois Noirs

Dans une partie locale, ajouter `?qualite=moyen&refonte=1&loup=1#/siege` à l’adresse du jeu. Avec `?qualite=moyen&refonte=1#/siege`, les bâtiments et les vaches gardent leur variante et les troupes leur apparence habituelle. Seul le Loup des Bois Noirs de rang III (`ermitage_t3`) répond à `loup=1` et seulement si `refonte=1` est présent. Aucune option ne se conserve dans une sauvegarde.

## Le regard et la silhouette

Les deux colonnes montrent les modèles du jeu dans son atelier Three.js, en qualité haute, sous le même éclairage. Le premier angle tient compte de la pose privilégiée du dessin d’origine. Pour présenter aussi sa face, son profil et son dos, j’ai fait tourner tout son support au-delà de la rotation permise en combat. Le cadrage s’adapte à chaque pose pour que l’on voie les quatre pattes. Il ne permet pas de comparer les tailles en jeu.

![Trois quarts, face et profil](reference/refonte-3d/loup/silhouette.jpg)

À trois quarts, je préfère encore la lumière du dessin initial sur la nuque. De face, l’étude plisse les paupières sous deux arcades noires. Les oreilles sont rejetées en arrière. Dans la gueule, les deux canines du haut passent devant celles du bas. La commissure suit les deux mâchoires.

## Les appuis et la morsure

![Dos, course et morsure](reference/refonte-3d/loup/allures.jpg)

Les arrêts sur image correspondent à 0,49 seconde de course et à 34 % de l’assaut, juste avant que la mâchoire se referme. Le coup est enregistré à 42 % de l’assaut. Les 21 os de la première étude animent les quatre pattes, le cou, les oreilles, la gueule et la queue. Les mèches suivent les articulations de la peau à leur racine.

[Voir les deux gestes au ralenti](reference/refonte-3d/loup/gestes.mp4) · La séquence dure 3,5 secondes à demi-vitesse. Les images du film sont synchronisées, à dix images par seconde et à cadrage fixe par plan et par modèle.

## Au téléphone

![Miniatures de jour et de nuit](reference/refonte-3d/loup/miniatures.jpg)

Dans l’atelier en qualité moyenne, les loups font environ 60 points de haut. Les vues de jour viennent d’une fenêtre de 390 × 844 points, celles de nuit de la même fenêtre à l’horizontale. Les paires ont la même heure et le même éclairage. De nuit, l’œil se lit bien. Les oreilles se confondent encore avec la nuque. La vue de trois quarts garde davantage de contraste sur le dos du loup actuel.

## Fabrication

Le fichier `tools/forez3d/bois_noirs.py` reprend les coupes de `bois.py` et produit un volume distinct, `bois-noirs.glb`. Pour le régénérer depuis la racine, utiliser `python tools/forez3d/bois_noirs.py` avec NumPy et SciPy. L’unique peinture est la gouache du jeu `img/creatures/ermitage_t3.webp`. Aucun emprunt extérieur. Le matériau de `pelage.ts` ajoute des traits dans le sens du poil. Les traits les plus fins s’effacent quand la caméra recule. Les mèches qui dessinent la silhouette sont en volume.

Le jeu charge le lecteur de modèles à la première rencontre du loup avec les deux options. Le fichier ne contient ni image intégrée ni extension de compression. Une erreur de lecture déclenche un avertissement et un retour au modèle actuel. En cas de panne persistante de la gouache commune, les deux versions sont privées de la même image.

## Coût

Le volume pèse 1 231 124 octets. Un loup comprend 23 100 triangles, contre 10 304 pour le modèle actuel en qualité haute et 3 518 en qualité moyenne. Avec une passe pour le corps et une pour son ombre, cela donne deux appels et 46 200 triangles. Quatorze exemplaires représenteraient 28 appels et 646 800 triangles, hors terrain, interface et effets.

Les exemplaires partagent la même texture de 640 × 640 pixels, soit 2,18 Mo avec les niveaux de détail. Quatorze peintures distinctes de ce format occuperaient 30,58 Mo. La cadence sur iPhone reste à mesurer sur l’appareil.

### Mesure avant et après

Relevés avec [mesurer.mjs](../tools/refonte3d/mesurer.mjs) en qualité moyenne, sur deux parties locales de même graine avec les bâtiments validés. La première utilise `refonte=1`, la seconde `refonte=1&loup=1`. Chromium simule un écran de 393 × 852 points, densité 3. Comme pour les [dix bâtiments](37-DIX-BATIMENTS.md), les compteurs WebGL relèvent les commandes et les allocations sans produire les pixels. Les images du comparatif sont rendues séparément.

| Vue | Appels | Triangles | Textures en Mo | Géométrie en Mo |
|---|---:|---:|---:|---:|
| Départ | 135 → 136 | 472 763 → 474 755 | 209 → 208 | 46 → 46 |
| Carte découverte, recul 15 | 480 → 473 | 1 964 465 → 2 025 243 | 213 → 211 | 49 → 50 |
| Carte découverte, recul 34 | 870 → 861 | 3 672 050 → 3 848 483 | 215 → 214 | 51 → 51 |
| Cité | 24 → 24 | 44 247 → 44 247 | 250 → 250 | 51 → 53 |
| Bataille à quatorze troupes | 152 → 152 | 460 948 → 500 112 | 273 → 273 | 57 → 63 |

Le combat contient un seul loup. Les **39 164 triangles supplémentaires** correspondent exactement à deux passages de la différence entre les deux maillages. Les textures restent au même niveau à la précision du compteur. Les petites différences de la carte dépendent aussi de ce qui est visible et chargé à l’instant de la mesure. La géométrie représente tous les tampons encore présents après la carte, la cité et le combat.

### La version légère

Ajoutée le 1er janvier 2027, quand la refonte est devenue le jeu de tous. `bois-noirs-leger.bin` (38 Ko) est une liste de faces vers les points du modèle complet : 6 340 au lieu de 23 100. Les yeux restent entiers, une mèche sur deux disparaît, le corps garde sa silhouette. L'ombre l'utilise toujours, l'image tant que le loup fait moins de 320 points de haut. Si ce fichier manque, le loup complet sert partout. Il se refait par `node tools/forez3d/alleger-loup.mjs`. Les mesures ci-dessus datent d'avant.

### Siège sur le serveur compilé

Dans Chromium en 390 × 844 points, le premier tour de siège sur le serveur local compilé a donné **190 appels** dans les deux cas, **749 681 puis 788 845 triangles**, et 141 Mo de textures dans les deux cas. Le serveur a répondu sans erreur de console pendant les deux parties. La requête du fichier `bois-noirs.glb` est apparue seulement avec la double option. Au premier tour, le rempart cache le loup. Ces chiffres vérifient son chargement et son coût. Les planches de l’atelier permettent de juger sa posture.

## Vérifier les bâtiments en jeu

Après `pnpm build`, lancer `node tools/refonte3d/e2e-batiments.mjs`. Ce parcours supplémentaire est indépendant de `pnpm e2e`. Il ouvre le jeu compilé à l’adresse `/?qualite=moyen&refonte=1#/nouvelle-partie` avec un serveur local en mémoire. Aucun compte réel ni aucune sauvegarde des joueurs ne sont utilisés.

Le parcours démarre la grande carte de Paul, graine 7, dans un écran simulé de 390 × 844 points. Il vérifie que les onze modèles attendus sont présents en scène, que leurs nombres de sommets et d’indices correspondent aux nouveaux fichiers et que le chargement des autres pièces demandées n’a pas basculé sur un modèle de secours. Les nombres vérifient quel maillage a été monté. Ils ne jugent ni sa couleur ni la qualité de sa silhouette.

Sur cette machine, `SANS_PIXELS=1` permet d’alléger le travail de Chromium. Ce contrôle lance toujours la partie et la construction de la scène, sans calculer la couleur de chaque pixel. Le parcours a relevé 48 volumes, dont les dix nouvelles sculptures et l’oratoire. Un second parcours avec une réponse HTTP 404 simulée sur `sculptures/mine.bin` a bien échoué en signalant le retour à l’ancienne mine.
