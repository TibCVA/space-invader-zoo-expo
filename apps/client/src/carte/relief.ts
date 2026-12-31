/**
 * Le relief : à partir de la grille du moteur (une case = une unité), construit
 * un pays continu — hauteurs, lits de rivière creusés, chemins lissés, masses
 * de forêt. Aucune dépendance au rendu : tout est calculable et testable.
 */
import { CELL_BRIDGE, TERRAINS, type Terrain, type WorldMap } from '@auvergne/engine';

/** échantillons de hauteur par case */
export const FIN = 4;
/** points de peinture par case (chemins, eau, sous-bois) */
export const PEINTURE = 8;
/** côté, en cases, des tuiles par lesquelles le pays se construit et se montre */
export const TUILE = 16;
/** mètres d'altitude par unité, pour une case de `CASE` mètres : une case plus petite garde les mêmes pentes */
const METRES_PAR_UNITE = 38;
const CASE = 108.5;

const IDX = Object.fromEntries(TERRAINS.map((t, i) => [t, i])) as Record<Terrain, number>;

/** jusqu'où la terre se ressent d'un chemin, en cases */
export const LARGE_VOIE = 1.3;
/** Ce que la roche peut monter, par case, entre la voie et la caméra : un peu moins que le regard le plus rasant. */
const PENTE_VUE = 0.62;

/** Un passage sur l'eau : pont de pierre si une route y mène, pierres de gué sinon. */
export interface Pont {
  readonly col: number;
  readonly row: number;
  /** sens de la traversée (rotation autour de la verticale) */
  readonly angle: number;
  readonly pierre: boolean;
  /** milieu du lit et longueur d'une rive à l'autre */
  readonly x: number;
  readonly z: number;
  readonly long: number;
}

export interface Relief {
  readonly cols: number;
  readonly rows: number;
  /** ce qu'une hauteur vaut d'altitude, comparée à la carte de 108,5 m par case */
  readonly echelle: number;
  readonly hauteurs: Float32Array;
  readonly hc: number;
  readonly hr: number;
  /** r chaussée, g chemin, b eau (128 = rive), a sous-bois */
  readonly peinture: Uint8Array;
  /** r lande, g rocher, b humide, a falaise */
  readonly matieres: Uint8Array;
  readonly mc: number;
  readonly mr: number;
  readonly eauNiveau: Float32Array;
  /** sens et vivacité du courant, deux valeurs par case */
  readonly courant: Float32Array;
  /** 1 au milieu d'un chemin, 0 à `LARGE_VOIE` cases et au-delà, aux points de hauteur */
  readonly voisinage: Float32Array;
  readonly ponts: Pont[];
  /** terrains aplanis sous les cités et les lieux : rien ne s'y sème */
  readonly socles: readonly Socle[];
  hauteur(x: number, z: number): number;
  normale(x: number, z: number): [number, number, number];
  peint(x: number, z: number, canal: 0 | 1 | 2 | 3): number;
}

function hachage(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function bruit2(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let f = x - i;
  let g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  const p = hachage(i, j);
  const q = hachage(i, j + 1);
  const a = p + (hachage(i + 1, j) - p) * f;
  const b = q + (hachage(i + 1, j + 1) - q) * f;
  return a + (b - a) * g;
}

/** Hasard stable attaché à une case. */
export function alea(x: number, y: number, k = 0): number {
  return hachage(x * 7 + k * 131, y * 13 + k * 71);
}

/** Flou gaussien séparable, bords répétés. Là où tout vaut `fond` à portée du flou, rien ne bouge : on passe. */
export function flou(src: Float32Array, w: number, h: number, sigma: number, fond = NaN): Float32Array {
  const r = Math.ceil(sigma * 2.5);
  const k = Float64Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) * (i - r)) / (2 * sigma * sigma)));
  const s = k.reduce((x, y) => x + y, 0);
  /* `m` points espacés de `pas`, sur `l` lignes espacées de `saut` */
  const passe = (de: Float32Array, pas: number, m: number, saut: number, l: number): Float32Array => {
    const vers = new Float32Array(w * h);
    for (let o = 0; o < l * saut; o += saut) {
      let dernier = -Infinity;
      for (let i = -r; i < m; i++) {
        if (i + r < m && de[o + (i + r) * pas] !== fond) dernier = i + r;
        if (i < 0) continue;
        let v = 0;
        if (dernier >= i - r) for (let q = 0; q < k.length; q++) v += de[o + Math.min(m - 1, Math.max(0, i + q - r)) * pas]! * k[q]!;
        vers[o + i * pas] = dernier < i - r ? fond : v / s;
      }
    }
    return vers;
  };
  return passe(passe(src, 1, w, w, h), w, h, 1, w);
}

