/**
 * Ce que la mini-carte montre du pays connu, et où elle le pose. Du calcul seulement : aucun écran ici.
 *
 * L'ordre d'importance fait foi partout : les biens dessous, puis les combats, les passages, les bourgs, les châteaux,
 * et les héros par-dessus, celui que l'on mène en dernier.
 */
import { discoveredBornes, etageDe, type GameState, type HeroInstance, type PlayerId, type WorldMap } from '@auvergne/engine';
import { proprietaireLieu } from '../carte/pavois.js';
import { ficheDuHeros, ficheDuLieu, forceMediane, type Difficulte, type Fiche, type Regard } from '../screens/estimation.js';

export type Sorte = 'bien' | 'combat' | 'borne' | 'pierre' | 'descente' | 'remontee' | 'insigne' | 'bourg' | 'cite' | 'heros';

export interface Repere {
  sorte: Sorte;
  uid: string;
  /** héros : qui c'est, pour son portrait */
  def?: string;
  /** centre, en cases */
  x: number;
  y: number;
  de: PlayerId | null;
  mien: boolean;
  /** passages : quelqu'un barre la route */
  garde?: boolean;
  /** combats : de 1, une poignée de rôdeurs, à 3, une vraie armée ; les autres valent 1 */
  poids: 1 | 2 | 3;
  /** combats : à un ou deux jours du héros. Au-delà ce ne sont que des points : un héros aguerri, dans un pays découvert, en gagnerait trois cents. */
  pres: boolean;
  /** combats : tout près, et le héros choisi devrait l'emporter. Héros : c'est lui que l'on mène. */
  vif: boolean;
}

/** La force, telle que le joueur la devine, à partir de laquelle une garde passe au cran suivant. */
const CRANS = [5000, 12000] as const;
/** Deux journées de cheval, en cases, à vol d'oiseau. */
export const VOISINAGE = 40;
const GAGNABLE: ReadonlySet<Difficulte> = new Set<Difficulte>(['sans_peril', 'aise', 'favorable']);
const RANG: Record<Sorte, number> = { bien: 0, combat: 1, borne: 2, pierre: 2, descente: 2, remontee: 2, insigne: 3, bourg: 4, cite: 5, heros: 6 };

const regardDe = (g: GameState, monde: WorldMap, moi: PlayerId, heros: HeroInstance | null): Regard => ({ moi, fog: g.players[moi]?.fog ?? null, cols: monde.cols, heros });

/** Tout ce que le joueur a le droit de voir : les lieux des terres connues, et les héros adverses en vue. */
export function reperesDe(g: GameState, monde: WorldMap, moi: PlayerId, heros: HeroInstance | null): Repere[] {
  const regard = regardDe(g, monde, moi, heros);
  const vu = (c: { col: number; row: number }): number => (regard.fog ? regard.fog[c.row * monde.cols + c.col]! : 2);
  const l: Repere[] = [];
  for (const o of Object.values(g.objects)) {
    if (o.spent || !vu(o.at)) continue;
    const de = proprietaireLieu(g, o);
    const r = { uid: o.uid, x: o.at.col + 0.5, y: o.at.row + 0.5, de, mien: de === moi, poids: 1 as const, pres: false, vif: false };
    if (o.kind === 'ville' || o.kind === 'village') l.push({ ...r, sorte: o.kind === 'ville' ? 'cite' : 'bourg' });
    else if (o.kind === 'sceau' || o.kind === 'maison_tresor') l.push({ ...r, sorte: 'insigne' });
    else if (o.kind === 'borne' || o.kind === 'monolithe') l.push({ ...r, sorte: o.kind === 'borne' ? 'borne' : !o.data['portail'] ? 'pierre' : etageDe(monde, o.at) ? 'remontee' : 'descente', garde: Boolean(o.guard?.length) });
    else if (o.guard?.length && !r.mien) {
      const f = ficheDuLieu(g, o, regard);
      const force = forceMediane(f.force);
      const pres = heros !== null && Math.hypot(o.at.col - heros.at.col, o.at.row - heros.at.row) <= VOISINAGE;
      l.push({ ...r, sorte: 'combat', poids: force < CRANS[0] ? 1 : force < CRANS[1] ? 2 : 3, pres, vif: pres && GAGNABLE.has(f.difficulte!) });
    } else if (de || o.kind === 'mine' || o.kind === 'demeure') l.push({ ...r, sorte: 'bien' });
  }
  for (const h of Object.values(g.heroes)) {
    const mien = h.owner === moi;
    if (h.downUntilTurn > g.turn || (!mien && vu(h.at) !== 2)) continue;
    l.push({ sorte: 'heros', uid: h.uid, def: h.def, x: h.at.col + 0.5, y: h.at.row + 0.5, de: h.owner, mien, poids: 1, pres: false, vif: h.uid === heros?.uid });
  }
  return l.sort((a, b) => RANG[a.sorte] - RANG[b.sorte] || Number(a.mien) - Number(b.mien) || Number(a.pres) - Number(b.pres) || Number(a.vif) - Number(b.vif) || a.poids - b.poids || a.y - b.y);
}

/** La même fiche que sur la carte : ce que dit la mini-carte ne la contredit jamais. */
export function ficheDuRepere(g: GameState, monde: WorldMap, moi: PlayerId, heros: HeroInstance | null, r: Repere): Fiche | null {
  const regard = regardDe(g, monde, moi, heros);
  const h = r.sorte === 'heros' ? g.heroes[r.uid] : undefined;
  if (h) return ficheDuHeros(g, h, regard);
  const o = g.objects[r.uid];
  return o ? ficheDuLieu(g, o, regard) : null;
}

