# Refaire les objets en 3D : ce qu'il faut savoir

Relevé le 1ᵉʳ janvier 2027 dans le code et par la mesure. Les images sont dans [`reference/refonte-3d/`](reference/refonte-3d/).

## 1. Ce qui est en volume aujourd'hui

| Famille | Nombre | Comment c'est fait | Triangles |
| --- | --- | --- | --- |
| Créatures | 51 : Granit, Ermitage et Fades (`_t1` à `_t7`, et `_up`), plus 9 bêtes `bete_*` | une forme sculptée sur la peinture, **une seule peinture projetée de face**, 10 à 46 os, gestes écrits en code | 10 000 à 12 000, et une version légère d'environ 4 000 |
| Héros à cheval | 29, `heros_*` | une forme tirée de la peinture, projetée de face et en miroir, **sans os** | 12 000 |
| Lieux, cités, monuments, obstacles, petits riens | 208, `batis.json` | assemblés par des programmes Python, seize matières répétées communes à tous | 60 à 28 000 |
| Arbres, herbes, sols, eau | en code | troncs en tubes, feuillage en cartes, trois finesses | 30 à 1 200 par arbre |
| Murs de siège | en code | boîtes et cylindres, trois états (intact, fendu, brèche) | – |
| **Écran de la cité** | 3 cités, 37 à 39 ouvrages chacune | **tout est peint** : un tableau déplié par sa profondeur, des dessins posés dedans. Seuls les soldats sont en volume | – |

Aucune figure n'a de carte de normales, de rugosité ni de métal. Les textures des figures font 640 pixels.

## 2. Ce qui nous sépare d'un grand jeu

Du plus grave au moins grave.

1. **Les créatures sont des façades** (`creatures-de-dos.jpg`). De face, superbes. De profil, une lame rayée ; de dos, la même face en miroir. Le jeu le cache : elles ne tournent que d'une quarantaine de degrés (`PENCHE_VERS`, `PENCHE_LOIN`, `creature.ts`).
2. **Au téléphone, l'ennemi est en haut et tout le monde regarde sur le côté** (`bataille-telephone.jpg`), pour la même raison.
3. **La peau se déchire en mouvement** (`creatures-gestes.jpg`) : membres, capes et armes sont soudés par la peinture. Toile tendue entre les sabots, trous au moment du coup, corps à terre méconnaissables.
4. **Les héros n'ont pas de squelette** (`heros-galop.jpg`) : sabots étirés, cavalier figé, un seul petit mouvement pour tous les gestes. Leur dos et leur second flanc sont devinés (`heros-de-pres.jpg`).
5. **Tout brille pareil** : fer, cuir, fourrure et pierre ont la même rugosité, et la lumière est déjà peinte dans la couleur. Elle contredit donc le soleil et la nuit.
6. **Les lieux sont plus pauvres que leur peinture** (`lieux.jpg`) : arêtes droites, mousse et lierre perdus. Comparer le temple peint et le nôtre.
7. **Au milieu de la partie, les trois cités se ressemblent** (`cites.jpg`) : même plan, mêmes tours, seule la couleur du toit change.
8. **La cité qu'on visite ne ressemble pas à celle de la carte** : deux architectures.
9. **Des répétitions** : trois tours jumelles au siège, falaises en bandes étirées, vaches en boîtes.

## 3. Ce qui fait le jeu, et doit survivre

- **La peinture à l'encre et à la gouache** : trait sombre teinté, liseré doré, détail dense. `public/img/creatures/` et `public/img/carte/` restent la référence de ressemblance.
- **Une idée forte et un peu drôle par figure** : un gnome sur un lapin, une mineuse sur une taupe, une lavandière de nuit.
- **Des silhouettes reconnues en petit.** Au téléphone, une créature en bataille fait 50 à 115 points de haut.
- **Le Forez** : granit, ardoise bleue, bardeaux verts, cuivre et champignons violets, sel, mines et sources.
- **Un toit, un clan** : ardoise bleue au Granit, vert à l'Ermitage, cuivre aux Fades.
- **Des proportions de maquette** : bâtiments trapus, portes trop grandes, faîtages tordus.
- **La lumière** : soleil chaud, ombres froides, fenêtres qui luisent la nuit.
- **Ni photoréalisme, ni dessin animé, ni plastique lisse.** La palette est dans `01-ART-BIBLE.md`, § 2.

