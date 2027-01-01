# Plan de la V3

Écrit le 28 décembre 2026, après la mise en ligne de la V2.5. Il s'appuie sur cinq examens du jeu en ligne (image, art,
jouabilité, richesse, plaisir), relus par deux contradicteurs qui ont refait les mesures. Les chiffres viennent du code,
de parties simulées ou de photos. Aucun ne vient encore d'un vrai iPhone.

## Où on en est, au 29 décembre 2026

Les étapes 0 à 5 sont faites et réunies. Tout ce qui change une règle ne vaut que pour les parties neuves (`regles: 2`) :
la même partie en règles 1, jouée 40 jours par la V2.5 puis par la V3, donne le même état à chaque début de tour.

| Critère | Mesure | Tenu |
|---|---|---|
| 20 % ± 4 par maison, 100 parties à cinq | Granit 24 %, Ermitage 16 % sur 102 parties | De justesse |
| Siège à forces égales en 12 tours | 12,6 | Presque |
| Mage contre guerrier, 45 à 55 % | 57 % au niveau 13 | Presque |
| Premier rival en vue avant le 14e jour | Jour 13 ; jour 7,5 en soirée | Oui |
| Une soirée finit en 35 jours | 60 sur 60 | Oui |
| Premier choc d'une soirée avant le 10e jour | Jour 8 | Oui |
| Les deux clans en soirée | 33 % chacun, à trois maisons | Oui |

Restent à faire, et rien ici ne les remplace :

- **Le départ.** La Renaudie gagne 38 % des grandes parties, Viscomtat 10 %. C'est désormais plus que l'écart entre clans.
- **De vrais joueurs** : la soirée d'essai entre cousins, les douze photos à ranger sans légende, les huit héros à nommer.
- **Un vrai iPhone** : fluidité, son, partage de l'affiche. Toutes les mesures viennent d'un navigateur sans carte graphique.
- **Le petit relevé** de l'étape 0 (téléphone, fluidité, jour atteint) n'est pas fait : il demande l'accord des cousins.
- **Aux remparts en soirée**, un ordinateur qui défend perd presque toujours. À revoir quand des humains auront défendu.

## La V3 en une phrase

**On ne déplace plus des images sur une carte : on vit une guerre de cousins dans un pays qu'on reconnaît.**

| Pilier | Aujourd'hui | En V3 |
|---|---|---|
| Des batailles vivantes | Un seul dessin par soldat ; un sort coûte le tour d'une troupe | Il arme, frappe, tombe ; le sort s'ajoute aux coups |
| Une guerre qu'on vit | Quand un rival attaque, l'ordinateur règle la bataille sans nous | On défend soi-même ses murs, dès la deuxième semaine |
| Un Forez qu'on reconnaît | Douze pays qui se confondent ; deux cavaliers pour 21 héros | Douze pays, douze lumières ; chacun son cavalier |
| Une partie en une soirée | 100 à 190 jours de jeu, la fin rarement vue | Une vraie partie, avec une vraie fin, en moins de deux heures |

## Les cinq volets

### 1. Moteur graphique

Le moteur est solide : lumière, eau, vent, nuit. Le manque n'est pas là, il est dans le mouvement.

- **Trois attitudes par créature** : en garde, frappe, à terre. Les corps restent au sol. Un dessin manquant garde
  l'ancienne figure. Voie : `tools/figures.py`, `rendu/figurine.ts`, `rendu/anatomie.ts`.
- **Une caméra qui s'approche** sur les coups qui comptent : trois à cinq fois par bataille, 0,8 s au plus, on touche
  pour passer, réglage pour couper. Voie : `combat/scene.ts` (`cam.voler`, `cam.placer`).
- **Un cadrage de bataille avec horizon sur téléphone**, qui se redresse dès qu'on choisit une case.
- **La plongée de la carte vers la bataille**, en version simple : la caméra descend, puis fondu court.
- **L'iPhone récent au niveau « haut »** si l'essai réel tient : `?qualite=haut` dans l'adresse suffit pour le savoir.

### 2. Artistique

- **Douze pays, douze mondes.** Teinte du sol, essences et densité des arbres, lumière, un monument visible de loin par
  pays. Le pays est déjà dans la carte, le dessin ne s'en sert pas. Voie : `carte/terrain.ts`, `carte/foret.ts`,
  `carte/feuilles.ts`, `rendu/ambiance.ts`, `tools/lieux3d`. Aucun dessin, aucune règle touchée.
