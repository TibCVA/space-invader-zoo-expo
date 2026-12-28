/**
 * « Et maintenant ? » : trois buts proches, et ce qu'on a laissé en plan. Lecture seule, pour le
 * carnet de quêtes : rien ici ne modifie l'état, et rien n'y figure que le joueur ignore, sauf la
 * place des cités prises, qui se crie de toute façon aux quatre portes. Jamais leur garnison.
 */
import type { GameState, HeroInstance, HeroUid, MapCoord, MapObject, PlayerId, TownState, WorldMap } from '../types.js';
import { SEALS_REQUIRED, soireeDe } from '../core/index.js';
import { LEDGER_UID, allObjects, dataString, objectName } from './common.js';
import { grandesQuetes } from './grandes-quetes.js';

export interface ButProche {
  genre: 'bourg' | 'sceau' | 'maison' | 'montjoie' | 'adverse';
  nom: string;
  at: MapCoord;
  /** à qui la cité appartient */
  owner?: PlayerId;
  /** jours de marche, celui d'aujourd'hui compris ; `null` quand une garde ou un rival barre la route */
  jours: number | null;
  /** le héros qui y serait le plus tôt */
  avec: HeroUid | null;
}

/** Un héros, et ce que lui coûte chaque case du pays (`champDeMarche`). */
export interface Depart {
  hero: HeroInstance;
  champ: Int32Array;
}

/** Ceux qui peuvent prendre la route. */
export const herosDebout = (state: GameState, p: PlayerId): HeroInstance[] => (state.players[p]?.heroes ?? []).map((u) => state.heroes[u]).filter((h): h is HeroInstance => !!h && h.downUntilTurn <= state.turn);

/** Le bourg libre, le Sceau ou le montjoie, et la cité adverse où l'un de ces héros serait le plus tôt. */
export function butsProches(state: GameState, world: WorldMap, p: PlayerId, departs: readonly Depart[]): ButProche[] {
  const joueur = state.players[p];
  if (!joueur) return [];
  const de = departs[0]?.hero.at ?? state.towns[joueur.towns[0] ?? '']?.at;
  const i = (c: MapCoord): number => c.row * world.cols + c.col;
  const connu = (c: MapCoord): boolean => (joueur.fog[i(c)] ?? 0) !== 0;
  type Lieu = Omit<ButProche, 'jours' | 'avec'>;
  const mesurer = (l: Lieu): ButProche & { rang: number } => {
    /* barré : après tout ce qui s'atteint, le plus près d'abord */
    let out: ButProche & { rang: number } = { ...l, jours: null, avec: null, rang: 1e6 + (de ? Math.max(Math.abs(l.at.col - de.col), Math.abs(l.at.row - de.row)) : 0) };
    for (const { hero: h, champ } of departs) {
      const n = champ[i(l.at)] ?? -1;
      if (n < 0) continue;
      const rang = n <= h.movement ? n / Math.max(1, h.movement) : 1 + (n - h.movement) / Math.max(1, h.movementMax);
      if (rang < out.rang) out = { ...l, jours: Math.max(1, Math.ceil(rang)), avec: h.uid, rang };
    }
    return out;
  };
  const premier = (l: Lieu[]): ButProche[] =>
    l.map(mesurer).sort((a, b) => a.rang - b.rang || (a.nom < b.nom ? -1 : 1)).slice(0, 1).map(({ rang: _rang, ...b }) => b);

  const cites: TownState[] = Object.values(state.towns);
  const lieux = (genre: ButProche['genre'], l: MapObject[]): Lieu[] => l.map((o) => ({ genre, nom: objectName(o), at: o.entrance }));
  const objets = allObjects(state);
  const tresor = grandesQuetes(state, world, p).find((q) => q.id === 'tresor' && !q.gagnant);
  /* une soirée n'a pas de Sceaux : la porte s'ouvre à qui a battu la garde */
  const sceaux = !soireeDe(state) && joueur.seals.length < SEALS_REQUIRED;
  return [
    ...premier(cites.filter((t) => !t.owner && connu(t.at)).map((t) => ({ genre: 'bourg' as const, nom: t.name, at: t.at }))),
    ...premier([
      ...(sceaux ? lieux('sceau', objets.filter((o) => o.kind === 'sceau' && o.owner !== p && connu(o.at))) : lieux('maison', objets.filter((o) => o.kind === 'maison_tresor' && o.owner !== p))),
      ...lieux('montjoie', objets.filter((o) => o.kind === 'obelisque' && tresor?.buts.some((b) => b === o.at))),
    ]),
    ...premier(cites.filter((t) => t.owner && t.owner !== p && state.players[t.owner]?.alive !== false).map((t) => ({ genre: 'adverse' as const, nom: t.name, at: t.at, owner: t.owner! }))),
  ];
}

export interface LaissezPasser {
  couleur: string;
  /** le papier est en poche */
  obtenu: boolean;
  /** bureau et dépôt, si l'on a déjà vu l'endroit */
  bureau: MapCoord | null;
  depot: MapCoord | null;
}

/** Les saisies de la douane encore à reprendre : ce qu'on a vu, ce qu'on a en poche. */
export function laissezPasser(state: GameState, world: WorldMap, p: PlayerId): LaissezPasser[] {
  const fog = state.players[p]?.fog;
  const objets = allObjects(state);
  const vu = (o: MapObject | undefined): MapCoord | null => (o && fog?.[o.at.row * world.cols + o.at.col] ? o.entrance : null);
  return objets
    .filter((o) => o.kind === 'garde_frontiere' && dataString(o, 'bureau'))
    .flatMap((o) => {
      const couleur = dataString(o, 'couleur') ?? '';
      const l = {
        couleur,
        obtenu: state.objects[LEDGER_UID]?.data[`laissezpasser.${couleur}.${p}`] === 1,
        bureau: vu(objets.find((b) => b.kind === 'tente_clef' && b.data.couleur === couleur)),
        depot: vu(o),
      };
      return !(o.spent && l.depot) && (l.obtenu || l.depot || l.bureau) ? [l] : [];
    });
}
