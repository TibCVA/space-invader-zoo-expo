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
const METRES_PAR_UNITE = 38;

const IDX = Object.fromEntries(TERRAINS.map((t, i) => [t, i])) as Record<Terrain, number>;

export interface Relief {
  readonly cols: number;
  readonly rows: number;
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
  readonly ponts: { col: number; row: number; angle: number }[];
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
  const a = hachage(i, j) + (hachage(i + 1, j) - hachage(i, j)) * f;
  const b = hachage(i, j + 1) + (hachage(i + 1, j + 1) - hachage(i, j + 1)) * f;
  return a + (b - a) * g;
}

/** Hasard stable attaché à une case. */
export function alea(x: number, y: number, k = 0): number {
  return hachage(x * 7 + k * 131, y * 13 + k * 71);
}

/** Flou gaussien séparable, bords répétés. */
function flou(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 2.5);
  const k: number[] = [];
  let s = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    k.push(v);
    s += v;
  }
  const a = new Float32Array(w * h);
  const b = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) v += src[y * w + Math.min(w - 1, Math.max(0, x + i))]! * k[i + r]!;
      a[y * w + x] = v / s;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = -r; i <= r; i++) v += a[Math.min(h - 1, Math.max(0, y + i)) * w + x]! * k[i + r]!;
      b[y * w + x] = v / s;
    }
  return b;
}

interface Reseau {
  segments: [number, number, number, number][];
  noeuds: Map<number, [number, number]>;
}

/** Relie les cases voisines d'un même réseau par des segments, puis arrondit les coudes. */
function reseau(cols: number, rows: number, est: (i: number) => boolean, lissage: number): Reseau {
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
      const lim = (q: number, c0: number): number => Math.min(c0 + 0.42, Math.max(c0 - 0.42, q));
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
        const px = gx + (bruit2(gx * 0.9, gy * 0.9) - 0.5) * meandre;
        const py = gy + (bruit2(gx * 0.9 + 50, gy * 0.9 + 20) - 0.5) * meandre;
        const t = Math.min(1, Math.max(0, ((px - ax) * ux + (py - ay) * uy) / l2));
        const e = Math.hypot(px - ax - t * ux, py - ay - t * uy);
        const i = y * w + x;
        if (e < d[i]!) d[i] = e;
      }
  }
  return d;
}

export function construireRelief(monde: WorldMap, socles: readonly { col: number; row: number; r: number }[] = [], clairieres: ReadonlySet<number> = new Set()): Relief {
  const { cols, rows, terrain, elevation, flags } = monde;
  const n = cols * rows;
  const est = (t: Terrain) => (i: number) => terrain[i] === IDX[t];
  const pont = (i: number): boolean => (flags[i]! & CELL_BRIDGE) !== 0;

  /* 1. altitude de base, adoucie au-delà de la case pour ôter les marches */
  const alt = new Float32Array(n);
  for (let i = 0; i < n; i++) alt[i] = (elevation[i]! - 500) / METRES_PAR_UNITE;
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
  const eau = reseau(cols, rows, (i) => est('eau')(i) || pont(i), 3);
  const route = reseau(cols, rows, (i) => est('route')(i), 3);
  const chemin = reseau(cols, rows, (i) => est('chemin')(i) || est('route')(i), 3);
  const pw = cols * PEINTURE;
  const ph = rows * PEINTURE;
  const dEau = distances(eau.segments, pw, ph, PEINTURE, 2, 0.55);
  /* une rive n'est jamais tirée au cordeau : anses, langues de terre, largeur qui varie */
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (dEau[i]! < 2) dEau[i] = Math.min(2, Math.max(0, dEau[i]! + (bruit2((x / PEINTURE) * 0.62 + 31, (y / PEINTURE) * 0.62 + 7) - 0.5) * 0.5 + (bruit2((x / PEINTURE) * 2.1, (y / PEINTURE) * 2.1 + 60) - 0.5) * 0.22));
    }
  const dRoute = distances(route.segments, pw, ph, PEINTURE, 0.9, 0.16);
  const dChemin = distances(chemin.segments, pw, ph, PEINTURE, 0.8, 0.26);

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
  const lit = (d: number): number => {
    /* profil de rivière : fond plat, berge douce */
    const t = Math.min(1, Math.max(0, (d - 0.16) / 0.62));
    return (1 - t * t * (3 - 2 * t)) * 0.62;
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
      }
      const niv = base - 0.2 + (bi(ample, cols, rows, cx, cy) - base) * 0.12;
      niveau[y * hc + x] = niv;
      if (de < 1.6) {
        const m = Math.min(1, Math.max(0, (de - 0.5) / 1.1));
        h = (niv + 0.16) * (1 - m) + h * m - lit(de);
      }
      H[y * hc + x] = h;
    }
  /* 5. socles aplanis sous les cités et les lieux */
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
    boucle((i, d) => {
      const w = Math.max(0, 1 - d / R);
      somme += H[i]! * w;
      poids += w;
    });
    const cible = somme / Math.max(poids, 1e-6);
    boucle((i, d) => {
      const t = Math.min(1, Math.max(0, (d - s.r * 0.75) / (R - s.r * 0.75)));
      const m = 1 - t * t * (3 - 2 * t);
      H[i] = H[i]! + (cible - H[i]!) * m;
    });
  }

  /* 6. planches de peinture */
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
      peinture[i * 4 + 3] = 255 * pas(0.25, 0.75, bi(foretD, cols, rows, x / PEINTURE - 0.5, y / PEINTURE - 0.5) + (bruit2(x * 0.16, y * 0.16) - 0.5) * 0.35);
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

  const ponts: Relief['ponts'] = [];
  for (let i = 0; i < n; i++) {
    if (!pont(i)) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    const voie = (dc: number, dr: number): boolean => {
      const j = (r + dr) * cols + c + dc;
      return c + dc >= 0 && c + dc < cols && r + dr >= 0 && r + dr < rows && (est('route')(j) || est('chemin')(j) || pont(j));
    };
    const ew = Number(voie(1, 0)) + Number(voie(-1, 0));
    const ns = Number(voie(0, 1)) + Number(voie(0, -1));
    const d1 = Number(voie(1, 1)) + Number(voie(-1, -1));
    const d2 = Number(voie(1, -1)) + Number(voie(-1, 1));
    const best = Math.max(ew, ns, d1, d2);
    ponts.push({ col: c, row: r, angle: best === ew ? 0 : best === ns ? Math.PI / 2 : best === d1 ? -Math.PI / 4 : Math.PI / 4 });
  }

  const hauteur = (x: number, z: number): number => bi(H, hc, hr, x * FIN, z * FIN);
  return {
    cols,
    rows,
    hauteurs: H,
    hc,
    hr,
    peinture,
    matieres,
    mc,
    mr,
    eauNiveau: niveau,
    ponts,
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
