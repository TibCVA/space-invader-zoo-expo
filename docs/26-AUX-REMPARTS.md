# Aux remparts

La défense jouée vaut pour toutes les parties, même commencées avant la V3 ; les raids sont une règle (règles 2).

Quand l'ordinateur attaque un joueur qui est devant l'écran, son tour s'arrête et le joueur choisit : « Défendre », ou
« Laisser faire les capitaines ». En ligne, un cousin attaqué défend aussi en personne (voir plus bas) ; en revanche,
quand c'est l'ordinateur qui attaque, le serveur appelle `jouerTour` sans options et les capitaines défendent.

## Où c'est

- **Qui déranger, et quand** : `packages/bots/src/remparts.ts` (`veutLivrer`). Une cité ou le premier capitaine toujours,
  un second seulement s'il mène une vraie troupe ; trois appels par jour au plus. Le reste se raconte au matin
  (`apps/client/src/jeu/nouvelles.ts`).
- **L'arrêt et la reprise** : `jouerTour(…, { veille, reprise })` rend `attend`. Le magasin (`apps/client/src/state/store.ts`)
  laisse alors passer les ordres de bataille du défenseur (`defenseurAttendu`), et relance l'ordinateur quand elle finit.
  La partie se sauve et se rouvre en plein siège : tout est dans l'état, sauf le compte des appels du jour.
- **L'annonce** : `apps/client/src/jeu/remparts.tsx`. À plusieurs sur le même écran, `Passation` passe d'abord.
- **Les raids** : `packages/bots/src/raids.ts` dit qui part et chez qui, `explore.ts` (rôle `pillard`) ce qu'il vise. Un seul
  par joueur visé, jamais en « Promenade », jamais entre ordinateurs : ils ne feraient que raboter le meilleur.

- **Les assauts de la semaine** (règles 3) : `packages/engine/src/core/assauts.ts`. Dès la deuxième semaine, une bande de
  routiers payée par une maison de l'ordinateur s'annonce le lundi et frappe le mercredi, quand le joueur rend la main :
  `EndTurn` ouvre alors la bataille au lieu de passer le jour, et c'est le joueur actif qui la mène. Rien ne change donc en
  ligne. La bande pèse une part des forces du joueur (`POIDS_BP`, selon le niveau) ; elle pille, elle ne prend rien.
  Repères : une bande par semaine ; avec un joueur qui ne se prépare pas, six à sept sur dix sont repoussées en « Équilibré ».

## Mesurer

```bash
cd apps/worker
npx tsx src/remparts.ts 10                                    # soirées, un joueur défend coup par coup
npx tsx src/remparts.ts 10 --carte 5 --jours 35 --profil equilibre
npx tsx src/soirees.ts 72 --joueur                            # les victoires par niveau, avec un joueur à table
```

À tenir : premier rival en vue avant le quatorzième jour en médiane, une mine reprise moins d'une fois par semaine, aucune
partie bloquée, aucun siège abîmé par une sauvegarde.

## En ligne, un cousin en attaque un autre

Ce n'est pas une règle : cela vaut pour toutes les parties, même commencées. Le moteur n'a pas changé.

- **Qui tient les remparts** : `StoredParty.defense` (`apps/server/src/defense.ts`), posé dès qu'une bataille s'ouvre entre
  deux cousins. `appel` : pas encore de réponse, les capitaines défendent. `range`, puis `tient` : l'attaqué commande.
  `cede` : il laisse faire, et l'on cesse de lui montrer la bataille.
- **Les ordres** : l'attaqué envoie les siens par la route habituelle, `/commande`, bien que ce ne soit pas son tour. Chacun
  ne touche qu'à ses troupes (`refuserTriche`). Ranger ne périme l'écran de personne.
- **Personne n'attend pour toujours** : `DEFENSE` (`packages/protocol/src/parties.ts`) donne 30 s pour répondre à l'appel,
  60 s pour ranger, 75 s par coup. Passé ce délai, le navigateur de l'attaquant joue le capitaine d'en face, et le serveur
  vérifie que c'est bien le coup du moteur. L'attaqué peut reprendre la main à tout moment. Aucune minuterie au serveur.
- **Voir les coups de l'autre** : la réponse de `/etat` et de `/commande` porte `coups`, les ordres pas encore vus. La régie
  (`assister`) les rejoue un par un ; si elle ne retombe pas sur l'état du serveur, elle redresse la bataille telle qu'elle est.
- **Une page ouverte avant la mise à jour** n'envoie pas `x-forez-remparts` : elle n'attendrait pas l'attaqué, donc on ne
  l'appelle pas. Tout se passe comme avant.