interface Reseau {
  segments: [number, number, number, number][];
  noeuds: Map<number, [number, number]>;
}

/** Relie les cases voisines d'un même réseau par des segments, puis arrondit les coudes. */
function reseau(cols: number, rows: number, est: (i: number) => boolean, lissage: number, ancre: (i: number) => boolean = () => false): Reseau {
  const noeuds = new Map<number, [number, number]>();
  const liens: [number, number][] = [];
  for (let i = 0; i < cols * rows; i++) if (est(i)) noeuds.set(i, [(i % cols) + 0.5, Math.floor(i / cols) + 0.5]);
  const voisins = new Map<number, number[]>();
  for (const i of noeuds.keys()) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
      const c2 = c + dc;
      const r2 = r + dr;
      if (c2 < 0 || c2 >= cols || r2 >= rows) continue;
      const j = r2 * cols + c2;
      if (!noeuds.has(j)) continue;
      /* une diagonale n'a de sens que si aucun détour droit n'existe */
      if (dc !== 0 && dr !== 0 && (noeuds.has(r * cols + c2) || noeuds.has(r2 * cols + c))) continue;
      liens.push([i, j]);
      (voisins.get(i) ?? voisins.set(i, []).get(i)!).push(j);
      (voisins.get(j) ?? voisins.set(j, []).get(j)!).push(i);
    }
  }
  for (let passe = 0; passe < lissage; passe++) {
    const neuf = new Map<number, [number, number]>();
    for (const [i, p] of noeuds) {
      const v = voisins.get(i);
      if (!v || v.length < 2) continue;
      let x = 0;
      let y = 0;
      for (const j of v) {
        x += noeuds.get(j)![0];
        y += noeuds.get(j)![1];
      }
      const cx = (i % cols) + 0.5;
      const cy = Math.floor(i / cols) + 0.5;
      const jeu = ancre(i) ? 0.1 : 0.42;
      const lim = (q: number, c0: number): number => Math.min(c0 + jeu, Math.max(c0 - jeu, q));
      neuf.set(i, [lim(p[0] * 0.45 + (x / v.length) * 0.55, cx), lim(p[1] * 0.45 + (y / v.length) * 0.55, cy)]);
    }
    for (const [i, p] of neuf) noeuds.set(i, p);
  }
  const segments = liens.map(([i, j]) => [...noeuds.get(i)!, ...noeuds.get(j)!] as [number, number, number, number]);
  for (const [i, p] of noeuds) if (!voisins.has(i)) segments.push([p[0], p[1], p[0] + 0.01, p[1]]);
  return { segments, noeuds };
}

/** Distance (bornée à `max`) au réseau, échantillonnée à `res` points par case. */
function distances(segs: Reseau['segments'], w: number, h: number, res: number, max: number, meandre: number): Float32Array {
  const d = new Float32Array(w * h).fill(max);
  const jeu = meandre * Math.SQRT1_2 + 1e-6;
  for (const [ax, ay, bx, by] of segs) {
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - max - meandre) * res));
    const x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + max + meandre) * res));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - max - meandre) * res));
    const y1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + max + meandre) * res));
    const ux = bx - ax;
    const uy = by - ay;
    const l2 = ux * ux + uy * uy || 1e-6;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const gx = x / res;
        const gy = y / res;
        const i = y * w + x;
        /* le méandre ne rapproche jamais de plus que son jeu : inutile de le calculer si un autre segment est déjà plus près */
        const t0 = Math.min(1, Math.max(0, ((gx - ax) * ux + (gy - ay) * uy) / l2));
        const qx = gx - ax - t0 * ux;
        const qy = gy - ay - t0 * uy;
        const seuil = d[i]! + jeu;
        if (qx * qx + qy * qy > seuil * seuil) continue;
        const px = gx + (bruit2(gx * 0.9, gy * 0.9) - 0.5) * meandre;
        const py = gy + (bruit2(gx * 0.9 + 50, gy * 0.9 + 20) - 0.5) * meandre;
        const t = Math.min(1, Math.max(0, ((px - ax) * ux + (py - ay) * uy) / l2));
        const vx = px - ax - t * ux;
        const vy = py - ay - t * uy;
        const e = Math.sqrt(vx * vx + vy * vy);
        if (e < d[i]!) d[i] = e;
      }
  }
  return d;
}