Le langage de la carte ne change pas non plus (`30-CLARTE-DE-LA-CARTE.md`) : anneaux, pastilles, drapeaux et couleurs des joueurs.

## 4. Où brancher un objet neuf

L'ancien reste en place et sert de repli. Le neuf ne se montre qu'avec un réglage d'adresse, éteint par défaut.

### Une créature ou un héros

Tout passe par deux fonctions, `Creature.creer` (`rendu/creature.ts`) et `Cavalier.creer` (`rendu/cavalier.ts`). Le neuf est une classe de plus qui remplit `Troupe` ou `Personnage` (`rendu/figurine.ts`). Une ligne en tête de chacune suffit à l'aiguiller ; s'il n'arrive pas, on continue vers l'ancien.

- `jouer(geste, surImpact)` rythme la bataille : `surImpact` à l'instant de `DUREES` (`figurine.ts`), et la promesse se résout toujours, même interrompue. Gestes : assaut, tir, coup, mort, sort, joie, releve.
- `touche`, `pieds`, `portee`, `cime`, `devant`, `rayon` servent au clic, aux ombres, à la distance des coups et aux étiquettes. Une valeur fausse ne lève aucune erreur.
- Un mort reste à terre toute la bataille, et une bataille reprise le montre déjà couché (`tombera`, `gisant`, `gesir`).
- `livree(couleur)` : la couleur du joueur, sur la cape et le tapis. Prévoir un masque.
- 1 unité = 1 case de la carte. L'avant du monde est +z ; l'avant d'une ancienne créature est +x tourné vers nous, celui d'un ancien héros +x. `hauteur` mesure la **toile**, pas le corps, qui en occupe de 34 à 91 %.
- Inscrire le cache des formes avec `guetter()` (`rendu/modeles.ts`), pour que le rideau de chargement l'attende.
- Les noms d'os de `creatures.json` commandent nos gestes : un squelette Blender ou Mixamo doit venir avec ses propres clips.

### Un lieu de la carte

Trois portes, selon l'endroit :

- `exemplaire()` (`rendu/modeles.ts`) sert les lieux posés sur la carte ;
- `fondre()` (`carte/chantier.ts`) sert les cités et, en bataille, les lieux d'alentour, la cité derrière le rempart et le lointain ;
- les monuments et les obstacles appellent `batisse()` (`rendu/batisse.ts`) directement.

Mètres, y vers le haut, façade vers +z, centré, posé à zéro, échelle uniforme, **un seul maillage**, une matière ou deux au plus.

