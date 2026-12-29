# L'invite exacte à donner à Codex — vague 5 (V4, les Fades et le Pays d'En-Bas)

L'essai de neuf dessins est réussi : le style est trouvé. Un seul est à refaire, le cheval, qui se retournait au lieu de
faire face à l'ennemi (la faute était dans notre invite).

Le bloc ci-dessous se copie **tel quel**. Il commande tout le reste, en deux livraisons :

- **Livraison 1, 47 dessins** : les 10 créatures des Fades qui manquent, 9 bêtes sauvages, 18 bâtiments, 7 portraits de
  chefs, 3 grands tableaux. Codex s'arrête ensuite, le temps qu'on les regarde.
- **Livraison 2, 54 dessins** : chaque créature en train de frapper, puis à terre, et les 8 chefs sur leur monture. Ils se
  dessinent à partir des premiers : on ne les lance qu'une fois ceux-ci acceptés.

```
Tu continues la vague 5 du jeu « Les Comtes du Forez » : dépôt TibCVA/space-invader-zoo-expo,
branche claude/hmm-auvergne-game-uesdlz. L'essai est accepté. Travaille avec ImageGen, un appel par dessin.
N'écris aucun code du jeu. Commence par : git pull --rebase.

1. LIS docs/reference/vague5/consignes.json. C'est une liste ordonnée de 101 dessins. Pour chacun : clef, livraison
   (1 ou 2), lot, fichier (chemin exact à livrer), modeles (images du dépôt à JOINDRE à l'appel, dans cet ordre :
   Image 1, Image 2), largeur, hauteur, fond, invite (texte exact à envoyer, en anglais, sans le résumer ni l'enrichir).
   Tu fais SEULEMENT les dessins de « livraison » 1, dans l'ordre de la liste. Certains prennent pour modèle un dessin que
   tu viens de faire (une forme supérieure, une demeure agrandie) : l'ordre compte.

2. POUR CHAQUE DESSIN :
   a. ouvre les modèles et regarde-les, puis appelle ImageGen avec l'invite exacte ET les modèles joints.
   b. fond « magenta » : un aplat uni #FF00FF d'un bord à l'autre. N'essaie PAS d'obtenir de la transparence. Ni ombre au
      sol, ni poussière, ni éclaboussure, ni fumée. Le violet améthyste des tissus reste sombre, loin du magenta.
      fond « plein » : une vraie scène peinte jusqu'aux bords.
   c. enregistre en WebP qualité 92 au chemin « fichier », exactement à la taille indiquée.
   d. lance : python3 tools/vague5.py verifier <clef>     (pip install pillow numpy scipy si besoin)
      Une croix ✗ = refais ce dessin. Trois essais au plus ; au-delà, garde le meilleur et note-le.
   e. regarde le dessin et refuse-le si : une créature ne regarde pas vers la DROITE, tête comprise ; elle fait peur comme
      un démon ou sourit comme une peluche ; un membre est en trop, coupé ou fondu ; une forme supérieure se confond avec
      la forme simple ; une demeure agrandie n'est plus reconnaissable ; il y a du texte ou du sang.

3. LIVRE PAR LOTS, un commit poussé sur la branche à la fin de chacun, dans cet ordre : fades, betes, batiments, chefs,
   tableaux. À chaque commit, joins docs/reference/vague5/planche.webp (python3 tools/vague5.py planche) et complète
   docs/reference/IMAGEGEN-VAGUE5-TRACE.json : clef, identifiant de génération, nombre d'essais, remarque.
   Avant chaque push : git pull --rebase. Ne touche à aucun autre fichier et ne pousse sur aucune autre branche.

4. À LA FIN DE LA LIVRAISON 1, colle la sortie de python3 tools/vague5.py verifier, puis ARRÊTE-TOI.
```

Pour la suite, une phrase suffira : « La livraison 1 est bonne, fais maintenant les dessins de livraison 2, mêmes règles :
lot troupes, puis lot cavaliers. »

Les consignes viennent de `tools/vague5.py`, le folklore de `docs/27-PLAN-V4.md`. Les huit chefs sont inventés d'après les
contes du pays. Aucune photo ni aucun visage de vraie personne n'entre dans cette commande.
