/** Un héros debout se tient toujours là où l'on marche, seul sur sa case, et hors des murs : sans quoi personne ne peut l'attaquer. */
import type { GameState, HeroInstance, MapCoord, WorldMap } from '../types.js';
import { entrerEnCite } from './cites.js';
import { isFootprintBlocked, objectAtCell } from './movement.js';
import { DIRECTIONS, isPassable, sameCoord } from './util.js';

const debout = (s: GameState, h: HeroInstance): boolean => h.downUntilTurn <= s.turn;
const marchable = (s: GameState, w: WorldMap, c: MapCoord): boolean => isPassable(w, c.col, c.row) && !isFootprintBlocked(s, w, c);

/** Vrai si ce héros est à sa place, et attaquable. */
export function dAplomb(s: GameState, w: WorldMap, h: HeroInstance): boolean {
  if (!marchable(s, w, h.at)) return false;
  if (h.inTown) return true;
  return !Object.values(s.towns).some((t) => sameCoord(t.at, h.at)) && !occupant(s, h, h.at);
}

/** La case libre la plus proche à pied de `de` : ni mur, ni porte, ni personne. Du fond d'une cour, on sort par où l'on peut. */
export function caseLibre(s: GameState, w: WorldMap, de: MapCoord, h: HeroInstance): MapCoord | null {
  const pris = new Set(Object.values(s.heroes).filter((x) => x.uid !== h.uid).map((x) => `${x.at.col},${x.at.row}`));
  for (const o of Object.values(s.objects)) if (!o.spent) pris.add(`${o.entrance.col},${o.entrance.row}`);
  /* ni sur une porte, ni sur ses marches : trois héros qui attendent devant un château en murent l'entrée */
  for (const t of Object.values(s.towns)) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) pris.add(`${t.at.col + dc},${t.at.row + dr}`);
  const murs = !marchable(s, w, de);
  const vu = new Set([`${de.col},${de.row}`]);
  const file: MapCoord[] = [de];
  for (const c of file) {
    if (c !== de && marchable(s, w, c) && !pris.has(`${c.col},${c.row}`)) return { col: c.col, row: c.row };
    for (const { dc, dr } of DIRECTIONS) {
      const n = { col: c.col + dc, row: c.row + dr };
      const k = `${n.col},${n.row}`;
      if (vu.has(k) || !(marchable(s, w, n) || (murs && isPassable(w, n.col, n.row)))) continue;
      vu.add(k);
      file.push(n);
    }
  }
  return null;
}

/** Au matin : qui s'est retrouvé dans un mur, sur une porte étrangère ou à deux sur une case fait un pas de côté. Répare aussi les parties commencées. */
export function remettreDAplomb(s: GameState, w: WorldMap, h: HeroInstance): void {
  if (!debout(s, h) || dAplomb(s, w, h)) return;
  const chezLui = Object.values(s.towns).find((t) => sameCoord(t.at, h.at) && t.owner === h.owner && !t.visitingHero);
  if (chezLui) {
    entrerEnCite(s, h, chezLui);
    return;
  }
  /* dans les murs d'un lieu, on ressort du côté de sa porte : derrière, on ne le verrait pas */
  const mur = isFootprintBlocked(s, w, h.at) ? objectAtCell(s, w, h.at) : null;
  const la = caseLibre(s, w, mur?.entrance ?? h.at, h);
  if (!la) return;
  h.at = la;
  h.path = null;
}

/** Qui d'autre se tient debout sur cette case. */
export const occupant = (s: GameState, h: HeroInstance, c: MapCoord): HeroInstance | undefined => Object.values(s.heroes).find((x) => x.uid !== h.uid && debout(s, x) && sameCoord(x.at, c));

/** Pourquoi l'on ne peut pas arriver là par magie, ou `null` : un mur, une porte, une compagnie ou quelqu'un. */
export function refusDArrivee(s: GameState, w: WorldMap, h: HeroInstance, c: MapCoord): string | null {
  if (!marchable(s, w, c)) return 'on ne peut pas prendre pied sur cette case';
  if (Object.values(s.towns).some((t) => sameCoord(t.at, c))) return 'on n’entre pas dans une cité par la fenêtre';
  if (Object.values(s.objects).some((o) => o.guard?.length && !o.spent && sameCoord(o.entrance, c))) return 'la place est gardée';
  if (occupant(s, h, c)) return 'quelqu’un s’y tient déjà';
  return null;
}
