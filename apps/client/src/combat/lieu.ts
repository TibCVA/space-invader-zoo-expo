/** Le champ de bataille est un morceau du pays : on découpe la carte autour du combat, on dégage l'arène et on creuse le relief autour. */
import { REGIONS, TERRAINS, type MapCoord, type RegionId, type Terrain, type WorldMap } from '@auvergne/engine';
import { champDe } from './champs.js';

export const COLS = 46;
export const ROWS = 42;
/** centre de l'arène dans la découpe */
export const CX = COLS / 2;
export const CZ = 25;
/** largeur d'un hexagone, en unités du monde */
export const PAS = 0.46;
export const RAYON_ARENE = 4.7;

/** L'allure du site : ce qui borde l'arène, et ce que l'on voit derrière. */
export type Site = 'pre' | 'lande' | 'foret' | 'roc' | 'lac';

export function siteDe(m: WorldMap, ici: MapCoord, nature: Terrain, region?: RegionId): Site {
  let eau = 0;
  for (let r = -11; r <= -2; r++) for (let c = -8; c <= 8; c++) if (m.terrain[(ici.row + r) * m.cols + ici.col + c] === TERRAINS.indexOf('eau')) eau++;
  /* trois pays où l'on n'est jamais loin de la même chose : la tourbière, la sapinière, la carrière */
  if (nature === 'eau' || nature === 'humide' || eau > 14 || region === 'lac_sagnes') return 'lac';
  if (nature === 'rocher' || nature === 'falaise' || region === 'vollore_pamole') return 'roc';
  if (nature === 'foret' || region === 'coeur_bois_noirs') return 'foret';
  return nature === 'lande' || nature === 'pente' ? 'lande' : 'pre';
}

const marche = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Ondulation lente et sans raccord : assez pour qu'aucune crête ne soit droite. */
const onde = (x: number, y: number): number => (Math.sin(x * 0.53 + y * 0.21) + Math.sin(y * 0.47 - x * 0.31 + 2) + Math.sin(x * 0.19 + y * 0.83 + 4)) / 3;

export function decouper(m: WorldMap, ici: MapCoord, nature: Terrain, region: RegionId, site: Site = siteDe(m, ici, nature, region)): WorldMap {
  const n = COLS * ROWS;
  const terrain = new Uint8Array(n);
  const elevation = new Int16Array(n);
  const flags = new Uint16Array(n);
  const pays = new Uint8Array(n);
  const chez = REGIONS.indexOf(region);
  const { flanc: cotes, fond, bois } = champDe(chez);
  const x0 = Math.floor(ici.col + 0.5 - CX);
  const z0 = Math.floor(ici.row + 0.5 - CZ);
  const src = (c: number, r: number): number => Math.min(m.rows - 1, Math.max(0, r + z0)) * m.cols + Math.min(m.cols - 1, Math.max(0, c + x0));
  const T = (t: Terrain): number => TERRAINS.indexOf(t);
  /* en forêt on se bat dans une clairière : les troupes se détachent sur l'herbe, pas sur l'humus */
  const sol: Terrain = nature === 'eau' || nature === 'falaise' || nature === 'rocher' ? 'pente' : nature === 'route' || nature === 'chemin' || nature === 'foret' ? 'prairie' : nature;
  const centre = m.elevation[Math.min(m.rows - 1, Math.max(0, ici.row)) * m.cols + Math.min(m.cols - 1, Math.max(0, ici.col))]!;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const j = src(c, r);
      const dx = c + 0.5 - CX;
      const dz = r + 0.5 - CZ;
      const d = Math.hypot(dx, dz * 1.15);
      const o = onde(c + x0, r + z0);
      let t = m.terrain[j]!;
      const nom = TERRAINS[t]!;
      if (d < RAYON_ARENE + 0.6) {
        if (nom !== 'route' && nom !== 'chemin') t = T(sol);
      } else if (d < RAYON_ARENE + 2.5 && (nom === 'eau' || nom === 'falaise')) t = T(sol);
      pays[i] = d < 9 + o * 2 ? chez : m.region[j]!;
      /* le téléphone tenu droit regarde d'ouest en est : la caméra a sa place d'un côté, l'horizon de l'autre */
      const trouee = dx > 0 ? 1 - marche(4.2 + dx * 0.12, 1.2 + dx * 0.08, Math.abs(dz + 0.6 + o)) : 1 - marche(4, 1.6, Math.abs(dz));
      const flanc = marche(4.9, 9.5, Math.abs(dx) + o * 1.1) * marche(6, 1, dz) * trouee;
      const derriere = marche(4.6, 10.5, -dz + o * 1.2);
      const lisse = marche(0, 1, (d - RAYON_ARENE) / 9);
      let h = centre + (m.elevation[j]! - centre) * lisse;
      if (d > RAYON_ARENE + 0.5) {
        const vide = nom !== 'eau' && nom !== 'route' && nom !== 'chemin';
        if (site === 'foret') {
          h += derriere * 95 + flanc * 70;
          if (vide && dz < 3.5 && trouee > 0.6) t = T('foret');
        } else if (site === 'roc') {
          h += derriere * (120 + o * 60) + flanc * (105 + o * 50);
          if (vide && dz < 2.5 && d > RAYON_ARENE + 1.1) t = T(o > 0.05 ? 'falaise' : o > -0.3 ? 'rocher' : 'pente');
        } else if (site === 'lac') {
          /* l'eau commence au bord de l'arène et file entre deux rives boisées */
          h += flanc * 75;
          const rive = Math.abs(dx) - 7.4 - o * 1.6 - Math.max(0, -dz - 8) * 0.5;
          /* la rive monte doucement : sans quoi l'eau grimperait avec elle */
          if (dz < -3) h = centre + (h - centre) * marche(0.5, 6, rive);
          if (dz < -4.6 - o * 0.5 && dz > -17 && rive < 0) {
            t = T('eau');
            h = centre - 20;
          } else if (nom === 'eau') h = centre - 20;
          else if (vide && dz < 2.5 && o > -0.1 && trouee > 0.6 && Math.abs(dx) > 6.5) t = T('foret');
        } else {
          /* pré ou lande : l'arène est un replat au-dessus d'une vallée */
          h += flanc * cotes * 78 * (1 - derriere * 0.6) - derriere * fond * (125 - Math.abs(dx) * 5);
          if (vide && dz < 2.5 && trouee > 0.6 && o > (site === 'pre' ? 0.12 : 0.3) + (1 - bois) * 0.45 && (Math.abs(dx) > 6.4 || dz < -9)) t = T('foret');
          else if (vide && site === 'lande' && Math.abs(dx) > 6 && o < -0.35) t = T('rocher');
        }
      }
      if (h > centre) h = centre + (h - centre) * (0.12 + 0.88 * trouee);
      /* pas d'arbre dans la trouée ; et ceux qu'aucune vue ne montre ne coûtent rien : en forêt, les premiers rangs cachent les suivants */
      if (t === T('foret') && (trouee < 0.5 || dx > 15 || dx < -9 - Math.max(0, -dz) * 0.7 || dz < (site === 'foret' ? -9 : -15) || dz > 5)) t = T('prairie');
      terrain[i] = t;
      elevation[i] = Math.round(h);
      flags[i] = d < RAYON_ARENE + 2.5 || t !== m.terrain[j] ? 0 : m.flags[j]!;
    }
  return { ...(m.dessous === 0 ? { dessous: 0 } : {}), cols: COLS, rows: ROWS, terrain, elevation, flags, region: pays, slope: new Uint8Array(n), objectAt: new Uint32Array(n), objects: [], anchors: [] };
}
