# L'arbre des créatures et « Apprendre à jouer »

## L'arbre (`jeu/arbre.tsx`, `logique/arbre.ts`)

La fenêtre « Lever des troupes » est l'arbre : sept rangs, les petits en bas, les gros en haut. Chaque rang montre la
demeure, la créature, son évolution et ce qu'elle y gagne. La jauge compare toutes les créatures à la plus petite
(« vaut 13 Manants »), parce qu'un néophyte ne lit pas six chiffres.

Tout se fait sur place : bâtir la demeure, l'améliorer, promouvoir, recruter, tout recruter. Un rang fermé dit ce qu'il
faut d'abord, et y mène. Les chiffres viennent du moteur et des fiches : rien n'est recopié.

## Apprendre à jouer (`jeu/didacticiel.tsx`, `logique/didacticiel.ts`)

Une vraie partie d'une soirée, contre l'ordinateur prudent, sur la graine 251. Rien n'est joué d'avance : chaque leçon
regarde la partie, dit quoi faire et où, et passe à la suite quand c'est fait. Une leçon sans objet se tait.

- Vingt-six leçons du jour 1 au jour 14 ; entre elles, le chantier du jour, l'embauche, une balade.
- Une consigne à la fois. La flèche se pose sur le vrai bouton ou la vraie case.
- « Passer » et « Quitter la leçon » à tout moment ; on reprend à la bonne page.
- Une partie en cours est d'abord envoyée au serveur ; s'il ne répond pas, on demande.

**À retenir :**

- `didacticiel.test.ts` fait jouer les quatorze jours à un élève qui suit les flèches, et à un autre qui passe tout.
  Si la carte de soirée change de version, c'est lui qui dira si la graine 251 convient encore (`GRAINE`).
- Les flèches visent des repères : `#cite-recruter`, `#y-aller`, `#barre-heros`, `#fin-du-tour`… En renommer un fait
  disparaître la flèche sans rien casser d'autre ; l'essai ne le voit pas.
