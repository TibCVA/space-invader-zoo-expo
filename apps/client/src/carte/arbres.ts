/**
 * Les arbres du pays, poussés à la graine : un tronc, des branches maîtresses, et au bout de
 * chacune une masse de feuillage. Chaque ramure porte la lumière de sa masse et l'ombre des autres.
 * Hauteur 1 pour tous ; `foret.ts` les met à l'échelle. Les dessins viennent de `tools/lieux3d/arbres.py`.
 */
import * as THREE from 'three';
import { alea } from './relief.js';

/** 0 : de près ; 1 : à mi-distance et sur téléphone ; 2 : au loin. */
export type Detail = 0 | 1 | 2;
type V3 = readonly [number, number, number];

/** cases de la planche, en pixels de 1024 */
const CASES = { hetre: [0, 0, 384, 384], chene: [384, 0, 768, 384], bouleau: [0, 384, 384, 768], pin: [384, 384, 768, 768], sapin: [768, 0, 1024, 512], dense: [768, 512, 1024, 768] } as const;
type Case = keyof typeof CASES;
const LISSE = 0;
const RUDE = 1;
const BLANCHE = 2;
const ROUSSE = 3;

const borne = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mele = (a: number, b: number, t: number): number => a + (b - a) * t;

class Plant {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly bois: number[] = [];
  private readonly feuilles: number[][] = [];

  private sommet(p: V3, n: V3, u: number, v: number, c: V3): number {
    const l = Math.hypot(...n) || 1;
    this.pos.push(...p);
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uv.push(u / 1024, 1 - v / 1024);
    this.col.push(...c);
    return this.pos.length / 3 - 1;
  }

  /** Un tronc ou une branche le long d'un chemin ; `mousse` verdit le dessus. */
  tube(chemin: readonly V3[], rayons: readonly number[], cotes: number, ecorce: number, clair: (y: number) => number, mousse = 0): void {
    let avant = -1;
    chemin.forEach((p, i) => {
      const a = chemin[Math.max(0, i - 1)]!;
      const b = chemin[Math.min(chemin.length - 1, i + 1)]!;
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const n1 = new THREE.Vector3(0.12, 0.21, 0.97).cross(t).normalize();
      const n2 = t.clone().cross(n1);
      const debut = this.pos.length / 3;
      for (let k = 0; k <= cotes; k++) {
        const ang = (k / cotes) * Math.PI * 2;
        const n = n1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(n2, Math.sin(ang));
        const o = clair(p[1]);
        const m = mousse * borne(n.y * 0.9 + 0.25, 0, 1);
        const r = rayons[i]!;
        this.sommet([p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r], [n.x, n.y, n.z], ecorce * 256 + 5 + (k / cotes) * 246, 1018 - (i / (chemin.length - 1)) * 244, [o * mele(1, 0.62, m), o * mele(1, 1.15, m), o * mele(1, 0.42, m)]);
      }
      if (avant >= 0) for (let k = 0; k < cotes; k++) this.bois.push(avant + k, avant + k + 1, debut + k, debut + k, avant + k + 1, debut + k + 1);
      avant = debut;
    });
  }