const HUIT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;

/** Une pierre par case de Voronoï : la hauteur du bloc le plus proche. */
function bloc(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let d = 9;
  let v = 0;
  for (let b = -1; b <= 1; b++)
    for (let a = -1; a <= 1; a++) {
      const px = i + a + hachage(i + a + 71, j + b) - x;
      const py = j + b + hachage(i + a, j + b + 37) - y;
      const e = px * px + py * py;
      if (e < d) {
        d = e;
        v = hachage(i + a + 5, j + b + 11);
      }
    }
  return v;
}

/** `coin` : la route saute l'eau en diagonale, entre la case voisine en colonne et la case voisine en ligne. */
interface Traversee {
  readonly chaussee: boolean;
  readonly coin: readonly [number, number] | null;
}

/**
 * Parmi les passages d'un même gué, celui que la route emprunte vraiment porte
 * le pont ; les autres gardent leurs pierres de gué.
 */
function pontsDePierre(cols: number, rows: number, pont: (i: number) => boolean, eau: (i: number) => boolean, voie: (i: number) => number): Map<number, Traversee> {
  const choisis = new Map<number, Traversee>();
  const vus = new Set<number>();
  for (let i = 0; i < cols * rows; i++) {
    if (!pont(i) || vus.has(i)) continue;
    const file = [i];
    vus.add(i);
    let mieux = -1;
    let score = 0;
    let choix: Traversee | null = null;
    for (let q = 0; q < file.length; q++) {
      const c = file[q]! % cols;
      const r = Math.floor(file[q]! / cols);
      const la = (dc: number, dr: number): number => (c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows ? -1 : (r + dr) * cols + c + dc);
      let s = 0;
      let g = 0;
      let coin: Traversee['coin'] = null;
      for (const [dc, dr] of HUIT) {
        const j = la(dc, dr);
        if (j < 0) continue;
        s += voie(j);
        g = Math.max(g, voie(j));
        if (dc && dr && eau(j)) {
          const v = Math.min(voie(la(dc, 0)), voie(la(0, dr)));
          if (v > 0) {
            coin = [dc, dr];
            s += 10 * v;
          }
        }
        if (pont(j) && !vus.has(j)) {
          vus.add(j);
          file.push(j);
        }
      }
      if (s > score) {
        score = s;
        mieux = file[q]!;
        choix = { chaussee: g === 2, coin };
      }
    }
    if (choix) choisis.set(mieux, choix);
  }
  return choisis;
}

/** Un terre-plein sous un lieu ; `aire` : jusqu'où la terre y est battue, qu'on le voie sur le pré comme dans le bois. */
export interface Socle {
  readonly col: number;
  readonly row: number;
  readonly r: number;
  readonly aire?: number;
}

