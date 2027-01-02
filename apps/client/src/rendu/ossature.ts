/**
 * Donne un squelette à un cavalier en volume (`cavalier.ts`). Ses articulations sont relevées à la main sur sa forme
 * (`cavaliers-os.json`, voir `tools/figures3d/articuler.py`) : ce fichier en fait des os aux mêmes noms que ceux des créatures,
 * pour que les mêmes mouvements (`mouvements.ts`) le fassent galoper, respirer, tourner la tête ; puis il dit à quels os tient
 * chaque point de sa forme. Tout se calcule une fois, au chargement : rien de plus à télécharger.
 */
import type { Os } from './squelette.js';

/** x vers l'avant, y en haut, z vers son flanc droit, et la demi-épaisseur de la chair. */
type Point = readonly [x: number, y: number, z: number, r: number];
export interface Releve {
  readonly points: Readonly<Record<string, Point>>;
  /** le bras qui tient son arme, son bâton ou sa lanterne */
  readonly main?: 'd' | 'g';
  /** cornes, bois, longues oreilles : des lignes brisées, chacune d'un seul tenant */
  readonly cornes?: readonly (readonly Point[])[];
}
interface Troncon {
  readonly os: number;
  readonly a: Point;
  readonly b: Point;
}
export interface Ossature {
  readonly os: readonly Os[];
  /** ce dont chaque os est fait : d'une à plusieurs pièces */
  readonly troncons: readonly Troncon[];
  /** à quelle hauteur le peintre a laissé chaque pied */
  readonly sol: Readonly<Record<string, number>>;
}

const { min, max, exp, sqrt } = Math;

/** Les os d'un cavalier, du bassin de sa monture au bout de sa cape. */
export function dresser(r: Releve): Ossature {
  const p = r.points;
  const os: Os[] = [];
  const troncons: Troncon[] = [];
  const rang = (nom: string): number => os.findIndex((o) => o[0] === nom);
  const rond = (x: number): number => Math.round(x * 1e4) / 1e4;
  /** Un os, d'un ou de plusieurs morceaux rigides ; il se plie au début du premier. */
  const poser = (nom: string, parent: string | null, ...pieces: readonly (readonly [Point | undefined, Point | undefined])[]): void => {
    const bons = pieces.filter((q): q is readonly [Point, Point] => Boolean(q[0] && q[1]));
    const o = parent === null ? -1 : rang(parent);
    if (bons.length < pieces.length || !bons.length || (parent !== null && o < 0)) return;
    const [a, b] = [bons[0]![0], bons[bons.length - 1]![1]];
    const gros = bons.reduce((s, [x, y]) => s + x[3] + y[3], 0) / (bons.length * 2);
    for (const [x, y] of bons) troncons.push({ os: os.length, a: x, b: y });
    os.push([nom, o, rond(a[0]), rond(a[1]), rond(a[2]), rond(b[0]), rond(b[1]), rond(b[2]), rond(gros)]);
  };
  const chaine = (nom: string, parent: string, points: string): void => {
    for (let i = 1; p[`${points}${i + 1}`]; i++) poser(i > 1 ? `${nom}${i}` : nom, i > 1 ? (i > 2 ? `${nom}${i - 1}` : nom) : parent, [p[`${points}${i}`], p[`${points}${i + 1}`]]);
  };
  poser('bassin', null, [p['croupe'], p['dos']]);
  poser('torse', 'bassin', [p['dos'], p['garrot']]);
  poser('cou', 'torse', [p['garrot'], p['cou']]);
  poser('cou2', 'cou', [p['cou'], p['tete']]);
  poser('tete', 'cou2', [p['tete'], p['museau']]);
  for (const c of 'dg') {
    poser(`cuisse_${c}`, 'bassin', [p[`hanche_${c}`], p[`genou_${c}`]]);
    poser(`jambe_${c}`, `cuisse_${c}`, [p[`genou_${c}`], p[`jarret_${c}`]]);
    poser(`canon_${c}`, `jambe_${c}`, [p[`jarret_${c}`], p[`cheville_${c}`]]);
    poser(`pied_r${c}`, `canon_${c}`, [p[`cheville_${c}`], p[`griffes_${c}`]]);
    poser(`bras_${c}`, 'torse', [p[`epaule_${c}`], p[`coude_${c}`]]);
    poser(`avant_${c}`, `bras_${c}`, [p[`coude_${c}`], p[`poignet_${c}`]]);
    poser(`pied_a${c}`, `avant_${c}`, [p[`poignet_${c}`], p[`doigts_${c}`]]);
  }
  chaine('queue', 'bassin', 'queue');
  poser('tronc', 'torse', [p['selle'], p['nuque']]);
  poser('chef', 'tronc', [p['nuque'], p['casque']]);
  for (const c of 'dg') {
    poser(`haut_${c}`, 'tronc', [p[`epaule_c${c}`], p[`coude_c${c}`]]);
    poser(`poing_${c}`, `haut_${c}`, [p[`coude_c${c}`], p[`main_c${c}`]]);
    poser(`serre_${c}`, `poing_${c}`, [p[`main_c${c}`], p[`doigts_c${c}`]]);
    /* ses jambes sont à la selle : un seul bloc avec le dos de la bête */
    poser(`etrier_${c}`, 'torse', [p[`cuisse_c${c}1`], p[`cuisse_c${c}2`]], [p[`cuisse_c${c}2`], p[`cuisse_c${c}3`]]);
  }
  poser('arme', rang(`serre_${r.main}`) < 0 ? 'tronc' : `serre_${r.main}`, [p['arme1'], p['arme2']]);
  chaine('cape', 'tronc', 'cape');
  for (const [k, l] of (r.cornes ?? []).entries()) poser(`bois_${k}`, 'tete', ...l.slice(1).map((b, i) => [l[i], b] as const));

  const pieds = os.filter((o) => o[0].startsWith('pied_'));
  const bas = (o: Os): number => o[6] - o[8];
  const terre = min(...pieds.map(bas));
  return { os, troncons, sol: Object.fromEntries(pieds.map((o) => [o[0], rond(bas(o) - terre)])) };
}