  /** Une ramure : un carré posé dans l'espace, dont la lumière suit la masse et non le plan. */
  carte(centre: V3, plan: THREE.Vector3, tour: number, l: number, h: number, c: Case, normale: (p: V3) => V3, teinte: (p: V3) => V3, quart = -1): void {
    let [u0, v0, u1, v1]: readonly number[] = CASES[c];
    if (quart >= 0) {
      /* un quart de planche : trois ou quatre houppes d'aiguilles, et non une grande assiette ronde */
      const [m, n] = [(u0! + u1!) / 2, (v0! + v1!) / 2];
      if (quart % 2) u0 = m;
      else u1 = m;
      if (quart > 1) v0 = n;
      else v1 = n;
    }
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), plan).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tour));
    const s = [-1, 1].flatMap((y) =>
      [-1, 1].map((x) => {
        const d = new THREE.Vector3(x * l, y * h, 0).applyQuaternion(q);
        const p: V3 = [centre[0] + d.x, centre[1] + d.y, centre[2] + d.z];
        return this.sommet(p, normale(p), mele(u0! + 3, u1! - 3, (x + 1) / 2), mele(v1! - 3, v0! + 3, (y + 1) / 2), teinte(p));
      }),
    );
    this.feuilles.push([s[0]!, s[1]!, s[2]!, s[2]!, s[1]!, s[3]!]);
  }

  /** Une branche de sapin vue de dessus, pliée en `plis` morceaux. */
  branche(bande: readonly { p: V3; n: V3; dx: number; dz: number; v: number; o: number }[]): void {
    const f: number[] = [];
    bande.forEach((b, i) => {
      for (const m of [-1, 1]) {
        const k = this.sommet([b.p[0] + b.dx * m, b.p[1] - Math.hypot(b.dx, b.dz) * 0.24, b.p[2] + b.dz * m], [b.n[0] + b.dx * m * 3, b.n[1], b.n[2] + b.dz * m * 3], 896 + m * 124, 510 - b.v * 504, [b.o, b.o, b.o]);
        if (i && m < 0) f.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    });
    this.feuilles.push(f);
  }

  /** Le bois d'abord, puis les ramures battues comme des cartes : l'ombre portée se contente du début du paquet. */
  finir(partOmbre: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const ordre = this.feuilles.map((f, i) => ({ f, a: alea(i, 311) })).sort((a, b) => a.a - b.a);
    const idx = [...this.bois, ...ordre.flatMap((o) => o.f)];
    const gardees = ordre.slice(0, Math.ceil(ordre.length * partOmbre)).reduce((n, o) => n + o.f.length, 0);
    g.setIndex(idx);
    g.userData['ombre'] = this.bois.length + gardees;
    g.computeBoundingSphere();
    return g;
  }
}

interface Masse {
  readonly c: V3;
  readonly r: number;
  /** aplatissement vertical */
  readonly e: number;
}

interface Port {
  readonly feuille: Case;
  readonly ecorce: number;
  readonly tronc: readonly V3[];
  readonly rayon: number;
  readonly masses: readonly Masse[];
  /** ramures par détail, à répartir entre les masses */
  readonly ramures: readonly [number, number, number];
  /** les rameaux pendent au lieu de s'étaler */
  readonly pendant?: boolean;
  /** les ramures s'étalent à plat, en plateaux étagés */
  readonly plateau?: boolean;
  /** grandeur des ramures par rapport à leur masse */
  readonly ampleur: number;
  /** 0 : ramures couchées sur la masse, lisse ; 2 : en bataille, silhouette déchiquetée */
  readonly desordre: number;
  /** en fleurs : la couleur des ramures fleuries, et leur part */
  readonly fleur?: readonly [V3, number];
}

const au = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];

