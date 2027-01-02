# 39. Retours de Loïc : héros coincés, créatures coincées, héros figés

> « Beaucoup de bugs avec les héros qui sont coincés en dehors de la carte et que l'on ne peut pas attaquer. Pareil pendant les sièges pour les créatures. Les héros sont encore un peu figés visuellement sur la carte. Si tu réduis la taille, déjà, ça fera mieux. »

## 1. Les héros coincés sur la carte

**Cause.** Un héros battu revient au château. Si la chambre est prise (deux héros battus, ou un visiteur), l'ancien code le posait sur la première case « franchissable » autour de la porte, sans regarder les murs du château lui-même. Il se tenait alors *dans* les murs : aucun chemin n'y mène, personne ne peut l'attaquer. Le même oubli existait pour le Cercle des bornes, le Gué clair, et deux héros au pied d'une même borne.

**Règle, désormais.** Un héros debout se tient là où l'on marche, seul sur sa case, hors des murs et pas sur la porte d'un autre. C'est `packages/engine/src/core/aplomb.ts` :

- `caseLibre` : la case libre la plus proche *à pied*, jamais sur les marches d'une cité ;
- `remettreDAplomb` : chaque matin, qui est mal placé fait un pas de côté. **Cela répare aussi les parties commencées**, sans numéro de règles neuf : l'équilibre ne change pas ;
- `refusDArrivee` : pourquoi une formule ne peut pas vous poser là.

Essais : `packages/game/src/aplomb.test.ts`.

À l'écran, un héros (sauf celui qu'on mène) se touche partout où on le voit, drapeau compris : `carte/aventure.ts`, `cibler`.

## 2. Les créatures coincées pendant les sièges

| Ce qu'on voyait | Cause | Correction |
|---|---|---|
| Une case vide qu'on ne peut ni traverser ni attaquer ; deux troupes qui se battent avec un trou entre elles | Une grande bête (niveaux 5 à 7) tient **deux** cases ; l'écran n'en montrait qu'une | La figure se tient à cheval sur ses deux cases, les deux se colorent et se touchent (`combat/scene.ts`, `poste`) |
| Toucher le nombre d'une troupe ne l'attaque pas | Le doigt visait la case de sol derrière l'étiquette | L'étiquette désigne sa troupe |
| Toucher la porte ne fait rien, ou frappe un autre mur | On prenait la case du sol derrière la pierre | Un vrai rayon sur les volumes (`ouvrageVu`) ; au doigt, toucher une fois vise, une seconde fois frappe ; un cercle dit ce qui est à portée |
| « Ne peut pas encore atteindre », sans dire pourquoi | Un seul message | La vraie raison : murs fermés, camouflage, vue brouillée, tireur au contact (`logique/combat.ts`, `refusDAttaque`) |
| Un ennemi au contact par la croupe n'était pas proposé | `reachableAttackHexes` ne regarde que la tête | Coup ajouté à la liste, jamais proposé à la place d'un meilleur |
| L'Échange des ombres posait une bête dans un mur | Aucun contrôle de place | `partenaireDEchange` : refusé avant de coûter du mana |

Essais : `apps/client/src/logique/siege.test.ts`.

La porte qui arrêtait aussi les défenseurs, et la cour trop étroite d'un château à quatre tours, demandaient de nouvelles règles : le propriétaire les a voulues, voir la section 5.

## 3. Les héros vivants

- **Un squelette** pour chacun des 29 cavaliers. `tools/figures3d/articuler.py` range les articulations relevées sur chaque forme dans `rendu/cavaliers-os.json` ; `rendu/ossature.ts` en fait des os et dit à quels os tient chaque point ; `rendu/mouvements.ts` les anime comme les créatures. Les peintures et les formes d'origine ne changent pas.
- **Au repos** la bête se tient d'aplomb sur ses quatre pattes (les peintres l'avaient saisie en plein galop) ; le cavalier scrute, salue, sa bête gratte le sol, s'ébroue, se cabre un peu. **En marche**, un vrai galop, cape et queue au vent. Choisir un héros le fait se cabrer.
- **Plus petits** : `SUR_LA_CARTE` passe de 1,62 à 1,22 case (`rendu/bestiaire.ts`). La taille en bataille n'a pas changé.
- **Un étendard** aux armes de sa maison, planté à la selle (`carte/etendards.ts`), et **un cercle de feu** sous celui qu'on mène (`carte/terrain.ts`).

Pour tout revoir : `MOUVEMENT=1 node tools/figures3d/voir.mjs sortie.jpg heros_paul heros_agathe`.
Essais : `apps/client/src/rendu/ossature.test.ts`.

## 4. Ce que l'enquête à l'écran a encore trouvé

- **Toucher les murs d'une cité ou d'une mine répondait « Aucun chemin ne mène jusque-là »** : on visait la pierre touchée. On vise désormais toujours la porte (`carte/aventure.ts`, `cibler`). Un héros logé dans son château en paraissait inattaquable.
- **Un héros posté à l'entrée d'un lieu pouvait être dessiné dans un rocher, dans l'eau ou sur un autre lieu** (environ 7 % des positions), et restait décalé d'une case après avoir battu une garde. `appui` ne choisit plus que des cases où l'on marche, sans personne dessus.
- **Derrière une muraille, plus de la moitié de chaque défenseur était cachée sur ordinateur.** La pierre devient transparente là où elle cache une troupe (`combat/scene.ts`, `devoiler`).
- **Une formule refusée ne coûte plus de mana.**
- **Le maître d'une cité posté devant sa porte** ne la bouche plus : l'attaquer, c'est assiéger la cité.

## 5. Deux tours et un pont-levis (règles 6)

Demande du propriétaire, le 2 janvier : pas plus de deux tours sur une muraille, une de chaque côté, et un pont-levis comme dans Heroes 3.

**Deux tours.** `deuxTours`, à partir des règles 2, donc aussi dans les parties commencées, dès leur prochain siège : une tour au Rempart, la seconde aux Tours de guet, prises aux deux bouts du mur (`TOURS_DU_REMPART`). La Citadelle et le Château ne dressent plus de troisième ni de quatrième tour dans la cour : ils fortifient ces deux-là. Le champ `force` de l'ouvrage dit de combien ; tir et pierre font le même total qu'avant. Une tour abattue se tait, mais ses décombres barrent encore le passage (`barre`). Une bataille déjà ouverte garde ses quatre tours jusqu'au bout. La porte a perdu ses deux tourelles et son toit, qui en faisaient quatre de plus à l'œil.

**Le pont-levis.** `pontLevis`, pour les parties neuves. `hexBlocked(combat, case, camp)` laisse passer les troupes de la place par la porte, jamais celles d'en face, même quand il est couché : il leur faut abattre la porte ou le mur, ou voler. Un assaillant posté au pied de la porte l'empêche de s'abaisser, comme dans Heroes 3. L'ordinateur sort par là quand on le crible de traits ou qu'un coup en vaut la peine (`conduite.ts`).

**À l'écran.** `combat/pont.ts` : c'est le battant de la porte qui bascule au-dehors, tenu par deux chaînes. La scène le manœuvre d'elle-même selon qui se tient dessus ou va passer.

**L'équilibre.** 600 sièges par muraille et par règle, armées égales, part gagnée par l'assaillant :

| | palissade | rempart | tours | château |
|---|---|---|---|---|
| avant, quatre tours | 41 % | 40 % | 33 % | 26 % |
| deux tours | 41 % | 41 % | 33 % | 22 % |
| deux tours et pont-levis | 42 % | 41 % | 31 % | 22 % |

L'écart du château tient dans la marge du banc (± 4 points).
