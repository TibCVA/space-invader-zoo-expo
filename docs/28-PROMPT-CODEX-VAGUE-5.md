# L'invite exacte à donner à Codex — vague 5 (V4, les Fades)

Le bloc ci-dessous se copie **tel quel**. C'est l'essai : neuf dessins qui fixent l'allure du nouveau clan (cinq
créatures, un bâtiment, une héroïne, la cité en large et en hauteur). Une fois regardés dans le jeu, ils serviront de
modèles à la centaine d'autres. Les consignes viennent de `tools/vague5.py`, le folklore de `docs/27-PLAN-V4.md`.

```
Tu produis les dessins d'essai de la vague 5 du jeu « Les Comtes du Forez » : dépôt TibCVA/space-invader-zoo-expo,
branche claude/hmm-auvergne-game-uesdlz. Travaille avec ImageGen, un appel par dessin. N'écris aucun code du jeu.

1. LIS docs/reference/vague5/consignes.json. C'est une liste ordonnée de 9 dessins. Pour chacun : clef, fichier (chemin
   exact à livrer), modeles (images du dépôt à JOINDRE à l'appel, dans cet ordre : Image 1, Image 2), largeur, hauteur,
   fond, invite (texte exact à envoyer, en anglais, sans le résumer ni l'enrichir).

2. POUR CHAQUE DESSIN, dans l'ordre de la liste :
   a. ouvre les modèles et regarde-les, puis appelle ImageGen avec l'invite exacte ET les modèles joints. Ici, les modèles
      ne donnent que le pinceau, la lumière et l'échelle : le sujet est nouveau.
   b. fond « magenta » : un aplat uni #FF00FF d'un bord à l'autre. N'essaie PAS d'obtenir de la transparence. Ni ombre au
      sol, ni poussière, ni éclaboussure, ni fumée. Le violet améthyste des tissus doit rester sombre, loin du magenta.
   c. enregistre en WebP qualité 92 au chemin « fichier », exactement à la taille indiquée.
   d. lance : python3 tools/vague5.py verifier <clef>     (pip install pillow numpy scipy si besoin)
      Une croix ✗ = refais ce dessin. Trois essais au plus ; au-delà, garde le meilleur et note-le.
   e. regarde le dessin et refuse-le si : la créature ne regarde pas vers la droite ; elle fait peur comme un démon ou
      sourit comme une peluche ; un membre est en trop, coupé ou fondu ; les terrains vides de la cité sont occupés par un
      bâtiment ; il y a du texte ou du sang.
   Le dernier dessin (la cité en hauteur) prend pour Image 2 celui que tu viens de faire en largeur : même lieu.

3. LIVRE en un seul commit poussé sur la branche, avec docs/reference/vague5/planche.webp (python3 tools/vague5.py
   planche) et docs/reference/IMAGEGEN-VAGUE5-TRACE.json : clef, identifiant de génération, nombre d'essais, remarque.
   Avant le push : git pull --rebase. Ne touche à aucun autre fichier et ne pousse sur aucune autre branche.
   Colle la sortie de python3 tools/vague5.py verifier, puis ARRÊTE-TOI.
```

Aucune photo ni aucun visage de vraie personne n'entre dans cette commande.
