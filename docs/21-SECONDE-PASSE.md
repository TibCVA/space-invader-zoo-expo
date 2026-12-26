# Seconde passe : demandes du propriétaire

À traiter **une fois la première passe terminée** (consigne explicite). Chaque point se coche avec sa preuve
(capture, test ou mesure), jamais sur une impression.

## 1. Cités
- [x] Les bâtiments construits sont bien lisibles et ne débordent jamais des fortifications ni du périmètre
      constructible. L'ancienne version en avait qui « mangeaient » les murs et étaient mal posés.
- [x] Vérification automatique : `cite/plan.test.ts` prend l'emprise réelle de chaque dessin (`emprises.json`, tirée des
      images par `tools/emprises.py`) et refuse tout ouvrage qui dépasse de son terrain de plus de 4 pixels, dans les
      deux cités, en largeur comme en hauteur, à chaque niveau ; il refuse aussi qu'un ouvrage en cache un autre.

## 2. Nom du jeu
- [x] Ne plus l'appeler « Heroes of Might and Magic ». Nom retenu : **Les Comtes du Forez** (« Comtes », pas « Contes » : confirmé
      par le propriétaire).
      Changé : titre, logo, menu, chargement, image de partage, textes du serveur, documentation.

## 3. Carte : plein de choses à faire à chaque tour
- [x] Comme une vraie partie de HMM3 / HMM4 : à chaque tour, plusieurs choix intéressants à portée. Mesuré par
      `apps/worker/src/journees.ts` sur les cinq départs et trois semaines : à une journée de marche, 7 à 22 lieux libres,
      3 à 6 combats faciles, 1 à 2 combats serrés ; à deux journées, 25 à 50 lieux libres et 5 à 15 combats faciles.
- [x] Ni sentiment de vide, ni impression de pur aléatoire : aucun canton sans rien à y trouver (`carte.test.ts`), aucun
      lieu collé à un autre (`espacement.test.ts`), chaque lieu desservi par un chemin (`embranchements.test.ts`).
- [x] Combats proportionnés au niveau du héros : pas trop faciles, **surtout pas trop durs, surtout au début**
      (`gardiens.test.ts` : chaque départ trouve de quoi se battre sans se faire tuer).
- [x] Les gardiens sont cohérents avec ce qu'ils protègent : grosse créature = grosse récompense ou passage clé
      (`gardiens.test.ts` : une créature de haut rang garde toujours un lieu qui compte).
- [x] Mesure par simulation (densité de lieux par journée de marche, force des gardiens par rapport au butin,
      taux de victoire des premières semaines), et pas seulement à l'œil.

## 4. Lisibilité
- [ ] Tous les lieux de la carte sont très distincts et très visibles.
- [ ] Même exigence pour les bâtiments cliquables des châteaux et pour les combats.

## 5. Achats et interface
- [ ] Acheter un bâtiment, un héros, des combattants : simple, très clair, le moins de clics possible, instantané.
- [ ] Étudier ce que HMM3 et HMM4 font bien dans leur interface, et reprendre les bonnes idées
      (tout recruter d'un coup, clic droit pour l'info, double-clic, raccourcis, héros suivant…).
- [ ] Interface très belle.

## 6. Beauté et fluidité
- [ ] Extrêmement beau **et** jamais saccadé : un jeu de 2025, pas des années 2000. Budget d'images mesuré.

## 7. Histoire et humour
- [ ] Des anecdotes historiques, avec leurs références, rattachées aux endroits clés.
- [ ] Les héros sont les cousins : ton humoristique, à cultiver.
  - **Loïc** : spécialiste de la crypto-monnaie, hyper tête en l'air, oublie tout, tout le temps malade.
  - **Anastasia** : la femme d'affaires, hyper indépendante.
  - **Clotilde** : la médecin hyper sportive.
  - **Paul** : l'entrepreneur, un peu Monsieur Je-sais-tout, veut toujours être le chef.
  - **Thibaut** : un peu Monsieur Je-sais-tout aussi, très critique.
  - **Caroline** : la sagesse en retrait, un peu le moine, toujours le mot pour rire.
  - Les autres : reprendre les descriptions déjà données (voir le brief et le contenu existant).

## 8. Menu de départ
- [x] Hyper simple : jouer seul, ou jouer à plusieurs. Seul : « Jouer seul », son cousin, « En route ! ».

## 9. PC et iPhone
- [ ] Hyper jouable à la souris **et au pavé tactile** (défilement à deux doigts, pincement).
- [ ] Hyper jouable au doigt sur iPhone : intuitif, optimal.

## 9 bis. Rythme (demande du 26 décembre)
- [x] Déplacement du héros sur la carte, déplacement et animations des troupes en combat : **au bon rythme**,
      ni trop rapides, ni trop lents. Tout est réglé dans `apps/client/src/logique/rythme.ts` et vérifié par
      `rythme.test.ts`. Mesures à l'horloge virtuelle : 4 cases de marche 1,2 s, 6 cases 1,8 s ; en bataille,
      un déplacement 1,4 à 1,7 s, un coup 1,2 s, une première bataille complète 12 s. Repère : Heroes III fait
      0,5 / 0,25 / 0,17 s par case en lent / moyen / rapide ; nous sommes entre lent et moyen, et l'allure
      rapide double le tempo. Un clic pendant une longue marche presse le pas.

## 10. Le plaisir d'abord
- [ ] Se mettre à la place des joueurs : rigolo, très accessible, très addictif.

## 11. Bande-annonce (tout à la fin, après les deux passes)
- [ ] 45 secondes à 1 minute, niveau Gamescom / Blizzard, faite comme par des professionnels, épique façon
      Seigneur des Anneaux, qui donne furieusement envie de jouer. À regarder deux ou trois fois avant de livrer.
- [ ] À montrer : des cousins et des cousines qui luttent entre eux dans le Forez ; le nom du jeu ;
      Arconsat, Chabreloche, le lac ; certains personnages avec leurs caractères ; la 3D et les différents
      environnements ; les héros ; les créatures ; la dynamique des combats ; le côté historique ; les quêtes.
- [ ] À dire : seul contre la machine ou à plusieurs au tour par tour ; sur iPhone ou sur ordinateur.
- [ ] Musique qui va bien. Images tirées du vrai jeu.
- [ ] Citer **tous** les noms avec leur caractère, dans cet ordre, un commentaire et un effet pour chacun, en
      donnant l'impression qu'il y a plein de monde : Paul, Thibaut, Loïc, Anastasia, Clotilde, Mathieu,
      Mathilde, Roxane, Thomas, Agathe, Caroline, Alice.
- [ ] Deux familles, ou plutôt **deux clans**.
- [ ] Les lieux, très important : **Chabreloche** et **le lac** (les deux plus importants), Viscomtat, Arconsat,
      **Cervières et son trésor** (la quête incroyable), **les Trois Rochers** (quête importante aussi).
- [ ] Conséquence pour le jeu lui-même : ces douze cousins, ces lieux et ces deux quêtes doivent exister et compter.