/** Un feuillu, un pin ou un buisson, d'après son port. */
function houppier(p: Port, graine: number, detail: Detail): THREE.BufferGeometry {
  const g = new Plant();
  const cime = p.masses.reduce((s, m) => s + m.c[1], 0) / p.masses.length;
  const [bas, haut] = [Math.min(...p.masses.map((m) => m.c[1] - m.r * m.e)), Math.max(...p.masses.map((m) => m.c[1] + m.r * m.e))];
  const boisClair = (y: number): number => mele(0.95, 0.5, borne((y - bas) / (haut - bas) + 0.25, 0, 1)) * (y < 0.03 ? 0.6 : 1);
  if (p.rayon > 0) {
    const t = detail === 2 ? [p.tronc[0]!, p.tronc.at(-1)!] : detail === 1 ? [p.tronc[0]!, p.tronc[1]!, p.tronc.at(-1)!] : p.tronc;
    const n = t.length - 1;
    g.tube(t, t.map((_, i) => p.rayon * (i ? mele(1, 0.28, i / n) : 1.75)), [7, 5, 3][detail]!, p.ecorce, boisClair);
    if (detail < 2)
      for (const m of p.masses) {
        /* la branche part du tronc un peu plus bas que sa masse, et se redresse */
        const y = borne(m.c[1] - m.r * 0.5 - Math.hypot(m.c[0], m.c[2]) * 0.55, p.tronc[1]![1], p.tronc.at(-1)![1]);
        const k = p.tronc.findIndex((q) => q[1] >= y);
        const [a, b] = [p.tronc[Math.max(0, k - 1)]!, p.tronc[Math.max(0, k)]!];
        const f = borne((y - a[1]) / (b[1] - a[1] || 1), 0, 1);
        const d: V3 = [mele(a[0], b[0], f), y, mele(a[2], b[2], f)];
        const coude: V3 = [mele(d[0], m.c[0], 0.62), mele(d[1], m.c[1], 0.38), mele(d[2], m.c[2], 0.62)];
        const r = p.rayon * (0.34 + m.r * 0.9);
        g.tube(detail ? [d, m.c] : [d, coude, m.c], detail ? [r, r * 0.3] : [r, r * 0.7, r * 0.25], detail ? 3 : 4, p.ecorce, boisClair);
      }
  }
  const poids = p.masses.reduce((s, m) => s + m.r * m.r, 0);
  const total = p.ramures[detail];
  p.masses.forEach((m, im) => {
    const n = Math.max(detail === 2 ? 1 : 3, Math.round((total * m.r * m.r) / poids));
    const normale = (q: V3): V3 => {
      const e: V3 = [(q[0] - m.c[0]) / m.r, (q[1] - m.c[1]) / m.r, (q[2] - m.c[2]) / m.r];
      return [e[0] * 0.8 + (q[0] / 0.4) * 0.45, e[1] * 0.8 + ((q[1] - cime) / 0.4) * 0.35 + 0.22, e[2] * 0.8 + (q[2] / 0.4) * 0.45];
    };
    for (let i = 0; i < n; i++) {
      const s = graine * 97 + im * 31 + i;
      const v = (i + 0.35 + alea(s, 1) * 0.3) / n;
      const ph = Math.acos(1 - 1.62 * v);
      const th = i * 2.39996 + im + alea(s, 2) * 0.5;
      const dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      const ecart = m.r * (detail === 2 ? 0.42 : 0.62) * (0.8 + alea(s, 3) * 0.4);
      const c: V3 = [m.c[0] + dir.x * ecart, m.c[1] + dir.y * ecart * m.e, m.c[2] + dir.z * ecart];
      const plan = p.plateau
        ? new THREE.Vector3((alea(s, 4) - 0.5) * 1.9 + dir.x * 0.7, 1, (alea(s, 5) - 0.5) * 1.9 + dir.z * 0.7).normalize()
        : p.pendant
        ? new THREE.Vector3(dir.x + (alea(s, 4) - 0.5) * 0.7, 0.3, dir.z + (alea(s, 5) - 0.5) * 0.7).normalize()
        : dir.clone().add(new THREE.Vector3(alea(s, 4) - 0.5, alea(s, 6) - 0.2, alea(s, 5) - 0.5).multiplyScalar(p.desordre)).normalize();
      const cote = m.r * p.ampleur * [1, 1.28, 1.75][detail]! * (0.78 + alea(s, 7) * 0.5);
      const vif = 0.82 + alea(s, 8) * 0.42;
      const chaud = (alea(s, 9) - 0.5) * 0.22;
      const [fr, fv, fb] = p.fleur && alea(s, 12) < p.fleur[1] ? p.fleur[0] : [1, 1, 1];
      const teinte = (q: V3): V3 => {
        let o = mele(0.5, 1.08, borne(0.5 + ((q[1] - m.c[1]) / (m.r * m.e)) * 0.5, 0, 1)) * mele(0.72, 1.08, borne((q[1] - bas) / (haut - bas), 0, 1));
        for (const a of p.masses) {
          if (a === m) continue;
          const d = Math.hypot(q[0] - a.c[0], (q[1] - a.c[1]) / a.e, q[2] - a.c[2]) / a.r;
          if (d < 1.05) o *= mele(q[1] < a.c[1] ? 0.45 : 0.72, 1, borne(d / 1.05, 0, 1));
        }
        return [o * vif * (1 + chaud) * fr, o * vif * fv, o * vif * (0.92 - chaud * 0.6) * fb];
      };
      /* un rameau qui pend garde la tête en haut */
      const tour = p.pendant ? (alea(s, 10) - 0.5) * 0.5 : alea(s, 10) * 6.283;
      g.carte(c, plan, tour, cote, cote, p.feuille, normale, teinte, p.plateau ? Math.floor(alea(s, 11) * 4) : -1);
    }
  });
  return g.finir([0.5, 0.55, 0.55][detail]!);
}

/** Un tronc qui ondule un peu, en quatre tronçons. */
function fut(graine: number, haut: number, ploie: number): V3[] {
  const a = alea(graine, 41) * 6.28;
  return [0, 0.16, 0.42, 0.72, 1].map((t, i) => {
    const d = ploie * (t * t + (i === 2 ? 0.35 : 0) * (alea(graine, 42) - 0.3));
    return [Math.cos(a + t * 1.4) * d, t * haut - (i ? 0 : 0.04), Math.sin(a + t * 1.4) * d];
  });
}