- La fiche donne `boite` (elle fixe l'échelle : une bannière qui dépasse rétrécit tout), `portes`, `fumees`, `mobiles`. Poser cette fiche dans `userData.bati`, le nom sur la racine.
- `vetir()` (`rendu/batisse.ts`) remplace la matière de tout maillage qui porte `userData.bati`, **dès la pose**, puis à chaque changement de maître ou d'état. Sans précaution, le neuf perd ses matières aussitôt : lui faire épargner le neuf, et y traduire les deux états, endormi et couleur du maître.
- `foyers` : 64 modèles disent où sont leurs feux, rien ne les lit encore.

### Une cité sur la carte

`carte/cites.ts` choisit les pièces d'après ce qui est bâti, `fondre()` (`carte/chantier.ts`) les réunit en un seul maillage. Toutes partagent origine, échelle et tracé : la palissade (`-enceinte-1`) est remplacée par le rempart (`-2`), puis les tours, la citadelle et le château (`-3` à `-5`) s'ajoutent. Rien ne dépasse de l'emprise : `cites.test.ts` le vérifie, mais seulement pour les modèles de `batis.json`. Un modèle neuf doit avoir son propre essai.

**Une cité ne passe jamais par `exemplaire()`.** `fondre()` ne lit que nos `.bin` et ne connaît qu'une matière. Une pièce neuve, avec ses textures, se branche donc là :

- la retirer des `volumes` à fondre, puis l'ajouter en enfant du maillage rendu, avec la même place (`x`, `z`), la même rotation (`r`) et la même échelle (`k`) ;
- garder ses portes dans `userData.bati` ;
- le maillage garde le nom `cite` : `chantier.ts` l'enlève et le libère par ce nom. Rendre aussi la mémoire de l'enfant ;
- quand la palissade devient rempart, `fondre()` ne reçoit que cette pièce : donner sa boîte au maillage, sinon la montée du chantier part à l'infini.

Le mur du siège (`#/siege`) est **un autre objet**, en code, dans `combat/murs.ts` : changer l'un ne change pas l'autre.

### L'écran de la cité

`SceneCite.dresser()` (`cite/scene.ts`) pose les ouvrages ; une classe qui étend `Ouvrage`, comme `Courtine` (`cite/courtine.ts`), peut y mettre un volume. Il faudra un éclairage propre : là, le ciel qui éclaire les matières est vide et les ombres sont coupées. 26 ouvrages ont déjà un volume du même nom (15 au Granit, 15 à l'Ermitage, 6 aux Fades, dont 5 communs), que cet écran ignore.

### Partout

Toute matière passe par `habiller()` (`rendu/communs.ts`), qui garde `normalMap`, rugosité et métal de Three.js et ajoute terres inconnues, nuit, neige, nuages et feux. Sans lui, l'objet se voit à travers le brouillard.

## 5. Ce qui marche ici et casse en ligne

Le vrai serveur envoie une politique de sécurité que Vite n'envoie pas (`apps/server/src/server.ts`). Essayé dans Chromium : **WebAssembly, les ouvriers `blob:` et la relecture d'une adresse `blob:` sont refusés**. Donc Draco, KTX2 et Meshopt ne marchent pas en ligne. Un `.glb` qui embarque ses textures arrive, lui, mais **nu et sans erreur** : le repli vers l'ancien ne se déclenche pas.

Après chaque chargement, vérifier que les matières ont leurs textures. Borner aussi chaque chargement par un délai : un ouvrier refusé laisse parfois une promesse en suspens, et cela a déjà figé le jeu une fois.

- **Sans rien ouvrir** : géométrie sans ces compressions, textures WebP en fichiers à part, du même site. Ou notre propre format `.bin`, qui marche partout.
- **En ouvrant la politique** : c'est une décision du propriétaire, à proposer avec ses raisons.

Le cache est tenu par l'adresse : ranger les fichiers neufs sous `apps/client/public/modeles/` et écrire leur chemin en dur dans le code, pas dans un JSON. Un `.bin` est toujours annoncé comme compressé (`static.ts`) : préférer `.glb`. Une image neuve va dans `public/img/` ou à côté du modèle. L'empreinte est celle du dossier entier : chaque ajout sous `public/modeles/` fait retélécharger tous les modèles aux joueurs. Grouper les ajouts.

## 6. Ce que coûte l'image aujourd'hui

Mesuré à la taille d'un iPhone, ombres et effets compris. Aucune machine d'ici n'a de carte graphique : ces chiffres disent la charge, **pas la fluidité**, qui ne se juge que sur un vrai téléphone.

| | Appels de dessin | Triangles | Textures en mémoire |
| --- | --- | --- | --- |
| Carte, jour 1, « moyen » | 139 | 0,47 M | 195 Mo |
| Carte découverte, vue large, « moyen » | 891 | 3,4 M | 198 Mo |
| Écran de la cité, jour 1, « moyen » | 24 | 0,04 M | 232 Mo |
| Bataille, 7 contre 7, « moyen » | 152 | 0,45 M | 256 Mo |
| Carte, jour 1, « haut » | 173 | 0,69 M | 413 Mo |
| Carte découverte, vue large, « haut » | 911 | 3,6 M | 422 Mo |
| Écran de la cité, jour 1, « haut » | 24 | 0,10 M | 457 Mo |
| Bataille, 7 contre 7, « haut » | 174 | 0,61 M | 495 Mo |

Ce sont les chiffres de `tools/refonte3d/mesurer.mjs`, qui rejoue toujours la même partie : ils se retrouvent à peu de chose près.

« Haut » est donné d'office aux iPhone récents, « moyen » aux autres (`rendu/qualite.ts`). Du menu à la carte, le téléphone télécharge 21,5 Mo en « moyen » et 28 Mo en « haut ».

**Le danger est la mémoire des textures**, pas les triangles : rien n'y est compressé. Une texture de 1024 avec ses étages pèse 5,6 Mo ; trois par créature et quatorze troupes font 235 Mo de plus. Un iPhone à court de mémoire recharge la page.

Plafonds de départ pour le neuf, à discuter mesure à l'appui : bataille à 200 appels et 0,9 M de triangles ; mémoire des textures pas plus haute qu'aujourd'hui ; 6 Mo de plus à télécharger.

## 7. Regarder et mesurer

Dans un premier terminal, `pnpm dev:client --port 5174`. Puis, à la racine :

```bash
node tools/figures3d/voir.mjs sortie.jpg --site 30 heros_paul heros_agathe       # un héros, sa peinture, cinq caps
node tools/creatures3d/voir.mjs sortie.jpg --site 16 --cote 560 granit_t3        # une créature et ses gestes
node tools/refonte3d/tourner.mjs sortie.jpg granit_t3 ermitage_t3                # ce que le jeu cache : le vrai dos
node tools/lieux3d/voir.mjs sortie.jpg temple auberge                            # un lieu, jour et nuit
node tools/lieux3d/voir.mjs sortie.jpg --villes granit ermitage fades            # les cités, étape par étape
node tools/refonte3d/jeu.mjs tel dossier champ                                   # une vraie bataille au téléphone (ou pc)
node tools/refonte3d/mesurer.mjs moyen                                           # appels, triangles, mémoire
```

- **Comparer l'ancien et le neuf** : la refonte est le jeu par défaut. `SUFFIXE='refonte=0'` devant la commande remontre l'ancien, `SUFFIXE='loup=0'` le seul loup d'origine, pour tous ces outils.
- **Toujours la même partie** : `jeu.mjs` et `mesurer.mjs` la rejouent à l'identique, avec Paul. `HEROS=agathe CLAN=ermitage` en change.
- **La nuit** : `NUIT=1` pour `jeu.mjs`, `--heure 1` pour `creatures3d/voir.mjs`, `--nuit` avec `--villes` pour les cités.
- **Un geste, un cap** : `--vues '[["tir",90,"tir",0.42],["dos",180,null,0.6]]'` avec `creatures3d/voir.mjs`. `tourner.mjs` ne force que l'ancien modèle ; un modèle neuf tourne par son cap.
- **Les vues de `jeu.mjs`** : `carte`, `pres`, `revele`, `champ`, `cite`, `siege`. `pres` ne marche qu'avec `carte`, `revele` ou `champ`. Le siège réunit `granit_t3` et `ermitage_t3` : c'est le meilleur endroit pour les comparer.
- **À la main** : `http://127.0.0.1:5174/?qualite=haut#/siege`. Sans `qualite=haut`, une machine sans carte graphique montre la qualité la plus basse.
- Un seul message 404 pendant une photo est normal : c'est l'icône de l'onglet.

`pnpm e2e` joue le jeu compilé derrière le vrai serveur, mais en qualité légère et sans entrer en bataille ni en cité : il ne remplace pas ces images.

## 8. Pièges

- **Une peinture ne se retire pas quand son volume arrive.** Elle est à la fois la texture de l'ancien modèle, la vignette de l'interface, la zone de clic, le contour et le repli.
- **Les pannes sont muettes** : un modèle qui n'arrive pas est remplacé par l'ancien, sans un mot. Écrire dans la console ce qui est vraiment affiché.
- **`creatures.json`, `cavaliers.json` et `batis.json` sont produits par nos outils** et vérifiés par les essais : inscrire le neuf dans un registre à part.
- **La géométrie et les matières sont partagées** entre tous les exemplaires. Un `SkinnedMesh` se clone avec `SkeletonUtils.clone`.
- **La caméra de bataille change au téléphone tenu droit** : tout contrôler en 390 × 844, en 844 × 390 et sur PC, de jour et de nuit, aux couleurs de deux joueurs.
- **Ne pas lancer `tools/build_asset_manifest.mjs`** : il efface la moitié du manifeste. Un modèle n'a pas à y figurer.
- **Rien de lourd dans le dépôt** : ni `.blend`, ni `.fbx`, ni texture 4K. Il pèse déjà 180 Mo, et son historique garde tout.
- **Les sept demeures des Fades n'ont pas de volume.** Aucune carte ne les pose encore.

## 9. Comment c'est fabriqué

`tools/creatures3d/`, `tools/figures3d/` et `tools/lieux3d/` ont chacun leur `LISEZMOI.md`. Sources déjà employées : Quaternius et Poly Haven (CC0), TRELLIS.2 pour des formes brutes (MIT), Depth Anything V2 et SAM 2.1 (Apache-2.0).

TRELLIS.2 a tourné ici sans carte graphique, mais son installation n'est pas dans le dépôt : à refaire depuis le projet d'origine. Il rate les visages et les longs corps lovés. Modules Python de nos outils : `pip install numpy scipy scikit-image pillow numba fast-simplification`.
