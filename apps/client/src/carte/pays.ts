/**
 * Les douze pays du Forez : ce qui fait qu'on sait où l'on est sans lire de nom.
 * Chacun a ses terres, ses arbres, ses fleurs et sa lumière ; `terrain.ts`, `foret.ts`,
 * `signes.ts` et `rendu/ambiance.ts` lisent ici, et nulle part ailleurs.
 */
import * as THREE from 'three';
import { REGIONS, type RegionId, type WorldMap } from '@auvergne/engine';
import type { LumierePays } from '../rendu/ambiance.js';
import { alea, bruit2, flou } from './relief.js';
import type { Espece } from './foret.js';

type V3 = readonly [number, number, number];
/** d'une teinte à l'autre, au hasard des arbres ; elles multiplient la planche peinte */
export type Ton = readonly [V3, V3];

/** Les terres, en couleurs d'écran. */
interface Sol {
  /** l'herbe des fonds, le regain, l'herbe sèche des hauts */
  readonly gras: number;
  readonly regain: number;
  readonly sec: number;
  /** la lande, sous les fleurs puis en fleurs, et ce qu'elle gagne sur les prés */
  readonly lande: number;
  readonly fleur: number;
  readonly tapis: number;
  /** la part des prés mise en culture */
  readonly champs: number;
  /** les mares dans les creux, la pierraille dans l'herbe */
  readonly mares: number;
  readonly pierraille: number;
  /** la teinte de la roche (1 : le granit gris de la planche) */
  readonly roche: V3;
  /** le sol des bois, qui multiplie l'humus */
  readonly humus: V3;
}

/** `[ce qui pousse, sa part, sa teinte]` */
export type Semence<T> = readonly [T, number, Ton];

/** Les plantes basses, par leur case dans la planche. */
export const HERBE = { epis: 0, coquelicot: 1, bleuet: 2, digitale: 3, marguerite: 4, drue: 5, plantain: 6, arnica: 7, jonc: 11, fougere: 12, bruyere: 13, myrtille: 14, genet: 15 } as const;
type Herbe = keyof typeof HERBE;

interface Flore {
  /** densité et hauteur des bois */
  readonly bois: number;
  readonly haut: number;
  /** arbres semés dans les prés */
  readonly bosquets: number;
  readonly foret: readonly Semence<Espece>[];
  readonly pres: readonly Semence<Espece>[];
  /** les buissons : combien, et lesquels */
  readonly fourres: number;
  readonly buissons: readonly Semence<Espece>[];
  /** souches et troncs couchés */
  readonly bois_mort: number;
  readonly sousBois: readonly Semence<Herbe>[];
  readonly herbes: readonly Semence<Herbe>[];
  /** ce qui pousse dans la lande, si ce n'est pas ce qui pousse au pré */
  readonly landes?: readonly Semence<Herbe>[];
  /** les petites fleurs du gazon */
  readonly fleurettes: number;
}

export interface Identite {
  readonly sol: Sol;
  readonly flore: Flore;
  readonly lumiere: LumierePays;
}

const ton = (r: number, g: number, b: number, ampleur = 0.3): Ton => [[r, g, b], [r * (1 + ampleur), g * (1 + ampleur * 0.2), b * (1 + ampleur * 0.2)]];
const VERT = ton(0.98, 1.08, 0.88);
const SAPIN = ton(0.86, 1.02, 0.9);
const PIN = ton(0.95, 0.95, 0.85, 0.2);
const SEC = ton(1, 1, 1, 0);

/** Le pays de partout et de nulle part : le champ de bataille s'en sert. */
const COMMUN: Identite = {
  sol: { gras: 0x678d4b, regain: 0x8eaa5b, sec: 0xb3aa6e, lande: 0x7c7e55, fleur: 0x8e657c, tapis: 0, champs: 0.4, mares: 0, pierraille: 0, roche: [1.16, 1.06, 0.9], humus: [1, 1, 1] },
  flore: {
    bois: 1, haut: 1, bosquets: 1, fourres: 1, bois_mort: 1,
    foret: [['sapin', 5, SAPIN], ['hetre', 3, VERT], ['bouleau', 0.8, VERT], ['chene', 0.5, VERT], ['pin', 0.7, PIN]],
    pres: [['chene', 4, VERT], ['hetre', 3, VERT], ['bouleau', 2, VERT], ['sapin', 1, SAPIN]],
    buissons: [['buisson', 1, VERT]],
    sousBois: [['fougere', 0.45, ton(1.1, 1.2, 0.85, 0.4)], ['bruyere', 0.12, ton(1.25, 1.35, 0.95)], ['digitale', 0.05, SEC]],
    herbes: [['epis', 0.2, ton(1.75, 1.7, 1.25)], ['drue', 0.3, ton(1.75, 1.85, 1.15, 0.5)], ['marguerite', 0.08, SEC], ['coquelicot', 0.05, SEC]],
    landes: [['bruyere', 0.6, ton(0.8, 0.8, 0.82)], ['epis', 0.2, ton(1.5, 1.45, 1.06)], ['genet', 0.03, ton(0.82, 0.8, 0.7)]],
    fleurettes: 1,
  },
  lumiere: { soleil: [1, 1, 1], ciel: [1, 1, 1], ambiante: 1, expo: 1, sature: 1, ombres: [0.97, 0.99, 1.05], lumieres: [1.04, 1.01, 0.95] },
};