/** Hêtre : haut, dense, tout en dômes, le tronc gris et lisse. */
export function hetre(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 17 + i, k);
  const masses: Masse[] = [{ c: [0.02, 0.85, -0.01], r: 0.18, e: 0.95 }];
  for (let i = 0; i < 4; i++) masses.push({ c: au(i * 1.57 + A(i, 1) * 0.8, 0.17 + A(i, 2) * 0.07, 0.62 + A(i, 3) * 0.14), r: 0.175 + A(i, 4) * 0.045, e: 0.85 });
  for (let i = 0; i < 3; i++) masses.push({ c: au(i * 2.09 + 0.8 + A(i, 5) * 0.9, 0.24 + A(i, 6) * 0.07, 0.38 + A(i, 7) * 0.12), r: 0.13 + A(i, 8) * 0.04, e: 0.75 });
  return houppier({ feuille: 'hetre', ecorce: LISSE, tronc: fut(graine, 0.78, 0.05), rayon: 0.034, masses, ramures: [96, 42, 13], ampleur: 0.68, desordre: 1.5 }, graine, d);
}

/** Chêne : large et tortu, de grosses charpentières basses, des trouées entre les masses. */
export function chene(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 23 + i, k);
  const masses: Masse[] = [
    { c: au(A(0, 1) * 6, 0.1, 0.83), r: 0.2, e: 0.72 },
    { c: au(A(0, 1) * 6 + 2.6, 0.17, 0.74), r: 0.18, e: 0.72 },
  ];
  for (let i = 0; i < 6; i++) masses.push({ c: au(i * 1.047 + A(i, 2) * 0.7, 0.28 + A(i, 3) * 0.15, 0.46 + A(i, 4) * 0.2), r: 0.16 + A(i, 5) * 0.075, e: 0.72 });
  return houppier({ feuille: 'chene', ecorce: RUDE, tronc: fut(graine, 0.66, 0.1), rayon: 0.052, masses, ramures: [104, 44, 14], ampleur: 0.72, desordre: 1.7 }, graine, d);
}

/** Bouleau : mince, blanc, le feuillage qui retombe en voiles. */
export function bouleau(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 29 + i, k);
  const masses: Masse[] = [{ c: [0.03, 0.9, 0.02], r: 0.12, e: 1.1 }];
  for (let i = 0; i < 6; i++) {
    const y = 0.8 - i * 0.085 + A(i, 1) * 0.04;
    masses.push({ c: au(i * 2.4 + A(i, 2) * 0.8, 0.08 + (0.86 - y) * 0.3 + A(i, 3) * 0.05, y), r: 0.11 + A(i, 4) * 0.045, e: 1.05 });
  }
  return houppier({ feuille: 'bouleau', ecorce: BLANCHE, tronc: fut(graine, 0.93, 0.07), rayon: 0.022, masses, ramures: [62, 30, 11], ampleur: 0.95, desordre: 1, pendant: true }, graine, d);
}

/** Pin sylvestre : un long fût roux et nu, des plateaux d'aiguilles tout en haut. */
export function pin(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 37 + i, k);
  const masses: Masse[] = [{ c: [0.03, 0.96, 0], r: 0.11, e: 0.45 }];
  for (let i = 0; i < 8; i++) masses.push({ c: au(i * 2.4 + A(i, 1) * 0.7, 0.1 + i * 0.018 + A(i, 2) * 0.1, 0.9 - i * 0.05 + A(i, 3) * 0.05), r: 0.085 + A(i, 4) * 0.06, e: 0.36 });
  return houppier({ feuille: 'pin', ecorce: ROUSSE, tronc: fut(graine, 0.92, 0.09), rayon: 0.026, masses, ramures: [92, 40, 12], ampleur: 0.74, desordre: 0, plateau: true }, graine, d);
}

/** Buisson de lisière : noisetier, houx ou ronce, posé à même le sol. */
export function buisson(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 43 + i, k);
  const masses: Masse[] = [{ c: [0, 0.42, 0], r: 0.42, e: 0.8 }];
  for (let i = 0; i < 3; i++) masses.push({ c: au(i * 2.09 + A(i, 1), 0.36 + A(i, 2) * 0.18, 0.2 + A(i, 3) * 0.14), r: 0.28 + A(i, 4) * 0.1, e: 0.75 });
  return houppier({ feuille: graine % 2 ? 'dense' : 'hetre', ecorce: RUDE, tronc: [], rayon: 0, masses, ramures: [30, 16, 7], ampleur: 0.62, desordre: 1.5 }, graine, d);
}