/** Un repère posé sur la mini-carte, en points d'écran. */
export interface Pose {
  r: Repere;
  /** le lieu lui-même */
  x: number;
  y: number;
  /** le dessin : au même endroit, sauf l'épingle d'un héros, qui se tient au-dessus */
  cx: number;
  cy: number;
  /** demi-taille du dessin */
  t: number;
  /** combats voisins fondus dans celui-ci */
  autres: Repere[];
}

/** Demi-tailles, sur la petite mini-carte. Un combat trop fort se fait plus discret, un combat lointain n'est qu'un point. */
const TAILLE = { bien: 2.6, combat: [5, 6, 7.4], retrait: [4.2, 4.8, 5.6], lointain: [2, 2.4, 3], borne: 6, pierre: 6.6, descente: 7, remontee: 7, insigne: 6.5, bourg: [8, 9.5], cite: [11, 14], heros: [10, 14] } as const;

/** En dessous de cet écart, deux combats n'en font qu'un à l'écran. */
const SERRE = 7.5;

const tailleDe = (r: Repere): number => {
  if (r.sorte === 'combat') return TAILLE[r.vif ? 'combat' : r.pres ? 'retrait' : 'lointain'][r.poids - 1]!;
  if (r.sorte === 'heros') return TAILLE.heros[Number(r.vif)]!;
  if (r.sorte === 'bourg' || r.sorte === 'cite') return TAILLE[r.sorte][Number(r.mien)]!;
  return TAILLE[r.sorte];
};

/**
 * Pose les repères sur une carte de `w` × `h` points. Les combats trop serrés se fondent en un seul, le plus
 * faisable devant ; les épingles des héros s'écartent les unes des autres et laissent voir le château dessous.
 */
export function poser(reperes: readonly Repere[], cols: number, rows: number, w: number, h: number, echelle = 1): Pose[] {
  const poses: Pose[] = [];
  const combats: Pose[] = [];
  const places: Pose[] = [];
  const en = (r: Repere): Pose => {
    const [x, y] = [(r.x / cols) * w, (r.y / rows) * h];
    return { r, x, y, cx: x, cy: y, t: tailleDe(r) * echelle, autres: [] };
  };
  for (const r of reperes) if (r.sorte === 'bien') poses.push(en(r));
  /* du plus prenable et du plus gros au moindre : c'est le premier posé qui garde la place */
  for (const r of reperes.filter((x) => x.sorte === 'combat').reverse()) {
    const p = en(r);
    const voisin = combats.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.max((q.t + p.t) * 0.82, SERRE * echelle));
    if (voisin) voisin.autres.push(r);
    else combats.push(p);
  }
  poses.push(...combats.reverse());
  for (const r of reperes) {
    if (RANG[r.sorte] < RANG.borne || r.sorte === 'heros') continue;
    const p = en(r);
    /* un château tout au bord reste entier */
    p.cx = Math.min(w - p.t, Math.max(p.t, p.x));
    p.cy = Math.min(h - p.t, Math.max(p.t, p.y));
    poses.push(p);
    places.push(p);
  }
  const heros: Pose[] = [];
  for (const r of reperes.filter((x) => x.sorte === 'heros').reverse()) {
    const p = en(r);
    const dessous = places.find((q) => Math.abs(q.cx - p.x) < q.t + 2 && Math.abs(q.cy - p.y) < q.t + 2);
    const haut = p.t * 1.55 + (dessous ? dessous.t * 0.75 : 0);
    const sens = p.y - haut - p.t < 0 ? 1 : -1;
    for (const ecart of [0, 1, -1, 2, -2, 3, -3]) {
      p.cx = Math.min(w - p.t - 1, Math.max(p.t + 1, p.x + ecart * p.t * 1.7));
      p.cy = Math.min(h - p.t - 1, p.y + sens * haut);
      if (!heros.some((q) => Math.hypot(q.cx - p.cx, q.cy - p.cy) < (q.t + p.t) * 0.85)) break;
    }
    heros.push(p);
  }
  return [...poses, ...heros.reverse()];
}

/** Où mène ce passage, parmi les lieux déjà vus : la jumelle d'une pierre, ou les autres bornes du registre. */
export function arriveesDe(g: GameState, monde: WorldMap, moi: PlayerId, r: Repere): { x: number; y: number }[] {
  const o = g.objects[r.uid];
  const jumelle = r.sorte === 'pierre' ? g.objects[String(o?.data.jumeau)] : undefined;
  const l = jumelle ? [jumelle] : r.sorte === 'borne' ? discoveredBornes(g, moi).filter((b) => b.uid !== r.uid) : [];
  return l.filter((x) => g.players[moi]?.fog[x.at.row * monde.cols + x.at.col]).map((x) => ({ x: x.at.col + 0.5, y: x.at.row + 0.5 }));
}

/** Ce qui se trouve sous le doigt : le dessin du dessus d'abord, puis le combat fondu le plus proche. */
export function toucher(poses: readonly Pose[], x: number, y: number, marge = 3): Repere | null {
  for (let i = poses.length - 1; i >= 0; i--) {
    const p = poses[i]!;
    if (Math.hypot(p.cx - x, p.cy - y) <= p.t + marge) return p.r;
  }
  return null;
}
