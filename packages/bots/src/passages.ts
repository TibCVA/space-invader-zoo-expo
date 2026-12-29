/**
 * Les pierres levées, vues par l'ordinateur : un pas ici, et l'on est là-bas.
 *
 * `champDeMarche` mesure à pied. Ici on y ajoute ce qu'on gagne à toucher une pierre dont on connaît déjà la jumelle :
 * le coût pour y aller, puis la marche de l'autre côté. Les descentes du souterrain en sont, et relient les deux étages. Une pierre jamais touchée garde son secret, comme pour un joueur.
 */
import { aguets, champDeMarche, type GameState, type HeroInstance, type MapCoord, type WorldMap } from '@auvergne/engine';

/** On ne traverse pas le pays pour prendre un raccourci : deux journées et demie de marche au plus. Une descente n'en est pas un : c'est la seule porte. */
const DETOUR_MAX = 25;

export interface ChampDuPays {
  /** points de marche vers chaque case, -1 hors d'atteinte */
  cout: Int32Array;
  /** la pierre par où passer pour atteindre cette case, ou `null` si l'on y va à pied */
  par(i: number): MapCoord | null;
}

/** L'autre côté de chaque pierre, mesuré une fois par héros et par tour. */
export type Ailleurs = Map<string, Int32Array>;

export function champDuPays(state: GameState, world: WorldMap, hero: HeroInstance, ailleurs: Ailleurs = new Map()): ChampDuPays {
  const fog = state.players[hero.owner]!.fog;
  const pied = champDeMarche(world, state, hero, fog);
  const case_ = (c: MapCoord): number => c.row * world.cols + c.col;
  const ici = case_(hero.at);
  const portee = Math.trunc((Math.max(1, hero.movementMax) * DETOUR_MAX) / 10);
  const guettees = aguets(world, state, hero, fog);
  const pierres = Object.values(state.objects)
    .filter((o) => o.kind === 'monolithe' && !o.guard?.length && !guettees.has(case_(o.entrance)) && o.visitedBy?.includes(hero.owner))
    .map((o) => ({ o, jumelle: state.objects[String(o.data.jumeau ?? '')], c: pied[case_(o.entrance)]! }))
    .filter((p) => p.jumelle && p.c >= 0 && (p.c <= portee || p.o.data.portail === true) && case_(p.o.entrance) !== ici)
    .sort((a, b) => a.c - b.c || (a.o.uid < b.o.uid ? -1 : 1));
  if (!pierres.length) return { cout: pied, par: () => null };

  const cout = pied.slice();
  const via = new Uint8Array(pied.length);
  pierres.forEach(({ o, jumelle, c }, k) => {
    const clef = `${hero.uid}:${o.uid}`;
    let la = ailleurs.get(clef);
    if (!la) ailleurs.set(clef, (la = champDeMarche(world, state, { ...hero, at: jumelle!.entrance }, fog)));
    for (let i = 0; i < cout.length; i++) {
      if (la[i]! < 0 || (cout[i]! >= 0 && cout[i]! <= c + la[i]!)) continue;
      cout[i] = c + la[i]!;
      via[i] = k + 1;
    }
  });
  return { cout, par: (i) => (via[i] ? pierres[via[i]! - 1]!.o.entrance : null) };
}