/** Peuplier : une plume dressée au bord des routes. */
export function peuplier(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 53 + i, k);
  const masses: Masse[] = [];
  for (let i = 0; i < 7; i++) masses.push({ c: au(i * 2.4 + A(i, 1), 0.02 + A(i, 2) * 0.035, 0.24 + i * 0.112), r: 0.115 * Math.sin(0.75 + i * 0.36) + A(i, 3) * 0.015, e: 1.35 });
  return houppier({ feuille: 'chene', ecorce: RUDE, tronc: fut(graine, 0.85, 0.03), rayon: 0.026, masses, ramures: [84, 38, 12], ampleur: 0.85, desordre: 0.8 }, graine, d);
}

/** Genévrier : un fuseau sombre et serré, planté dans la pierraille. */
export function genevrier(graine: number, d: Detail): THREE.BufferGeometry {
  const A = (i: number, k: number): number => alea(graine * 59 + i, k);
  const masses: Masse[] = [0.16, 0.4, 0.64, 0.86].map((y, i) => ({ c: au(A(i, 1) * 6, 0.05 + A(i, 2) * 0.05, y), r: 0.2 - i * 0.032, e: 1.1 }));
  return houppier({ feuille: 'pin', ecorce: RUDE, tronc: [], rayon: 0, masses, ramures: [40, 20, 7], ampleur: 0.75, desordre: 1.2 }, graine, d);
}

/** Un buisson en fleurs : `fleur` multiplie le vert de la planche. */
const fleuri = (fleur: V3, part: number) => (graine: number, d: Detail): THREE.BufferGeometry => {
  const A = (i: number, k: number): number => alea(graine * 61 + i, k);
  const masses: Masse[] = [{ c: [0, 0.44, 0], r: 0.4, e: 0.85 }];
  for (let i = 0; i < 4; i++) masses.push({ c: au(i * 1.57 + A(i, 1), 0.34 + A(i, 2) * 0.16, 0.24 + A(i, 3) * 0.26), r: 0.24 + A(i, 4) * 0.1, e: 0.85 });
  return houppier({ feuille: 'dense', ecorce: RUDE, tronc: [], rayon: 0, masses, ramures: [44, 24, 10], ampleur: 0.56, desordre: 1.5, fleur: [fleur, part] }, graine, d);
};
export const genet = fleuri([5.2, 2.5, 0.5], 0.62);
export const rosier = fleuri([5, 0.95, 4.2], 0.5);

/** Quatre silhouettes de sapin : l'élancé, l'ample, le vieux troué par les hivers, le jeune. */
const SAPINS = [
  { R: 0.29, etages: 13, n: 8, base: 0.13, chute: 0.52, trous: 0.03, galbe: 0.85 },
  { R: 0.38, etages: 12, n: 9, base: 0.1, chute: 0.48, trous: 0.04, galbe: 0.95 },
  { R: 0.34, etages: 11, n: 9, base: 0.18, chute: 0.62, trous: 0.18, galbe: 0.62 },
  { R: 0.4, etages: 10, n: 8, base: 0.05, chute: 0.4, trous: 0, galbe: 1.05 },
] as const;

