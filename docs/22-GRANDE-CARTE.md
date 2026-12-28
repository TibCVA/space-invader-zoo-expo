# La grande carte (`5.0.0-forez`)

160 cases de large sur 262 de haut : le même pays que la première carte, deux fois plus détaillé, avec cinq bourgs de
plus. Le code est dans `packages/map/src/grande/`. La première carte (`4.0.0-forez`) reste dans `packages/map/src/` :
les parties commencées sur elle s'y terminent.

## Changer de carte

`packages/map/src/versions.ts`, ligne `CARTE_DU_JOUR`. Elle ne concerne que les parties neuves : chaque partie garde sa
`mapVersion` et son monde figé. `?carte=4` ou `?carte=5` dans l'adresse impose une carte pour une partie en solo.

`grande/version.test.ts` verrouille le monde semé. Tout changement qui déplace un lieu change l'empreinte : la relever
exprès, et seulement tant que la carte n'est pas en ligne. Après, il faut une nouvelle version.

## Ce qui n'existe que là

- **Six portes** gardées : on force le passage, ou on fait le tour. Personne n'est jamais enfermé.
- **Trois laissez-passer** : un dépôt des saisies près de chez soi, le bureau qui l'ouvre à trois ou quatre jours.
- **Six paires de pierres levées**, gardées, qui épargnent quatre à huit jours de marche.
- **Huit grands lieux** au bout du pays : quatre repaires à relique, quatre demeures de rang 6 et 7.
- **Cinq aventures à étapes**, vingt rencontres, Mimi et Lilette chaque semaine, les Sceaux et le Grand Livre.
- **Le lundi**, à partir de la troisième semaine, le pays se regarnit.
- **Une trêve** de 8, 14 ou 18 jours selon la durée choisie.

## L'équité des départs

Les cinq capitales sont à leur vraie place : leurs terrains ne se ressemblent pas. C'est le semis qui égalise.

- Chaque lieu posé est porté au compte des départs qui peuvent l'atteindre (`crediter`), et le suivant va au moins
  pourvu (`aServir`). Le compte se tient moitié portes closes, moitié portes forcées.
- Un lieu que plusieurs convoitent ne se garde pas toujours : les trois quarts du compte vont aux chances de le garder.
  Sans cela, La Renaudie, seule au sud, gagnait trois parties sur quatre.
- Le voisinage compte aussi (`VOISINAGE`) : Viscomtat, au carrefour, et Noirétable, à trois jours de Cervières, sont un
  peu mieux servis, La Renaudie un peu moins.
- `boucheLePassage` interdit de poser quoi que ce soit dans un défilé d'une case.

Deux outils pour mesurer, dans `apps/worker` :

```bash
npx tsx src/equite.ts 10 --carte 5       # ce que chaque départ atteint, en vingt secondes
npx tsx src/capitales.ts 40 --carte 5    # qui gagne, sur des parties entières (deux à cinq minutes chacune)
```

Relevé sur la carte mise en service : 36 parties entières entre cinq ordinateurs de même force, toutes finies par conquête.

| Départ | Victoires |
|---|---|
| Cervières | 11 |
| Viscomtat | 7 |
| La Renaudie | 7 |
| Noirétable | 6 |
| Arconsat | 5 |

Un écart de cette taille, sur 36 parties, peut venir du hasard. Il ne prouve pas pour autant l'égalité : 36 parties ne
verraient pas un avantage de quelques points. Ce réglage est aussi le dernier de cinq essayés à la suite, retenu parce que
son relevé était bon ; un nouveau relevé serait sans doute un peu moins flatteur. Les parties durent de 89 à 269 jours,
148 en médiane.

Ce qui reste inégal :

- La Renaudie a moins de coffres à quatre jours (13, contre 22 à Noirétable), et bien moins de lieux à sept jours.
- **Les deux camps ne se valent pas.** L'Ermitage gagne 7 fois sur 88, le Granit 29 fois sur 92. L'écart existait sur la
  première carte (15 % contre 24 %) et se creuse sur la grande. La cause n'est pas connue : les troupes elles-mêmes, ou
  la façon dont l'ordinateur s'en sert. Le partage de la carte n'y change rien.

Ce sont des ordinateurs : des joueurs jouent autrement.

## Ce que l'ordinateur ne sait pas faire

Il ignore les laissez-passer et les dépôts des saisies : seul un joueur en profite.