- **On se bat là où l'on est.** Le champ de bataille reprend le pays : `combat/lieu.ts` le met à zéro aujourd'hui.
- **C'est moi sur le cheval.** Un cavalier par héros, soit 21, en commençant par les 12 cousins.
- **De vrais instruments et de vrais bruits de nature**, selon le pays. `setRegion` est écrit et jamais appelé. Lire la
  musique au fil de l'eau : décodé d'un bloc, un morceau de trois minutes prend environ 70 Mo.
- **La fin des signes de chantier** : fanions brodés, plus de losange jaune, échafaudages dans la cité.

### 3. Jouabilité

- **Le sort s'ajoute au tour des troupes**, une fois par tour de bataille, comme dans HMM3
  (`packages/engine/src/combat/actions.ts`, `cast`).
- **On range ses troupes** : petite zone pour tous, grande avec la Tactique, « Au combat ! » en un geste.
- **La catapulte ouvre la muraille.** À forces égales, un siège dure 36 tours contre 8 en plaine : injouable à la main.
- **Le droit à l'erreur** : refuser un résultat rapide, fuir en gardant ses trésors.
- **Deux clans égaux.** Aujourd'hui, une maison de Granit gagne 32 % des parties à cinq, une maison de l'Ermitage 8 %.
- **Des héros qui s'échangent** troupes et trésors en se croisant.

### 4. Richesse

- **Huit lois du comté**, deux tirées au sort par partie : l'Année sans trêve, le Grand Gel, la Foire aux capitaines…
- **Des trésors qui changent les règles** : cinq pour commencer, plus un sort de retour à la cité.
- **Quatre bêtes sauvages et un monstre unique**, pour ne plus se battre contre ses propres soldats.
- **Le défi du lundi** : la même petite partie pour tous, un seul essai, un tableau de famille.
- **Le troisième clan, la Veillée des Aïeux, et son histoire en chapitres : en V4.** C'est la plus belle idée du dossier,
  et elle avalerait toute la V3.

### 5. Plaisir

- **Aux remparts !** « Loïc est sous vos murs » : on choisit « Défendre » ou « Laisser faire les capitaines ».
- **Des rivaux qui viennent dès la deuxième semaine.** La première attaque subie tombe au 29e jour, en médiane.
- **Un siège d'ouverture de dix minutes**, proposé à l'accueil, qui montre tout d'un coup.
- **La partie d'une soirée**, avec une dernière semaine annoncée par Mimi.
- **Trois grandes scènes** : cité prise, maison éteinte, sacre.
- **L'affiche à envoyer et le bouton « Revanche ».**
- **En ligne** : jouer sa journée dans n'importe quel ordre, être prévenu page fermée, revoir la bataille subie, « Me venger ».

## Les étapes

Chaque étape laisse un jeu complet et jouable. Les étapes 0 à 3 ne demandent aucun dessin au propriétaire, hors essais.

### Étape 0. V2.6 : on répare et on essaie

- Refuser un résultat rapide ; noms des boutons de bataille sur téléphone ; message quand deux héros se bloquent ;
  « Se rendre » prévient que les trésors sont perdus ; nouvelles du matin sans contradiction ; fanions ; troupe coupée au
  bord de l'écran sur téléphone.
- **Fondation : un numéro de règles dans chaque partie.** Les parties commencées gardent leurs règles. Rien d'autre ne
  commence avant.
- **Un petit relevé**, avec l'accord des cousins : modèle de téléphone, fluidité, rechargements, jour atteint.
- **Un banc d'essai permanent des deux clans** dans `apps/worker`.
- **Maquettes** : 9 dessins d'essai (3 créatures × 2 poses, 3 cavaliers), 2 pays opposés, 60 parties courtes simulées.

Réussi si : les dessins d'essai s'enchaînent sans saut visible et gardent le même visage ; les deux pays se
reconnaissent sans légende.

### Étape 1. La bataille d'un chef de guerre

Toutes les règles de bataille changent **en une fois**, pour ne régler l'équilibre qu'une fois : sort gratuit, placement,
catapulte, fuite, ordinateur qui ne sacrifie plus sa meilleure créature, moral adouci, Colosse de Pamole revu, bonus
« chez soi » ramené de +115 % à +15 %.

Réussi si : chaque clan gagne entre 40 et 60 % des duels à toutes les étapes d'une partie, et 20 % ± 4 par maison sur
100 parties à cinq ; un siège à forces égales tient en 12 tours ; un héros mage gagne 45 à 55 % contre un guerrier.

### Étape 2. Aux remparts