const PAYS: Readonly<Record<RegionId, Identite>> = {
  /* les estives : herbe blonde et rase, pierre claire, ciel vif, presque pas un arbre */
  hauts_arconsat: {
    sol: { gras: 0xa3a468, regain: 0xc6ba7c, sec: 0xe2d29a, lande: 0x9c9462, fleur: 0xc7b67a, tapis: 0.1, champs: 0, mares: 0, pierraille: 0.55, roche: [1.34, 1.27, 1.14], humus: [1.5, 1.45, 1.1] },
    flore: {
      bois: 0.55, haut: 0.72, bosquets: 0.12, fourres: 0.25, bois_mort: 0.3,
      foret: [['pin', 6, ton(1.05, 1.05, 0.95, 0.2)], ['bouleau', 2, ton(1.5, 1.3, 0.9)], ['sapin', 1, SAPIN]],
      pres: [['pin', 1, ton(1.05, 1.05, 0.95, 0.2)]],
      buissons: [['genevrier', 1, ton(0.75, 0.95, 0.95)]],
      sousBois: [['epis', 0.4, ton(2.1, 1.9, 1.5)], ['bruyere', 0.1, SEC]],
      herbes: [['epis', 0.6, ton(2.3, 2, 1.55)], ['arnica', 0.05, SEC], ['marguerite', 0.06, SEC]],
      fleurettes: 0.5,
    },
    lumiere: { soleil: [1.06, 1.04, 1], ciel: [0.82, 0.98, 1.2], ambiante: 0.96, expo: 1.06, sature: 0.98, ombres: [0.95, 0.99, 1.09], lumieres: [1.04, 1.02, 0.97] },
  },
  vallee_durolle: COMMUN,
  lac_sagnes: COMMUN,
  maison_tresor: COMMUN,
  chatellenie_cervieres: COMMUN,
  futaies_viscomtat: COMMUN,
  /* la sapinière noire : on n'y voit pas au travers, et la terre est noire */
  coeur_bois_noirs: {
    sol: { gras: 0x34492f, regain: 0x46593a, sec: 0x5a6242, lande: 0x2a3527, fleur: 0x3c4e36, tapis: 0.55, champs: 0, mares: 0.15, pierraille: 0.05, roche: [0.62, 0.67, 0.74], humus: [0.55, 0.55, 0.6] },
    flore: {
      bois: 1.35, haut: 1.3, bosquets: 2.2, fourres: 0.5, bois_mort: 2.4,
      foret: [['sapin', 1, ton(0.38, 0.52, 0.6, 0.35)]],
      pres: [['sapin', 5, ton(0.4, 0.55, 0.62, 0.35)], ['chandelle', 1, ton(0.75, 0.78, 0.82, 0.2)]],
      buissons: [['buisson', 1, ton(0.4, 0.52, 0.5)]],
      sousBois: [['fougere', 0.35, ton(0.5, 0.75, 0.6)], ['myrtille', 0.4, ton(0.6, 0.8, 0.85)]],
      herbes: [['myrtille', 0.55, ton(0.55, 0.75, 0.8)], ['fougere', 0.25, ton(0.55, 0.8, 0.65)], ['drue', 0.2, ton(0.6, 0.8, 0.6)]],
      fleurettes: 0,
    },
    lumiere: { soleil: [0.8, 0.92, 1.02], ciel: [0.7, 0.9, 1.1], ambiante: 0.95, expo: 0.86, sature: 0.92, ombres: [0.88, 0.98, 1.12], lumieres: [0.97, 1.02, 1.02] },
  },
  pays_noiretable: COMMUN,
  hermitage_peyrotine: COMMUN,
  vollore_pamole: COMMUN,
  marche_renaudie: COMMUN,
  grande_chaussee: COMMUN,
};
const LISTE: readonly Identite[] = REGIONS.map((r) => PAYS[r]);

/** Ce que le sol lit, en couches : trois couleurs et une mesure par couche. */
const COUCHES = 7;
const encre = new THREE.Color();
const encoder = ({ sol: s }: Identite): number[][] => {
  const c = (hex: number, a: number): number[] => {
    encre.setHex(hex);
    return [Math.sqrt(encre.r), Math.sqrt(encre.g), Math.sqrt(encre.b), a];
  };
  const t = (v: V3): number[] => [...v.map((x) => Math.sqrt(x / 4)), 0];
  return [c(s.gras, s.champs), c(s.regain, s.tapis), c(s.sec, s.mares), c(s.lande, s.pierraille), c(s.fleur, 0), t(s.roche), t(s.humus)];
};