export function sapin(graine: number, d: Detail): THREE.BufferGeometry {
  const f = SAPINS[graine % SAPINS.length]!;
  const g = new Plant();
  const etages = d === 0 ? f.etages : d === 1 ? Math.round(f.etages * 0.72) : 5;
  const plis = d === 0 ? 2 : 1;
  const penche = fut(graine + 7, 1, 0.025);
  const axe = (y: number): [number, number] => [penche[4]![0] * y * y, penche[4]![2] * y * y];
  g.tube(d === 2 ? [[0, -0.04, 0], [axe(0.8)[0], 0.8, axe(0.8)[1]]] : [[0, -0.04, 0], [axe(0.4)[0], 0.4, axe(0.4)[1]], [axe(0.96)[0], 0.96, axe(0.96)[1]]], d === 2 ? [0.035, 0.012] : [0.034, 0.02, 0.004], [6, 4, 3][d]!, RUDE, (y) => mele(0.62, 0.3, borne(y * 2, 0, 1)));
  for (let e = 0; e < etages; e++) {
    const t = e / (etages - 1);
    const y = mele(f.base, 0.95, Math.pow(t, 0.92));
    const R = f.R * Math.pow(1 - t, f.galbe) * (0.86 + alea(graine, e, 6) * 0.28) + 0.055;
    const n = Math.max(3, Math.round((d === 2 ? 5 : f.n * (d ? 0.72 : 1)) * (1 - t * 0.5)));
    const [ax, az] = axe(y);
    for (let i = 0; i < n; i++) {
      if (alea(graine * 5 + e, i, 9) < f.trous && t < 0.85) continue;
      const a = ((i + (e % 2) * 0.5) / n) * Math.PI * 2 + (alea(graine + e, i, 1) - 0.5) * 0.55;
      const l = R * (0.8 + alea(graine + e, i, 2) * 0.36);
      const larg = l * [0.56, 0.66, 0.95][d]!;
      const vif = 0.8 + alea(graine + e, i, 4) * 0.42;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const chute = f.chute * (1.15 - t * 0.6);
      const bande = [];
      for (let k = 0; k <= plis; k++) {
        const u = k / plis;
        /* la branche ploie sous son poids et relève le bout */
        const yy = y + 0.06 * (1 - t) - u * u * l * chute + (plis > 1 && u === 1 ? l * 0.07 : 0);
        bande.push({ p: [ax + c * u * l, yy, az + s * u * l] as V3, n: [c * (0.3 + u * 0.55), 0.78, s * (0.3 + u * 0.55)] as V3, dx: -s * larg, dz: c * larg, v: u, o: (0.26 + 0.78 * u * (0.62 + 0.38 * t) + 0.14 * t) * vif });
      }
      g.branche(bande);
    }
  }
  /* la flèche */
  const [hx, hz] = axe(1);
  for (const a of d === 2 ? [0.4] : [0.4, 1.97]) {
    const [dx, dz] = [Math.cos(a) * 0.045, Math.sin(a) * 0.045];
    g.branche([0.86, 1.07].map((y, k) => ({ p: [hx, y, hz] as V3, n: [0, 1, 0] as V3, dx, dz, v: 0.4 + k * 0.6, o: 0.95 })));
  }
  return g.finir([0.5, 0.55, 0.55][d]!);
}

/** Bois mort : la chandelle, la souche et le tronc couché, mousse comprise. */
export function boisMort(graine: number, d: Detail): THREE.BufferGeometry {
  const g = new Plant();
  const cotes = [7, 5, 4][d]!;
  const plein = (): number => 0.95;
  const sorte = graine % 3;
  if (sorte === 0) {
    const t = fut(graine, 0.72, 0.09);
    g.tube([...t, [t[4]![0] + 0.01, 0.8, t[4]![2]]], [0.075, 0.045, 0.038, 0.032, 0.026, 0.002], cotes, LISSE, plein, 0.35);
    for (let i = 0; i < (d === 2 ? 2 : 4); i++) {
      const a = i * 2.2 + 0.4;
      const y = 0.34 + i * 0.1;
      const l = 0.24 - i * 0.03;
      g.tube([[0.02, y, 0], [Math.cos(a) * l * 0.6, y + l * 0.25, Math.sin(a) * l * 0.6], [Math.cos(a) * l, y + l * 0.62, Math.sin(a) * l]], [0.02, 0.013, 0.002], 3, LISSE, plein);
    }
  } else if (sorte === 1) {
    g.tube([[0, -0.03, 0], [0, 0.06, 0], [0.01, 0.19, 0], [0.01, 0.2, 0]], [0.17, 0.115, 0.1, 0.004], cotes, RUDE, (y) => (y > 0.195 ? 1.7 : 0.9), 0.6);
  } else {
    g.tube([[-0.42, 0.05, 0.02], [-0.41, 0.055, 0.02], [0, 0.06, -0.02], [0.44, 0.045, 0.05], [0.445, 0.045, 0.05]], [0.004, 0.075, 0.065, 0.045, 0.003], cotes, RUDE, plein, 0.85);
    if (d < 2) g.tube([[0.12, 0.08, 0], [0.2, 0.2, -0.06], [0.24, 0.27, -0.12]], [0.022, 0.014, 0.002], 3, RUDE, plein, 0.3);
  }
  return g.finir(1);
}
