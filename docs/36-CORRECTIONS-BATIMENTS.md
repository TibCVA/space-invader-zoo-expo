# Les bâtiments au téléphone

Les deux colonnes utilisent `?refonte=1`. À gauche, la version `4142ff5`. À droite, les corrections locales. Les anciens modèles, les premières variantes et les peintures sont conservés. Aucune modification des cartes, des règles, des troupes ou des sauvegardes.

## Ce qui change à l’écran

| Repères | Avant et après | Détail à regarder |
| --- | --- | --- |
| 11, 5, 3 | [Chemins](reference/refonte-3d/corrections/carte.webp) | Flèche noire sur le linteau, cascade entre les draps et tour sans lucarne. |
| 1, 7, 4 | [Toits](reference/refonte-3d/corrections/toits.webp) | Faîtages d’origine de l’auberge et du moulin, rives sous les pentes et ardoises gris-brun. |
| 2, 9 | [Granit](reference/refonte-3d/corrections/granit.webp) | Une petite lucarne par tour, enfoncée dans le toit. La pierre à droite de la porte sort du noir. |
| 8, 10, 12 | [Ermitage et Fades](reference/refonte-3d/corrections/clans.webp) | Les filets suivent les arêtes. Les toits des Fades prennent pour référence le cuivre du siège. |
| 6 et porte | [Siège](reference/refonte-3d/corrections/siege.webp) | Les bannières turquoise encadrent le cintre. De nuit, les pieds des remparts restent dans l’ombre. |
| Autres angles | [Détails](reference/refonte-3d/corrections/details.webp) | Entrée vue du dessus et rempart séparé des tours pour examiner les ombres. |

[Carte en partie](reference/refonte-3d/corrections/jeu-ville.webp) · [Siège en partie](reference/refonte-3d/corrections/jeu-siege.webp)

Chromium local, téléphone simulé, rendu logiciel. Les plans rapprochés utilisent l’atelier Three.js du jeu en qualité haute, à 390 points de large. Le siège est placé à l’altitude du terrain de combat. Les prises avec les commandes du jeu utilisent la qualité moyenne en 390 × 844 et 844 × 390. Les deux colonnes partagent le même cadrage et la même heure. Les vues en partie proviennent de sessions distinctes, certains compteurs animés peuvent se décaler. La fluidité sur iPhone reste à vérifier.

## Chargement et mémoire

- À 1 Mbit/s, cache vide, qualité haute, j’ai chargé ensemble une cité du Granit, l’auberge et le moulin dans le navigateur avec les modules du jeu. Le premier essai sur `4142ff5` a dépassé les 30 secondes et repris les textures simples. Les volumes habituels sont apparus au bout de 44 secondes. Dans la version corrigée, le second fichier haute définition a fini son transfert après 34 secondes et les trois lieux ont reçu leur relief. Le banc isole les bâtiments du chargement du reste de la partie. Ces durées ne mesurent donc pas le lancement du jeu.
- Les deux textures communes n’ont plus de limite de temps. Un échec réseau réel conserve la voie de secours en qualité simple. Après la pose, chaque complément peut arriver séparément. Les pièces d’une même cité arrivées dans la même image sont refondues ensemble. Les tours et le rempart utilisent toujours un seul appel de dessin pour la cité terminée.
- En bloquant le complément des tours du Granit, trois cités ont reçu leurs autres pièces. Après l’expiration de cette seule requête, une quatrième pose a réutilisé le repli. Total sur la visite, une demande du complément et un avertissement. Recharger la page ouvre une nouvelle visite.
- Les murs détruits sont libérés après leur chute. Le battant tombé reste avec les gravats. Les matières et les géométries partagées restent disponibles.
- En excluant le sous-dossier de la refonte, les fichiers habituels ont la même empreinte `eca796bf` avant et après les 14 ajouts. L’empreinte de la variante passe de `86cb3b48` à `12567cee`. La première installation de ce calcul change une fois l’adresse des modèles habituels. Les retouches suivantes de la seule variante la laisseront intacte.
- Le lecteur glTF se trouve dans le module chargé à la demande de l’interprète. Le fichier Three.js préchargé passe de 666 877 à 622 340 octets avant compression. Les 87 volumes sélectionnés par la variante passent de 886 024 à 864 851 octets, sans nouvelle texture. Le dépôt garde les deux éditions.

## Fabrication

Les quatorze tirages sont dans `apps/client/public/modeles/refonte/reprises/`. Ils reprennent les matériaux et tracés du jeu, sans apport extérieur. Les deux outils ajoutés utilisent l’environnement Python existant de l’atelier. Depuis la racine du dépôt, les commandes de reproduction sont les suivantes.

```sh
OPENBLAS_NUM_THREADS=1 python tools/forez3d/lieux_repris.py
OPENBLAS_NUM_THREADS=1 python tools/forez3d/cites_reprises.py
OPENBLAS_NUM_THREADS=1 python tools/forez3d/cites_reprises.py --masques > /tmp/masques.json
```

Le dernier fichier se compare à `apps/client/src/rendu/refonte/coulisses-reprises.json`. Les cinq relevés du Granit ne valent que pour ces nouveaux tirages. Les relevés de la première édition restent dans `coulisses.json`.
