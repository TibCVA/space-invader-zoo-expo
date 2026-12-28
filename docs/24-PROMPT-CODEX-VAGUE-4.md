# L'invite exacte à donner à Codex — vague 4 (V3)

Le bloc ci-dessous se copie **tel quel**. Il suffit à lui seul : les 81 consignes détaillées (une par dessin, avec ses
modèles et son nom de fichier) sont déjà dans le dépôt, dans `docs/reference/vague4/consignes.json`.

- **56 dessins de troupes** : 28 créatures × 2 attitudes (celle qui manque, « en garde » ou « en frappe », et « à terre »).
- **21 cavaliers** : un par héros, sur sa propre monture.
- **4 grands tableaux**, facultatifs : l'alarme, la cité prise, la victoire, la défaite.

Le premier lot de neuf est un essai : Codex s'arrête après, le temps qu'on les regarde bouger dans le jeu.

```
Tu produis les dessins de la vague 4 du jeu « Les Comtes du Forez » : dépôt TibCVA/space-invader-zoo-expo,
branche claude/hmm-auvergne-game-uesdlz. Travaille avec ImageGen, un appel par dessin. N'écris aucun code du jeu.

1. LIS docs/reference/vague4/consignes.json. C'est une liste ordonnée de 81 dessins. Pour chacun :
   clef, fichier (chemin exact à livrer), modeles (images du dépôt à JOINDRE à l'appel, dans cet ordre : Image 1, Image 2),
   largeur, hauteur, fond, invite (texte exact à envoyer, en anglais, sans le résumer ni l'enrichir).

2. POUR CHAQUE DESSIN, dans l'ordre de la liste :
   a. ouvre le modèle et regarde-le, puis appelle ImageGen avec l'invite exacte ET les modèles joints. Sans modèle joint,
      le personnage change de visage : le dessin est perdu.
   b. fond « magenta » : le fond doit être un aplat uni #FF00FF d'un bord à l'autre. N'essaie PAS d'obtenir de la
      transparence et n'extrais rien : le jeu s'en charge. Ni ombre au sol, ni poussière, ni éclats, ni fumée.
   c. enregistre en WebP qualité 92 au chemin « fichier », exactement 1024×1024 (1536×1024 pour les tableaux).
   d. lance : python3 tools/vague4.py verifier <clef>     (pip install pillow numpy scipy si besoin)
      Une croix ✗ = refais ce dessin. Trois essais au plus ; au-delà, garde le meilleur et note-le.
   e. regarde le dessin à côté de son modèle et refuse-le si : le visage, l'espèce, le costume ou l'arme ont changé ;
      la tête n'a plus la même taille ; il regarde de l'autre côté ; un membre, une aile ou une arme est en trop, coupé ou
      fondu dans un autre ; il y a du texte, du sang ou une deuxième créature.

3. LIVRE PAR LOTS, un commit poussé sur la branche à la fin de chacun, puis lance python3 tools/vague4.py planche et
   joins docs/reference/vague4/planche.webp au commit :
     lot 1 — les 9 premiers dessins de la liste (l'essai). ARRÊTE-TOI et dis que le lot 1 est poussé.
     lot 2 — les 18 autres cavaliers.
     lot 3 — les troupes granit_*.
     lot 4 — les troupes ermitage_*.
     lot 5 — les 4 tableaux.
   Avant chaque push : git pull --rebase. Ne touche à aucun autre fichier du dépôt, et ne pousse sur aucune autre branche.

4. À LA FIN DE CHAQUE LOT, ajoute dans docs/reference/IMAGEGEN-VAGUE4-TRACE.json, pour chaque dessin : clef, identifiant
   de génération, nombre d'essais, remarque. Puis colle la sortie de : python3 tools/vague4.py verifier
```

Pour relancer après l'essai, une phrase suffit : « Le lot 1 est bon, continue avec les lots 2 à 5. »

## Pourquoi ainsi

- La vague des créatures avait demandé 83 appels pour 28 images : 44 d'entre eux ne servaient qu'à obtenir la transparence.
  Le fond magenta uni supprime cette étape ; il se retire tout seul, sans frange.
- La poussière et les gravats peints aux pieds avaient coûté deux jours de détourage à la main. Ils sont interdits.
- Les personnages existants sont presque tous déjà « en frappe » ou « en garde » : on ne redemande jamais ce qu'on a.
- Les visages des héros sont les portraits inventés du jeu. Aucune photo de vraie personne n'entre dans cette commande.
