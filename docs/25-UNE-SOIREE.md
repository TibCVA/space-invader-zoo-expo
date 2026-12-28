# Une soirée (carte `6.0.0-soiree`, règles 2)

Deux ou trois maisons, 97 cases sur 83, trente-cinq jours. Au soir du dernier, le meilleur conquérant l'emporte ; avant,
le dernier debout. La grande guerre garde sa carte et sa règle.

## Où c'est

- **Le pays** : `packages/map/src/soiree/`. Une fenêtre de la première carte, à son échelle : sur la grande, les mêmes
  trois capitales ne tiennent pas dans quatre-vingts cases. `fenetre.ts` referme le bord, `lieux.ts` pose et égalise.
- **La règle** : `REGLES[2].soiree` (`packages/engine/src/core/regles.ts`) tient tous les nombres : jours, trêve, barème,
  cité et troupes de départ. `soireeDe(state)` rend `null` pour toute autre partie.
- **Le compte** : `packages/engine/src/world/conquete.ts`. `conquete(state, clan)` donne le total et son détail ligne par
  ligne, `classementDesConquerants(state)` l'ordre, `joursAvantLaFin(state)` ce qu'il reste.
- **L'ordinateur** : `packages/bots/src/soiree.ts`. La dernière semaine il dépense tout et attaque. Avant, il se met en
  route pendant la Trêve pour être devant une capitale le matin où elle tombe (`explore.ts`).
- **Les écrans** : « Comment gagner » (`apps/client/src/jeu/victoire.tsx`) donne les points de chaque clan et leur détail ;
  la tuile et le calendrier, les jours qui restent.
- **La fin**, pour toute partie en règles 2 (`grandeFin`) : les grands tableaux (`apps/client/src/jeu/tableaux.ts`, joués par
  `jouerScene` dans `regie.ts`), l'affiche (`affiche.ts`, nourrie par `packages/engine/src/world/hauts-faits.ts` et
  `logique/prix.ts`), la revanche (`revanche.ts` ; en ligne, `POST /api/parties/:code/revanche`).

Une soirée se crée avec `victory: 'conquerant'` et la carte `CARTE_DE_SOIREE`. Un `conquerant` n'a de sens que là.

## Le compte

Une capitale 10 points, un bourg 5, la Maison du Trésor 5, une mine ou une demeure 1, une bataille gagnée contre un rival 3.
Ni les écus, ni l'armée, ni les bâtiments ne comptent. À égalité : les batailles, puis les cités, puis les lieux ; sinon
celui qui joue le dernier chaque jour.

## Mesurer

```bash
cd apps/worker
npx tsx src/soirees.ts 60 --graine 4242000 --journal s.jsonl   # --maisons 2, --immobile, --profil expert
npx tsx src/soirees.ts lire s.jsonl
npx tsx src/equite.ts 10 --carte 6
```

Relevé entre ordinateurs de tous niveaux, règles de bataille de la V2 :

| | 120 soirées à trois | 20 à deux |
|---|---|---|
| Finies en 35 jours | 100 % | 100 % |
| Dernier debout, ou au moins 10 points d'avance | 88 % | 85 % |
| Premier choc entre rivaux, jour médian | 8 | 11 |
| Victoires Arconsat / Viscomtat / Cervières | 29 / 35 / 36 % | 50 / 36 / 67 % |
| Victoires par clan engagé, Granit / Ermitage | 37 / 29 % | 50 / 50 % |

À trois, graines 4242000 et 9191000, soixante chacune. À deux, chaque maison ne joue qu'une douzaine de soirées : ces
parts-là sont encore grossières. Une maison qui ne sort jamais de chez elle : aucune victoire sur 12 soirées, 5 points
en moyenne contre 70.

L'équité a été réglée sur d'autres graines que ce relevé, avec trois leviers dans `lieux.ts` : les gardes des bourgs, le
col d'une case gardé entre Arconsat et Cervières, et un petit renfort à Cervières, prise entre les deux autres. Ce
réglage dépend des batailles et de l'ordinateur : à refaire quand l'un des deux change.

## Combien de temps à table

Entre ordinateurs, une maison joue 35 tours d'une dizaine d'ordres et livre 25 batailles, dont 11 contre un rival. Une
journée demande autant d'ordres que sur la grande carte, où l'on en joue 148 en médiane. À quatre secondes l'ordre et
en réglant les batailles d'un trait, cela fait une demi-heure par joueur ; en les menant toutes à la main, à une minute
et demie chacune, une heure. Personne n'a encore chronométré une vraie soirée.
