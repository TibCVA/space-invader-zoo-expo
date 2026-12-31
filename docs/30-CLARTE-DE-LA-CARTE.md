# La carte se lit d'un coup d'œil (cartes `8.0.0-dessous` et `9.0.0-soiree`)

Demande du propriétaire : « de nombreux items sont parfois trop collés les uns aux autres et au château, ce qui rend parfois les actions à faire ou déjà faites pas hyper lisibles ». On a mesuré, puis repris ce que HMM3 et HMM4 font bien.

## De l'air entre les lieux

- `packages/map/src/aerer.ts` écarte les lieux trop proches **avant** l'équilibrage des départs : quatre cases entre deux bâtiments, trois avec un butin ou une compagnie, comptées depuis les murs d'une cité.
- Un château tient trois cases sur trois, un bourg trois sur deux. La porte est au milieu du bord bas ; on n'entre que par-devant. Au fond d'un défilé, la cité se serre pour que l'on passe encore à côté (`empriseDeCite`).
- Rien ne se pose au pied d'une cité, pas même les bourses de l'équilibrage (`respire`). Une route qui passait l'eau de biais reçoit son pont (`jeterLesPonts`).
- Mesure, à deux cases ou moins : de 58 à 61 couples serrés sur la carte 7, de 6 à 9 sur la carte 8 ; de 43 à 57 sur la carte 6, de 5 à 11 sur la carte 9.
- Les cartes 4 à 7 n'ont pas bougé d'une case : une partie commencée garde la sienne.
- Le même pays sort de la même graine quel que soit l'ordre où un appareil bâtit ses cartes : la mémoire des passages (`grande/passages.ts`) est rangée par terrain.

## Un seul langage pour l'œil

| Ce qu'on voit | Ce que cela veut dire |
| --- | --- |
| Anneau plein, presque carré, à la couleur d'un joueur | sa cité |
| Anneau rond à la couleur d'un joueur, avec son drapeau | sa mine, sa demeure |
| Anneau clair en pointillé, drapeau de lin | un lieu encore à prendre |
| Cercle d'or au sol | un butin à ramasser |
| Pastille à coche, lieu endormi | déjà fait |
| Pastille au sablier, lieu endormi | fait, et cela reviendra |
| Pastille au cadenas | fermé : il manque quelque chose (la fiche dit quoi) |
| Cercle brique | une compagnie : il faudra se battre |
| Carré rouge à dents | elle attaque si l'on passe à un pas |
| Flèches vertes | le chemin d'aujourd'hui |
| Flèches orangées et numéro | les jours suivants |
| Cercle d'arrivée à épées | une bataille au bout du chemin |

L'or ne sert qu'au butin, le rouge denté qu'au danger. La portée du jour assombrit à peine ce qui est hors d'atteinte et s'efface derrière un chemin.

## Où cela vit

- L'état d'un lieu vient d'une seule fonction du moteur, `etatDuLieu` (`packages/engine/src/world/etat-lieu.ts`) ; elle ne change aucune règle et ne dit que ce que le joueur sait. Les mots sont dans `apps/client/src/logique/etat-en-mots.ts` : l'étiquette, la fiche et la pancarte disent la même chose.
- Dessin : `carte/butin.ts` (anneaux), `carte/pastilles.ts`, `carte/trace.ts` (chemin), `carte/curseurs.ts` (la souris change selon ce qu'on ferait), `jeu/pancartes.tsx` (tout nommer).
- Alt maintenue, ou le bouton « i » à gauche, nomme tous les lieux à l'écran. Un doigt posé une demi-seconde ouvre la fiche sans bouger le héros.

## Pour qui retouchera ces cartes

Dès qu'une partie s'y joue, une carte ne change plus : on ajoute une version dans `versions.ts`. `packages/map/src/aerer.test.ts` garde les empreintes, l'air, les seuils et l'équité.