/** Ce qui est mince ou rigide : on y tient tout entier, ou pas du tout. */
const RAIDES = /^(arme|bois)/;
/** De combien d'épaisseurs on éloigne d'une cape ce qui n'est pas de l'étoffe. */
const CHAIR = 1.4;
const TOURS = 3;

/**
 * À quels os tient chaque point : le plus proche, rapporté à sa grosseur, et ses voisins d'articulation ; puis chaque point
 * s'accorde un peu à ceux qu'il touche, pour qu'un pli soit rond. Quatre os et quatre parts par point.
 */
export function tenir(pos: ArrayLike<number>, etoffe: (i: number) => number, faces: ArrayLike<number>, { os, troncons }: Ossature): { os: Uint8Array; parts: Uint8Array } {
  const [n, N] = [pos.length / 3, os.length];
  let w = new Float32Array(n * N);
  const noms = os.map((o) => o[0]);
  const raide = noms.map((x) => RAIDES.test(x));
  const cape = noms.map((x) => x.startsWith('cape'));
  /* les os qui partagent une articulation */
  const lie = os.map((_, i) => os.map((q, j) => i === j || (!raide[i] && !raide[j] && (q[1] === i || os[i]![1] === j))));
  const d = new Float32Array(N);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!];
    d.fill(1e9);
    for (const { os: o, a, b } of troncons) {
      const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const t = min(1, max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / max(1e-9, ux * ux + uy * uy + uz * uz)));
      const [ex, ey, ez] = [x - a[0] - t * ux, y - a[1] - t * uy, z - a[2] - t * uz];
      d[o] = min(d[o]!, sqrt(ex * ex + ey * ey + ez * ez) / (a[3] * (1 - t) + b[3] * t));
    }
    const drap = etoffe(i);
    let chef = 0;
    for (let k = 0; k < N; k++) {
      if (cape[k]) d[k]! += CHAIR * (1 - drap);
      if (d[k]! < d[chef]!) chef = k;
    }
    const pres = d[chef]!;
    for (let k = 0; k < N; k++) if (lie[chef]![k]) w[i * N + k] = exp((-3.2 * (d[k]! - pres)) / max(0.35, pres));
  }
  for (let tour = 0; tour < TOURS; tour++) {
    const s = Float32Array.from(w);
    for (let f = 0; f < faces.length; f += 3)
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const [i, j] = [faces[f + a]! * N, faces[f + b]! * N];
        for (let k = 0; k < N; k++) {
          s[i + k]! += w[j + k]! * 0.35;
          s[j + k]! += w[i + k]! * 0.35;
        }
      }
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let k = 0; k < N; k++) t += s[i * N + k]!;
      for (let k = 0; k < N; k++) s[i * N + k]! /= t;
    }
    w = s;
  }
  const [num, parts] = [new Uint8Array(n * 4), new Uint8Array(n * 4)];
  for (let i = 0; i < n; i++) {
    const l = w.subarray(i * N, i * N + N);
    let total = 0;
    const choix: [number, number][] = [];
    for (let c = 0; c < 4; c++) {
      let m = -1;
      for (let k = 0; k < N; k++) if (l[k]! > 0.004 && (m < 0 || l[k]! > l[m]!)) m = k;
      if (m < 0) break;
      choix.push([m, l[m]!]);
      total += l[m]!;
      l[m] = 0;
    }
    let reste = 255;
    for (const [c, [k, v]] of choix.entries()) {
      num[i * 4 + c] = k;
      const q = c ? Math.round((v / total) * 255) : 0;
      parts[i * 4 + c] = q;
      reste -= q;
    }
    parts[i * 4] = reste;
  }
  return { os: num, parts };
}
