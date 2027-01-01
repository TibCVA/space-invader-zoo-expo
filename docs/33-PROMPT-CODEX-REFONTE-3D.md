# L'invite à donner à Codex : la refonte des objets en 3D

À lancer sur le dépôt `TibCVA/space-invader-zoo-expo`, **branche `claude/hmm-auvergne-game-uesdlz`** (pas `main`). Le bloc se copie tel quel.

```
Tu prends la main sur toute la 3D d'un jeu que tu ne connais pas encore : « Les Comtes du Forez ».
C'est un jeu de stratégie au tour par tour façon Heroes of Might and Magic 3, dans un Forez médiéval et légendaire.
On y joue dans le navigateur, sur iPhone et sur PC, seul ou entre cousins. Il est en ligne et des parties sont en cours :
https://auvergne-web-production.up.railway.app
Technique : TypeScript, React, Three.js (WebGL2).

CE QUE JE VEUX
Une proposition de refonte, bien meilleure que l'existant, de TOUS les objets en 3D : héros à cheval, créatures, bêtes,
bâtiments de la carte, cités, murs de siège, monuments, ressources, obstacles, arbres et rochers.
Le but : un niveau AAA, en gardant le style actuel. Nos peintures à l'encre et à la gouache sont la référence. On doit
reconnaître chaque figure au premier regard, en mieux. Ni photoréalisme, ni dessin animé, ni plastique lisse.

1. POUR COMMENCER
   Attention : « main » contient un AUTRE jeu. Pars de la bonne branche et travaille sur la tienne :
     git fetch origin +claude/hmm-auvergne-game-uesdlz:refs/remotes/origin/claude/hmm-auvergne-game-uesdlz
     git switch --no-track -c codex/refonte-3d origin/claude/hmm-auvergne-game-uesdlz
     git push -u origin codex/refonte-3d
   Si l'une des trois échoue, arrête-toi et dis-le-moi.
   Lis dans cet ordre : AGENTS.md, docs/32-REFONTE-3D.md (tout y est : l'état des lieux, les défauts, où se brancher,
   les pièges, les mesures), puis regarde toutes les images de docs/reference/refonte-3d/.
   Ignore docs/PASSATION-CODEX.md : il est périmé.
   Lance le jeu : pnpm install, puis pnpm dev:client --port 5174 (nos outils photo attendent ce port).
   Ouvre http://127.0.0.1:5174/?qualite=haut : sans ce réglage, une machine sans carte graphique montre la qualité la plus
   basse. Fais quelques tours, une bataille, une visite de cité, un siège (/?qualite=haut#/siege). Si tu ne peux pas
   cliquer : node tools/refonte3d/jeu.mjs tel un-dossier te rapporte les mêmes vues.
   Dis-moi ensuite en quelques lignes ce que tu as compris, et de quels moyens tu disposes vraiment : carte graphique,
   Blender, génération d'images, génération de formes 3D, accès à internet.
   Puis continue sans attendre ma réponse. Avant l'étape 7, tu ne t'arrêtes que dans trois cas : il faudrait payer, il
   faudrait envoyer nos dessins à un autre service, ou tes outils ne permettent pas de fabriquer un vrai volume.

2. LA RÈGLE ABSOLUE : TU NE SUPPRIMES RIEN
   Tu ajoutes à côté. Aucun fichier existant n'est effacé, renommé ni écrasé : ni modèle, ni peinture, ni outil, ni texte.
   Le neuf s'affiche seulement avec ?refonte=1 dans l'adresse. Sans ce réglage, le jeu reste exactement celui d'aujourd'hui.
   Si un objet neuf n'arrive pas, ou arrive sans ses textures, l'ancien s'affiche à sa place, et la console le dit.
   Dans le code existant, tu n'ajoutes que les quelques lignes qui aiguillent vers le neuf.
   À vérifier avant chaque commit et chaque envoi. La première commande doit afficher un numéro ; la seconde, rien :
     B=$(git merge-base HEAD origin/claude/hmm-auvergne-game-uesdlz) && echo $B
     git diff --name-status --no-renames $B | grep -vE '^(A|M.apps/client/src/.*\.tsx?$)'
   Ce qu'affiche la seconde est un fichier que tu n'avais pas le droit de toucher : remets-le comme il était.
   S'il te faut vraiment autre chose (une dépendance, un outil à changer), demande-moi.
   Tu ne touches pas à packages/ : ni règles, ni cartes, ni identifiants. Cela casserait les parties en cours.
   Tu ne mets rien en ligne, tu ne pousses que sur codex/refonte-3d, tu n'ouvres aucune demande de fusion.

3. CE QUE TU ME LIVRES, DANS CET ORDRE
   a. Ton diagnostic, famille par famille, images à l'appui. Pars du nôtre, contredis-le s'il se trompe.
   b. Une charte d'une page : ce qui fait le style et reste, ce qui change, et comment deux objets faits à un mois
      d'écart auront l'air de la même main.
   c. La méthode. Essaie pour de bon au moins deux façons de fabriquer le MÊME objet, l'Arbalétrier des Farges (granit_t3),
      montre-les côte à côte, et recommande-en une. Notre limite actuelle est connue : une seule peinture projetée de face,
      donc un dos faux et une peau qui se déchire. Il faut de vrais corps, peints de tous les côtés, avec de vraies matières
      (métal, cuir, fourrure, étoffe, pierre), un squelette et de vrais gestes.
   d. Cinq objets pilotes, finis et visibles dans le vrai jeu avec ?refonte=1 :
        granit_t3           l'Arbalétrier des Farges : un visage, des mains, une arme fine, un tir
        ermitage_t3         le Loup des Bois Noirs : quatre pattes et une fourrure
        heros_paul          un héros à cheval, avec la cape à la couleur du joueur
        temple              l'oratoire de la carte, où l'écart entre la peinture et notre modèle est le plus grand
        granit-enceinte-2   le rempart de la cité du Granit SUR LA CARTE, avec sa porte. Il porte les tours actuelles, qui
                            se posent dessus. Le mur qu'on voit en siège est un autre objet.
      Commence par l'Arbalétrier, avec la méthode que tu viens de retenir, et mène-le de bout en bout, jusque dans le jeu.
      Montre-le-moi, puis fais les quatre autres, dans cet ordre, sans attendre ma réponse.
      Il faut les bons gestes, de jour et de nuit, et une charge qui tient dans les plafonds de docs/32, partie 6.
      La fluidité, je la jugerai moi-même sur mon iPhone, quand j'aurai accepté une mise en ligne d'essai.
      Pour chaque pilote, joins une planche de huit angles et une courte vidéo (moins de 3 Mo) : il tourne sur lui-même ;
      les trois figures marchent, frappent ou tirent, et tombent.
   e. Le plan de tout le reste : l'inventaire complet, les lots et leur ordre, le temps par lot, ce qu'il te faudrait
      (outil, machine, service payant, coup de main humain) et à quel prix, les risques, et le poids final sur un iPhone.
      Dis aussi quoi faire de l'écran de la cité, qui est aujourd'hui une peinture, superbe : de vrais volumes, ou non ?
   Écris le tout dans docs/34-PROPOSITION-3D.md, avec les images dans docs/reference/refonte-3d/proposition/.

4. COMMENT JE JUGERAI
   - On peut tourner autour : le dos et le profil sont aussi beaux que la face.
   - À côté de sa peinture, c'est le même personnage.
   - L'acier, le cuir, le poil, la laine et le granit ne brillent pas pareil, ni le jour ni la nuit.
   - Les mains tiennent les armes, les pieds se posent, rien ne se déchire, aucun geste ne ressemble à un autre.
   - Sur un téléphone, à 60 points de haut, on sait encore qui c'est.
   - En bataille sur téléphone, les troupes regardent leur ennemi. Aujourd'hui, elles regardent sur le côté.
   - Les cinq pilotes ont l'air de sortir du même atelier.
   Montre toujours l'ancien et le neuf côte à côte, sous la même lumière : au téléphone droit, au téléphone couché, sur PC.

5. LES LIMITES À CONNAÎTRE (détails dans docs/32)
   - Le vrai serveur refuse WebAssembly et les adresses « blob: ». Draco, KTX2, Meshopt et les .glb à textures embarquées
     marchent en local et échouent en ligne. Essaie donc toujours le jeu compilé derrière le vrai serveur : pnpm build,
     puis pnpm start, et http://127.0.0.1:8080/?qualite=moyen&refonte=1#/siege. Ce siège réunit l'Arbalétrier et le Loup.
     Nos outils photo ne marchent pas là : ouvre la page toi-même et lis la console.
     Si tu veux ouvrir cette politique, propose-le, ne le fais pas.
   - Le danger sur iPhone est la mémoire des textures, pas le nombre de triangles. Mesure avec
     tools/refonte3d/mesurer.mjs, avant et après. Sa bataille ne contient que deux de tes pilotes sur quatorze troupes : donne
     donc aussi le poids d'une figure neuve (triangles, appels, mémoire de ses textures), et multiplie-le par quatorze.
   - Les anneaux, pastilles, drapeaux et couleurs des joueurs disent à qui est quoi : ils ne changent pas.
   - Dépôt public : aucun secret, aucune photo, aucun visage de vraie personne. Les héros portent des prénoms de ma famille,
     mais leurs visages sont inventés et doivent le rester.
   - Tu peux te servir de ta génération d'images avec nos peintures pour modèles, par exemple pour dessiner un personnage de
     face, de profil et de dos. N'envoie nos dessins à aucun autre service et n'achète rien sans mon accord.
   - Toute matière extérieure doit être libre et redistribuable : note sa source et sa licence.
   - Pas de gros fichiers de travail dans le dépôt (.blend, .fbx, textures 4K).

6. TA FAÇON DE TRAVAILLER
   - De petits commits clairs, poussés souvent. Avant chaque envoi : pnpm typecheck, npx eslint ., npx vitest run apps/client.
     Si un essai rougit, c'est ton changement qui est faux, pas l'essai.
   - Un autre agent peut corriger des défauts sur la branche du jeu : récupère-les avec le git fetch de l'étape 1, puis
     git merge origin/claude/hmm-auvergne-game-uesdlz. Jamais de push forcé.
   - Regarde tes images en grand avant de me les montrer, et refuse-les toi-même si elles ne sont pas au niveau.
   - Sois franc. Si tes outils ne permettent pas le niveau AAA, dis-le, montre jusqu'où tu arrives et ce qui manque.
     Une belle promesse ne me sert à rien, un essai honnête si.
   - Je ne suis pas développeur : réponds-moi en français, court, avec des images.

7. TU T'ARRÊTES LÀ
   Quand la proposition et les cinq pilotes sont prêts, envoie-moi un résumé d'une page, les images avant / après et ta
   recommandation. Puis attends mon accord : tu ne lances pas le reste, et tu ne remplaces rien.
```