export function construireRelief(monde: WorldMap, socles: readonly Socle[] = [], clairieres: ReadonlySet<number> = new Set()): Relief {
  const { cols, rows, terrain, elevation, flags } = monde;
  const n = cols * rows;
  const est = (t: Terrain) => (i: number) => terrain[i] === IDX[t];
  const pont = (i: number): boolean => (flags[i]! & CELL_BRIDGE) !== 0;

  /* 1. altitude de base, adoucie au-delà de la case pour ôter les marches */
  const echelle = (monde.metresParCase ?? CASE) / CASE;
  const alt = new Float32Array(n);
  for (let i = 0; i < n; i++) alt[i] = (elevation[i]! - 500) / (METRES_PAR_UNITE * echelle);
  const doux = flou(alt, cols, rows, 1.35);
  const ample = flou(alt, cols, rows, 4);

  /* 2. rugosité par nature de terrain */
  const rugosite = new Float32Array(n);
  const roc = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = TERRAINS[terrain[i]!]!;
    rugosite[i] = t === 'falaise' ? 2.1 : t === 'rocher' ? 1.05 : t === 'pente' ? 0.5 : t === 'lande' ? 0.35 : t === 'foret' ? 0.3 : t === 'prairie' ? 0.16 : t === 'humide' ? 0.06 : 0.04;
    roc[i] = t === 'falaise' ? 1 : t === 'rocher' ? 0.55 : 0;
  }
  const rug = flou(rugosite, cols, rows, 0.75);
  const rocs = flou(roc, cols, rows, 0.7);

  /* 3. réseaux : eau (les ponts en font partie), chaussées, chemins */
  const pierres = pontsDePierre(cols, rows, pont, (i) => est('eau')(i) || pont(i), (i) => (est('route')(i) ? 2 : est('chemin')(i) ? 1.5 : 0));
  /* une route qui passe droit par le pont s'y prolonge ; en diagonale, ses deux cases se touchent déjà */
  const droit = (i: number): Traversee | undefined => {
    const t = pierres.get(i);
    return t && !t.coin ? t : undefined;
  };
  const eau = reseau(cols, rows, (i) => est('eau')(i) || pont(i), 3, pont);
  const route = reseau(cols, rows, (i) => est('route')(i) || droit(i)?.chaussee === true, 3, pont);
  const chemin = reseau(cols, rows, (i) => est('chemin')(i) || est('route')(i) || droit(i) !== undefined, 3, pont);
  const pw = cols * PEINTURE;
  const ph = rows * PEINTURE;
  let dEau = distances(eau.segments, pw, ph, PEINTURE, 2, 0.55);
  /* une rive n'est jamais tirée au cordeau : anses, langues de terre, largeur qui varie */
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (dEau[i]! < 2) dEau[i] = Math.min(2, Math.max(0, dEau[i]! + (bruit2((x / PEINTURE) * 0.62 + 31, (y / PEINTURE) * 0.62 + 7) - 0.5) * 0.5 + (bruit2((x / PEINTURE) * 1.9, (y / PEINTURE) * 1.9 + 60) - 0.5) * 0.2));
    }
  /* les coudes s'arrondissent : l'eau use les angles */
  dEau = flou(dEau, pw, ph, 1.9, 2);
  for (let i = 0; i < dEau.length; i++) if (dEau[i]! < 0.5) dEau[i] = Math.max(0, dEau[i]! - (0.5 - dEau[i]!) * 0.35);
  const dRoute = distances(route.segments, pw, ph, PEINTURE, 0.9, 0.16);
  const dChemin = distances(chemin.segments, pw, ph, PEINTURE, LARGE_VOIE, 0.26);

  const foret = new Float32Array(n);
  for (let i = 0; i < n; i++) foret[i] = est('foret')(i) ? (clairieres.has(i) ? 0.12 : 1) : 0;
  const foretD = flou(foret, cols, rows, 0.7);

  const bi = (g: Float32Array, w: number, h: number, x: number, y: number): number => {
    const cx = Math.min(w - 1.001, Math.max(0, x));
    const cy = Math.min(h - 1.001, Math.max(0, y));
    const i = Math.floor(cx);
    const j = Math.floor(cy);
    const f = cx - i;
    const k = cy - j;
    const a = g[j * w + i]!;
    const b = g[j * w + i + 1]!;
    const c = g[(j + 1) * w + i]!;
    const d = g[(j + 1) * w + i + 1]!;
    return a + (b - a) * f + (c + (d - c) * f - a - (b - a) * f) * k;
  };

  /* 4. hauteurs fines */
  const hc = cols * FIN + 1;
  const hr = rows * FIN + 1;
  const H = new Float32Array(hc * hr);
  const niveau = new Float32Array(hc * hr);
  const voisinage = new Float32Array(hc * hr);
  const lit = (d: number): number => {
    /* profil de rivière : fond plat, berge douce */
    const t = Math.min(1, Math.max(0, (d - 0.18) / 0.66));
    return (1 - t * t * (3 - 2 * t)) * 0.66;
  };
  for (let y = 0; y < hr; y++)
    for (let x = 0; x < hc; x++) {
      const gx = x / FIN;
      const gy = y / FIN;
      const cx = gx - 0.5;
      const cy = gy - 0.5;
      const base = bi(doux, cols, rows, cx, cy);
      const r = bi(rug, cols, rows, cx, cy);
      const k = bi(rocs, cols, rows, cx, cy);
      const crete = 1 - Math.abs(bruit2(gx * 0.55, gy * 0.55) * 2 - 1);
      const fin = bruit2(gx * 1.7 + 9, gy * 1.7 + 4) - 0.5;
      const pi = Math.min(ph - 1, Math.round(gy * PEINTURE)) * pw + Math.min(pw - 1, Math.round(gx * PEINTURE));
      const de = dEau[pi]!;
      const plat = Math.min(1, Math.max(0, Math.min(dRoute[pi]! / 0.75, dChemin[pi]! / 0.6, de / 1.6)));
      let h = base + ((crete - 0.45) * r * 1.0 + fin * r * 0.7) * (0.12 + 0.88 * plat);
      /* les rochers se brisent en gradins */
      if (k > 0.02) {
        const pas = 0.55;
        const g = h / pas;
        const f = g - Math.floor(g);
        const gr = (Math.floor(g) + Math.min(1, Math.max(0, (f - 0.35) / 0.3))) * pas;
        h += (gr - h) * Math.min(0.85, k * 1.1) * plat;
        /* et se fendent en blocs, chacun à sa hauteur */
        h += (bloc(gx * 0.95, gy * 0.95) - 0.42) * 0.8 * Math.min(1, k * 1.4) * plat * plat;
      }
      const niv = base - 0.2 + (bi(ample, cols, rows, cx, cy) - base) * 0.12;
      niveau[y * hc + x] = niv;
      voisinage[y * hc + x] = 1 - dChemin[pi]! / LARGE_VOIE;
      if (de < 1.6) {
        const m = Math.min(1, Math.max(0, (de - 0.5) / 1.1));
        h = (niv + 0.16) * (1 - m) + h * m - lit(de);
      }
      H[y * hc + x] = h;
    }
  /* 5. la caméra regarde du sud : la roche qui borde une voie de ce côté-là s'abaisse, sinon un défilé cache et sa route
     et ceux qui la gardent. Le plafond part de la voie et remonte à mesure qu'on s'en éloigne. */
  let vue = new Float32Array(hc).fill(1e6);
  for (let y = 0; y < hr; y++) {
    const suite = new Float32Array(hc);
    for (let x = 0; x < hc; x++) {
      const i = y * hc + x;
      const cote = Math.min(x > 0 ? vue[x - 1]! : 1e6, x < hc - 1 ? vue[x + 1]! : 1e6) + (PENTE_VUE + 1.1) / FIN;
      const cap = Math.min(vue[x]! + PENTE_VUE / FIN, cote);
      if (H[i]! > cap) H[i] = cap;
      const pi = Math.min(ph - 1, Math.round((y / FIN) * PEINTURE)) * pw + Math.min(pw - 1, Math.round((x / FIN) * PEINTURE));
      suite[x] = dChemin[pi]! < 0.12 && dEau[pi]! > 1.2 ? Math.min(cap, H[i]!) : cap;
    }
    vue = suite;
  }
  /* 6. socles aplanis sous les cités et les lieux */
  for (const s of socles) {
    const R = s.r + 0.9;
    const xc = s.col;
    const yc = s.row;
    let somme = 0;
    let poids = 0;
    const boucle = (f: (i: number, d: number) => void): void => {
      for (let y = Math.max(0, Math.floor((yc - R) * FIN)); y <= Math.min(hr - 1, Math.ceil((yc + R) * FIN)); y++)
        for (let x = Math.max(0, Math.floor((xc - R) * FIN)); x <= Math.min(hc - 1, Math.ceil((xc + R) * FIN)); x++) {
          const d = Math.hypot(x / FIN - xc, y / FIN - yc);
          if (d < R) f(y * hc + x, d);
        }
    };
    /* le lit d'une rivière voisine reste une rivière : le terre-plein s'arrête à la rive */
    const sec = (i: number): number => {
      const de = dEau[Math.min(ph - 1, Math.floor(i / hc) * 2) * pw + Math.min(pw - 1, (i % hc) * 2)]!;
      const t = Math.min(1, Math.max(0, (de - 0.6) / 0.35));
      return t * t * (3 - 2 * t);
    };
    boucle((i, d) => {
      /* le niveau se prend au cœur : une falaise au bord du terre-plein ne le soulève pas */
      const w = Math.max(0, 1 - d / Math.min(R, 2)) * (0.02 + sec(i));
      somme += H[i]! * w;
      poids += w;
    });
    const cible = somme / Math.max(poids, 1e-6);
    boucle((i, d) => {
      const t = Math.min(1, Math.max(0, (d - s.r * 0.75) / (R - s.r * 0.75)));
      const m = (1 - t * t * (3 - 2 * t)) * sec(i);
      H[i] = H[i]! + (cible - H[i]!) * m;
    });
  }

  /* 7. planches de peinture */
  const peinture = new Uint8Array(pw * ph * 4);
  const pas = (a: number, b: number, v: number): number => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      peinture[i * 4] = 255 * (1 - pas(0.2, 0.4, dRoute[i]!));
      peinture[i * 4 + 1] = 255 * (1 - pas(0.1, 0.34, dChemin[i]!));
      peinture[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (dEau[i]! - 0.5) * 110));
      const bois = bi(foretD, cols, rows, x / PEINTURE - 0.5, y / PEINTURE - 0.5);
      /* le grain ne se calcule qu'à l'orée : ailleurs il ne change rien */
      peinture[i * 4 + 3] = bois <= 0.075 ? 0 : bois >= 0.925 ? 255 : 255 * pas(0.25, 0.75, bois + (bruit2(x * 0.16, y * 0.16) - 0.5) * 0.35);
    }
  for (const { col, row, aire } of socles) {
    if (!aire) continue;
    for (let y = Math.max(0, Math.floor((row - aire) * PEINTURE)); y <= Math.min(ph - 1, Math.ceil((row + aire) * PEINTURE)); y++)
      for (let x = Math.max(0, Math.floor((col - aire) * PEINTURE)); x <= Math.min(pw - 1, Math.ceil((col + aire) * PEINTURE)); x++) {
        const d = Math.hypot(x / PEINTURE - col, y / PEINTURE - row) / aire + (bruit2(x * 0.3, y * 0.3) - 0.5) * 0.5;
        const g = (y * pw + x) * 4 + 1;
        peinture[g] = Math.max(peinture[g]!, 255 * (1 - pas(0.5, 0.95, d)));
      }
  }
  const mc = cols * 2;
  const mr = rows * 2;
  const matieres = new Uint8Array(mc * mr * 4);
  const grille = (t: Terrain, plus?: Terrain, poids2 = 0.5): Float32Array => {
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) g[i] = est(t)(i) ? 1 : plus && est(plus)(i) ? poids2 : 0;
    return flou(g, cols, rows, 0.55);
  };
  const couches = [grille('lande'), grille('rocher', 'pente', 0.35), grille('humide', 'eau', 0.7), grille('falaise')];
  for (let y = 0; y < mr; y++)
    for (let x = 0; x < mc; x++) for (let k = 0; k < 4; k++) matieres[(y * mc + x) * 4 + k] = 255 * bi(couches[k]!, cols, rows, (x + 0.5) / 2 - 0.5, (y + 0.5) / 2 - 0.5);

  const ponts: Pont[] = [];
  const eauEn = (x: number, z: number): number => bi(dEau, pw, ph, x * PEINTURE, z * PEINTURE);
  for (let i = 0; i < n; i++) {
    if (!pont(i)) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    /* on traverse l'eau de rive à rive : la pente de la distance à l'eau dit où elles sont */
    let xx = 0;
    let zz = 0;
    let xz = 0;
    for (let v = -7; v <= 7; v++)
      for (let u = -7; u <= 7; u++) {
        if (u * u + v * v > 50) continue;
        const x = c + 0.5 + u / PEINTURE;
        const z = r + 0.5 + v / PEINTURE;
        const gx = eauEn(x + 0.1, z) - eauEn(x - 0.1, z);
        const gz = eauEn(x, z + 0.1) - eauEn(x, z - 0.1);
        xx += gx * gx;
        zz += gz * gz;
        xz += gx * gz;
      }
    const a = 0.5 * Math.atan2(2 * xz, xx - zz);
    let ux = Math.cos(a);
    let uz = Math.sin(a);
    let mx = c + 0.5;
    let mz = r + 0.5;
    const coin = pierres.get(i)?.coin;
    if (coin) {
      mx += coin[0] / 2;
      mz += coin[1] / 2;
      ux = -coin[0] * Math.SQRT1_2;
      uz = coin[1] * Math.SQRT1_2;
    } else if (pierres.has(i)) {
      /* la route a son mot à dire, tant qu'elle ne longe pas la rivière */
      let vx = 0;
      let vz = 0;
      for (const [dc, dr] of HUIT) {
        const j = (r + dr) * cols + c + dc;
        if (c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows || !(est('route')(j) || est('chemin')(j))) continue;
        const s = Math.sign(dc * ux + dr * uz) / Math.hypot(dc, dr);
        vx += dc * s;
        vz += dr * s;
      }
      const l = Math.hypot(vx, vz);
      if (l > 0.1 && (vx * ux + vz * uz) / l > 0.45) {
        ux += (vx / l) * 0.8;
        uz += (vz / l) * 0.8;
        const m = Math.hypot(ux, uz);
        ux /= m;
        uz /= m;
      }
    }
    const rive = (s: number): number => {
      let d = 0.3;
      while (d < 1.15 && eauEn(mx + ux * d * s, mz + uz * d * s) < 0.66) d += 0.05;
      return d;
    };
    const d1 = rive(1);
    const d2 = rive(-1);
    const m = (d1 - d2) / 2;
    ponts.push({ col: c, row: r, angle: Math.atan2(-uz, ux), pierre: pierres.has(i), x: mx + ux * m, z: mz + uz * m, long: d1 + d2 });
    /* la case du gué reste praticable à côté du pont : elle garde ses pierres */
    if (coin) ponts.push({ col: c, row: r, angle: Math.atan2(-uz, ux), pierre: false, x: c + 0.5, z: r + 0.5, long: d1 + d2 });
  }

  /* 8. courant : d'une case d'eau à l'autre, du plus haut vers le plus bas */
  const cour = [new Float32Array(n), new Float32Array(n)] as const;
  for (let i = 0; i < n; i++) {
    if (!est('eau')(i) && !pont(i)) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    for (const [dc, dr] of HUIT) {
      const j = (r + dr) * cols + c + dc;
      if (c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows || (!est('eau')(j) && !pont(j))) continue;
      const pente = (doux[i]! - doux[j]!) * 0.6 + (ample[i]! - ample[j]!) * 1.4;
      const s = (Math.sign(pente) * 0.35 + Math.max(-1, Math.min(1, pente * 2.5))) / Math.hypot(dc, dr);
      cour[0][i] = cour[0][i]! + dc * s;
      cour[1][i] = cour[1][i]! + dr * s;
    }
  }
  const [cx, cz] = [flou(cour[0], cols, rows, 1), flou(cour[1], cols, rows, 1)];
  const courant = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    courant[i * 2] = cx[i]!;
    courant[i * 2 + 1] = cz[i]!;
  }

  const hauteur = (x: number, z: number): number => bi(H, hc, hr, x * FIN, z * FIN);
  return {
    cols,
    rows,
    echelle,
    hauteurs: H,
    hc,
    hr,
    peinture,
    matieres,
    mc,
    mr,
    eauNiveau: niveau,
    courant,
    voisinage,
    ponts,
    socles,
    hauteur,
    normale(x, z) {
      const e = 0.3;
      const nx = hauteur(x - e, z) - hauteur(x + e, z);
      const nz = hauteur(x, z - e) - hauteur(x, z + e);
      const l = Math.hypot(nx, 2 * e, nz);
      return [nx / l, (2 * e) / l, nz / l];
    },
    peint(x, z, canal) {
      const px = Math.min(pw - 1, Math.max(0, Math.round(x * PEINTURE)));
      const py = Math.min(ph - 1, Math.max(0, Math.round(z * PEINTURE)));
      return peinture[(py * pw + px) * 4 + canal]! / 255;
    },
  };
}
