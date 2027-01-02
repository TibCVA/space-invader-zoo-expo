# 40. Audit des combats et des sièges : y voir clair

> « Fais un audit des sièges et combats et analyse ce qui peut être encore amélioré en terme de clarté visuelle etc puis implémenté et déploie. »

**Aucune règle n'a changé** : tout est dans `apps/client`, `REGLES_DU_JOUR` reste à 6, et les parties en cours n'y voient que de meilleures images.

## 1. Comment l'audit a été fait

Seize situations photographiées (plaine, mêlée serrée, nuit, givre, siège au loin, pied du mur, cour envahie, rangement, récit d'un coup, grimoire) sur téléphone droit, téléphone couché et ordinateur, puis relues contre Heroes 3. Une seule question : *en une seconde, sait-on qui joue, qui l'on peut frapper, ce que cela coûtera, et ce qui vient de se passer ?*

## 2. Ce qu'on voyait, ce qu'on voit

| Ce qui gênait | Ce qui a changé | Où |
|---|---|---|
| Dans la mêlée, les nombres se recouvraient | Chaque nombre cherche la place où il gêne le moins ses voisins, de préférence sur sa propre troupe ; il ne la quitte que pour nettement mieux | `combat/scene.ts`, `ou`, `chevauche` |
| On ne savait pas qui était à portée | Une épée marque le nombre de chaque ennemi qu'on peut frapper ; une étoile, ceux qu'un sort peut toucher | `marquerCibles` |
| Les corps se fondaient les uns dans les autres | Un fin trait sombre détache chacun de son voisin | `designer` |
| La troupe en jeu était dorée des deux côtés | L'or est à qui regarde ; quand l'autre camp joue, sa troupe porte les couleurs de sa maison | `or` |
| « 0 tué » sans raison | Le bandeau dit pourquoi : par-dessus le rempart, de trop loin, leur défense est trop forte, tir gêné au contact | `logique/combat.ts`, `freins` |
| La riposte était annoncée sans son prix | Les pertes qu'elle fera chez nous sont écrites avant de frapper | `apercu`, `ripostePertes` |
| Frapper un mur à l'aveugle | La fourchette exacte de ce qu'on lui enlèvera | `apercuMur` |
| Traverser un fossé ou une haie vive sans être prévenu | Cases d'une teinte à part, et la blessure annoncée avant le pas | `blessureEnChemin`, teinte `gue` |
| La zone de danger cachait où l'on peut marcher | Les deux se lisent ensemble : orange là où l'on va mais où l'on peut être atteint | `grille.ts`, teinte `risque` |
| Lancer un sort au jugé | Le sort est essayé sur une copie de la partie : on voit qui il touche et combien tombent. S'il doit être refusé, on le dit avant de dépenser le mana | `essayer` |
| « −37 » en l'air, sans dire sur qui ni combien sont morts | D'abord combien sont tombés, puis les dégâts ; or quand c'est l'ennemi, rouge quand ce sont les nôtres | `encaisser` |
| Un tour ennemi passait sans qu'on ait compris | La dernière action reste écrite en bas ; un toucher ouvre le récit entier, round par round | `jeu/combat.tsx`, `Fil`, `Recit` |
| Une brèche ressemblait à un mur | Lit de pierres bas, la case verte se voit au travers. Une tour abattue garde une souche haute : on n'y passe pas | `ruinerTour`, `GRAVATS` |
| La vie d'un mur se lisait mal | Une jauge par ouvrage, à sa hauteur : sur le battant, sur le faîte, à mi-tour ; un cercle dit ce qui est à portée | `jaugeDe` |
| Toucher son propre nombre prenait la case derrière | Le nombre d'un des nôtres ne vole plus ni la case libre ni l'ennemi qu'il recouvre | `cibler` |

Au téléphone, un doigt posé sur une troupe ouvre sa fiche, comme le clic droit de Heroes 3.

## 3. Le rythme

Une marche n'a rien à faire lire ; un massacre, si. `pauseApres` laisse un souffle après un coup marquant, et un plus court après le reste. Chaque nouveau round est annoncé, pour qu'on ne prenne pas le tir des tours pour la suite du coup d'avant.

## 4. Ce que les prévisions promettent

Une prévision fausse est pire que pas de prévision. `apercu` déroule donc l'assaut comme le moteur le fera, sur une copie du champ : le chemin d'abord (les braises, le fossé, ceux qui y tombent), puis chaque coup et chaque riposte avec ceux qui restent debout.

`logique/previsions.test.ts` frappe ensuite pour de bon et compare :

- toutes les créatures, en mêlée et de loin, sous trois numéros de règles : dégâts, pertes et ripostes tombent dans la fourchette annoncée ;
- le mur frappé les pieds dans le fossé ne compte que ceux qui en sortent, et l'on propose une case au sec quand il y en a une ;
- la haie vive blesse d'autant qu'on l'a dit ;
- l'essai d'un sort ne touche jamais à la vraie partie (ni à ses dés), et ne se voit pas créditer les soins du round suivant.

Un sort qui peut être repoussé par chance est montré comme s'il prenait, avec la chance qu'il glisse écrite dessous. Un coup de fortune, lui, peut dépasser la fourchette : le bandeau le signale.

## 5. Ce que la relecture a rattrapé

- **Une classe de style commune à deux écrans.** Le bandeau « À vous » s'appelait `.appel`, comme le bouton « Fin du tour » quand il attend : sur la carte, le bouton sortait de l'écran. Il s'appelle maintenant `.a-vous`, et `tools/e2e.mjs` vérifie qu'un doigt trouve « Fin du tour » sans rien faire défiler. Avant d'ajouter une classe courte à `style.css`, la chercher dans les autres écrans.
- **En défense contre un cousin**, « … réfléchit » et le décompte restent à l'écran, même quand on étudie une troupe.
- **La ligne du récit** laisse passer le clic vers la dernière rangée ; sur grand écran, seul « Récit » se touche.