Défense jouée, raids dès la deuxième semaine (un seul à la fois, jamais en « Promenade »), siège d'ouverture, trois
grandes scènes. La force des adversaires, jugée bonne par Paul, est remesurée après : un humain défend mieux qu'un
automate.

Réussi si : premier rival en vue avant le 14e jour en médiane ; aucune partie ne se bloque après une sauvegarde au milieu
d'un siège ; une mine ne change pas de main plus d'une fois par semaine.

### Étape 3. Douze pays

Teintes et arbres, puis monuments, champs de bataille assortis, musique et bruits par pays, plongée vers la bataille.

Réussi si : un cousin range au moins 9 photos sur 12 sans légende ; toutes les troupes restent lisibles sur chaque sol ;
même fluidité qu'avant.

### Étape 4. Les troupes et les héros prennent vie

Les cavaliers des 12 cousins, les 14 créatures d'un clan, puis l'autre, puis les 9 derniers héros. La caméra arrive avec
les poses, pas avant.

Réussi si : à la taille d'un téléphone, un cousin nomme 8 héros sur 10 ; aucun saut sur dix coups filmés au ralenti.

### Étape 5. La partie d'une soirée

Un petit morceau du Forez, cités en partie bâties, fin annoncée au meilleur conquérant, affiche, « Revanche », échanges
entre héros. L'ancienne petite carte ne convient pas : on y joue encore 108 à 189 jours.

Réussi si : 90 % des 60 parties simulées finissent en 35 jours ; premier choc avant le 10e jour ; le joueur immobile
gagne moins d'une fois sur quatre ; une partie complète en moins de deux heures sur téléphone.

**Soirée d'essai avec deux ou trois cousins, puis mise en ligne de la V3.**

### Après : V3.1, V3.2, V4

- **V3.1, entre cousins** : ordre libre dans la journée, rappel page fermée, veillée du retour, revoir la bataille.
- **V3.2, du neuf dans le pays** : lois, trésors à pouvoir, bêtes, défi du lundi.
- **V4** : la Veillée des Aïeux et les Chroniques du Forez.

Si le temps manque, on coupe par la fin. On ne touche pas aux étapes 1, 2 et 4.

## Les dessins

| Vague | Dessins | Quand |
|---|---|---|
| Essai | 9 : 3 créatures × 2 poses, 3 cavaliers | Tout de suite |
| Cavaliers | 18 | Après l'essai |
| Créatures | 50 : 25 × 2 poses | Un clan après l'autre |
| Grands tableaux, facultatif | 4 à 6 | Étape 2 |

Soit 77 dessins gardés. La dernière vague de créatures a demandé 83 générations pour 28 dessins : compter environ 230
générations. Les cinq examens en réclamaient ensemble 335, le tri a ramené ce nombre à l'essentiel.

## Ce qu'on ne fait pas

- **Changer de moteur graphique** (WebGPU) : une réécriture pour rien de visible.
- **De vraies figurines 3D animées** : ni animateur, ni carte graphique, et nos peintures sont plus belles. (Fait depuis : `32-REFONTE-3D.md`.)
- **Plusieurs figures par troupe** : illisible sur téléphone. HMM3 aussi montre une figure et un nombre.
- **Repeindre tous les sols** : les teintes par pays donnent mieux pour moins.
- **Les saisons maintenant** : la neige efface les pays qu'on vient de distinguer.
- **Les tours simultanés en ligne maintenant** : le chantier le plus risqué. L'ordre libre donne l'essentiel.
- **Les alliances** : environ 120 endroits du code supposent que l'autre est un ennemi.

## Les pièges connus

- **Le bonus « chez soi » vaut +115 % au lieu de +15 %** (`packages/content/src/creatures.ts`, `terrain_bonus`). Il profite
  surtout à l'Ermitage, déjà faible : ne jamais le corriger seul.
- **La mémoire** : le jeu occupe environ 550 à 600 Mo en profil téléphone. Les poses en ajoutent environ 55. Limite réelle
  à mesurer.
- **Le poids des images** : 14,1 Mo sur 16,8 permis par `tools/validate_asset_manifest.py`. Garder un plafond à part pour
  le premier chargement (12,4 Mo).
- **Page fermée sur iPhone** : un jeu posé sur l'écran d'accueil a sa propre mémoire. Il faut un lien pour y reprendre sa
  place.
- **Sept bâtiments n'ont aucun pouvoir** et la Forge n'a aucun effet : à traiter avec l'équilibre, jamais à part.