function tisser(cols: number, rows: number, valeur: (i: number, couche: number, canal: number) => number): THREE.DataArrayTexture {
  const n = cols * rows;
  const d = new Uint8Array(n * 4 * COUCHES);
  for (let k = 0; k < COUCHES; k++) for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) d[(k * n + i) * 4 + q] = Math.round(255 * Math.min(1, valeur(i, k, q)));
  const t = new THREE.DataArrayTexture(d, cols, rows, COUCHES);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const eteinte = (): LumierePays => ({ soleil: [0, 0, 0], ciel: [0, 0, 0], ombres: [0, 0, 0], lumieres: [0, 0, 0], ambiante: 0, expo: 0, sature: 0 });
function mesurer(l: LumierePays, w: LumierePays, f: (v: number, w: number) => number): void {
  for (const c of ['soleil', 'ciel', 'ombres', 'lumieres'] as const) for (const q of [0, 1, 2] as const) l[c][q] = f(l[c][q], w[c][q]);
  for (const c of ['ambiante', 'expo', 'sature'] as const) l[c] = f(l[c], w[c]);
}
/** Rapproche une lumière d'une autre ; rend ce qui les séparait. */
export function glisser(l: LumierePays, vers: LumierePays, k: number): number {
  let ecart = 0;
  mesurer(l, vers, (v, w) => {
    ecart = Math.max(ecart, Math.abs(w - v));
    return v + (w - v) * k;
  });
  return ecart;
}

/** La carte des pays : à qui est chaque case, et comment l'on passe doucement de l'un à l'autre. */
export class Pays {
  readonly sol: THREE.DataArrayTexture;
  /** ce que chaque pays pèse autour d'une case, une couche par pays présent */
  private readonly parts: { pays: Identite; part: Float32Array }[] = [];

  /** sans carte : le même pays partout */
  constructor(private readonly monde: Pick<WorldMap, 'cols' | 'rows' | 'region'> | null = null) {
    if (!monde) {
      const e = encoder(COMMUN);
      this.sol = tisser(1, 1, (_, k, q) => e[k]![q]!);
      return;
    }
    const { cols, rows, region } = monde;
    const total = new Float32Array(cols * rows);
    LISTE.forEach((pays, r) => {
      const chez = Float32Array.from(region, (x) => (x === r ? 1 : 0));
      if (!chez.some(Boolean)) return;
      const part = flou(chez, cols, rows, 1.7, 0);
      for (let i = 0; i < part.length; i++) total[i] = total[i]! + part[i]!;
      this.parts.push({ pays, part });
    });
    for (const { part } of this.parts) for (let i = 0; i < part.length; i++) part[i] = part[i]! / total[i]!;
    const codes = this.parts.map(({ pays }) => encoder(pays));
    this.sol = tisser(cols, rows, (i, k, q) => {
      let v = 0;
      for (let p = 0; p < codes.length; p++) {
        const w = this.parts[p]!.part[i]!;
        if (w > 0) v += w * codes[p]![k]![q]!;
      }
      return v;
    });
  }

  /** Le pays d'une plante : aux confins, les essences se mêlent au lieu de s'arrêter net. */
  en(x: number, z: number): Identite {
    const m = this.monde;
    if (!m) return COMMUN;
    const c = Math.floor(x + (bruit2(x * 0.23, z * 0.23) - 0.5) * 5 + (alea(x * 97, z * 89, 7) - 0.5) * 4.5);
    const r = Math.floor(z + (bruit2(x * 0.23 + 40, z * 0.23) - 0.5) * 5 + (alea(x * 83, z * 101, 9) - 0.5) * 4.5);
    return LISTE[m.region[Math.min(m.rows - 1, Math.max(0, r)) * m.cols + Math.min(m.cols - 1, Math.max(0, c))]!] ?? COMMUN;
  }

  /** La lumière qu'il fait là où l'on regarde : celle des pays alentour, chacun pour sa part. */
  lumiere(x: number, z: number): LumierePays {
    const m = this.monde;
    if (!m) return COMMUN.lumiere;
    const o = eteinte();
    for (const [a, b] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]] as const) {
      const i = Math.min(m.rows - 1, Math.max(0, Math.floor(z + b))) * m.cols + Math.min(m.cols - 1, Math.max(0, Math.floor(x + a)));
      for (const { pays, part } of this.parts) if (part[i]! > 0) mesurer(o, pays.lumiere, (v, w) => v + (w * part[i]!) / 5);
    }
    return o;
  }

  liberer(): void {
    this.sol.dispose();
  }
}

/** Tire une semence selon sa part ; `h` de 0 à 1. Les parts d'une liste d'herbes peuvent laisser du vide. */
export function tirer<T>(l: readonly Semence<T>[], h: number, somme = l.reduce((s, x) => s + x[1], 0)): Semence<T> | null {
  let v = h * somme;
  for (const s of l) if ((v -= s[1]) < 0) return s;
  return null;
}

/** La teinte d'une plante, entre les deux de son espèce. */
export const teindre = ([a, b]: Ton, h: number, clair = 1): THREE.Color => new THREE.Color().setRGB((a[0] + (b[0] - a[0]) * h) * clair, (a[1] + (b[1] - a[1]) * h) * clair, (a[2] + (b[2] - a[2]) * h) * clair, THREE.LinearSRGBColorSpace);
