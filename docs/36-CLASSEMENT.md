# Le nom, le pays et le classement mondial

## Ce que voit le joueur

- **Avant la première partie**, seul ou en ligne, le jeu demande un nom de joueur et un pays. Regarder l'accueil, les règles, le codex ou le classement ne demande rien.
- Un lien reçu par WhatsApp garde son chemin : on dit son nom, puis on arrive à la table.
- **Sur l'accueil**, une plaque montre les trois premiers et sa propre place. Elle mène au tableau complet : le monde, ou son pays.
- **À la fin d'une partie**, l'écran dit combien de points elle rapporte, pourquoi, et la place qu'on occupe.
- Plusieurs appareils pour un même joueur : « Jouer sur un autre appareil » donne un code de six signes, valable quinze minutes et une seule fois.
- On change de nom ou de pays quand on veut, et on se retire du classement en deux gestes.

## Le barème

Chaque maison laissée derrière soi à la fin rapporte des points.

| Maison battue | Points |
|---|---|
| ordinateur Promenade | 10 |
| ordinateur Chevalier | 20 |
| ordinateur Baron | 30 |
| ordinateur Comte | 50 |
| un vrai joueur, en ligne | 60 |

Une victoire double le total. La grande guerre le double encore, car elle dure bien plus qu'une soirée.

Ne rapportent rien : une partie de moins de huit jours, une maison éteinte à la fin, le siège de dix minutes, une partie à plusieurs sur le même écran (on ne sait pas à qui donner les points), un adversaire qui est soi-même sur un autre appareil. Une même partie compte une fois par joueur ; rejouée contre l'ordinateur, la meilleure reste.

Perdre compte aussi, pour zéro point : la partie entre dans le « x victoires sur y », y compris quand sa maison tombe devant deux ordinateurs encore debout.

Qui donne son nom après coup retrouve les parties finies que le serveur a encore.

## Ce que vaut ce classement

- **En ligne**, le serveur joue et juge chaque coup : le compte est sûr.
- **Contre l'ordinateur**, la partie se joue sur l'appareil. Le serveur relit l'état final, vérifie son empreinte, calcule lui-même les points, et exige d'avoir vu la partie durer au moins cinq minutes, ou, si elle arrive d'un coup après un trajet sans réseau, un journal d'au moins deux ordres par jour. Cela écarte les maladresses et les petits malins, pas un informaticien décidé à fabriquer une fausse partie.

## Quand le réseau manque

- Le nom est pris sur l'appareil tout de suite et part au serveur plus tard. Un jeton tiré sur place accompagne l'inscription : si la réponse se perd, le même envoi refait retrouve le même joueur au lieu de buter sur son propre nom.
- Les parties finies sans réseau attendent sur l'appareil (`auvergne.a-compter.v1`), toutes, et partent au retour à l'accueil. Une panne du serveur (429, 5xx) ne les efface jamais ; seul un vrai refus le fait.
- Deux appareils nommés séparément se rejoignent par le code : les points s'additionnent, chaque partie une seule fois.

## Ce qui est gardé, et ce qui est public

Public : le nom, le pays, les points, le nombre de parties et de victoires, et seulement à partir de la première partie finie. L'écran le dit, et conseille un prénom ou un surnom plutôt qu'un nom de famille. Gardé au serveur et jamais montré : le lien entre les appareils d'un même joueur. Rien d'autre n'est demandé : ni adresse, ni mot de passe.

## Où cela se trouve

| Sujet | Fichier |
|---|---|
| Règles des noms, liste des pays, barème | `packages/protocol/src/joueurs.ts` |
| Calcul des points, lecture du tableau | `apps/server/src/classement.ts` |
| Adresses du serveur | `apps/server/src/routes/joueurs.ts` |
| Stockage (mémoire, fichier, Postgres) | `apps/server/src/storage/joueurs.ts`, `postgres.ts` |
| Nom gardé sur l'appareil, envoi différé sans réseau | `apps/client/src/online/joueur.ts` |
| Formulaire | `apps/client/src/jeu/joueur.tsx` |
| Plaque de l'accueil, page, points de fin | `apps/client/src/jeu/classement.tsx` |
| La question posée avant de jouer | `apps/client/src/App.tsx` (`POUR_JOUER`) |
| Drapeaux | `apps/client/public/img/drapeaux/` (voir `SOURCE.md`) |
