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
  /** la lande, sous les fleurs puis en fleurs, et ce qu'elle gagne sur les prés ; en pays de pierraille, ses dalles */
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
  /** le sol des bois, qui multiplie l'humus ; un bois clair laisse passer le pré */
  readonly humus: V3;
  readonly couvert?: number;
}

/** `[ce qui pousse, sa part, sa teinte]` */
export type Semence<T> = readonly [T, number, Ton];

/** Les plantes basses, par leur case dans la planche. */
export const HERBE = { epis: 0, coquelicot: 1, bleuet: 2, digitale: 3, marguerite: 4, drue: 5, plantain: 6, arnica: 7, linaigrette: 10, jonc: 11, fougere: 12, bruyere: 13, myrtille: 14, genet: 15 } as const;
type Herbe = keyof typeof HERBE;

interface Flore {
  /** densité et hauteur des bois */
  readonly bois: number;
  readonly haut: number;
  /** arbres semés dans les prés */
  readonly bosquets: number;
  /** ce qui s'aligne le long des routes pavées */
  readonly allee?: Semence<Espece>;
  readonly foret: readonly Semence<Espece>[];
  readonly pres: readonly Semence<Espece>[];
  /** les buissons : combien, et lesquels */
  readonly fourres: number;
  readonly buissons: readonly Semence<Espece>[];
  /** souches et troncs couchés */
  readonly bois_mort: number;
  readonly sousBois: readonly Semence<Herbe>[];
  readonly herbes: readonly Semence<Herbe>[];
  /** les petites fleurs du gazon, et ce qu'il y a de gazon (1 : partout) */
  readonly fleurettes: number;
  readonly gazon?: number;
}

/** Un petit rien (`signe-…`), où il se pose, et combien par case. */
export type Signe = readonly [nom: string, ou: 'pre' | 'bois' | 'voie', part: number];

export interface Identite {
  readonly sol: Sol;
  readonly flore: Flore;
  readonly signes: readonly Signe[];
  readonly lumiere: LumierePays;
}

const ton = (r: number, g: number, b: number, ampleur = 0.3): Ton => [[r, g, b], [r * (1 + ampleur), g * (1 + ampleur * 0.2), b * (1 + ampleur * 0.2)]];
const VERT = ton(0.98, 1.08, 0.88);
const SAPIN = ton(0.86, 1.02, 0.9);
const SEC = ton(1, 1, 1, 0);

export const PAYS: Readonly<Record<RegionId, Identite>> = {
  /* les estives : herbe blonde et rase, pierre claire, ciel vif, presque pas un arbre */
  hauts_arconsat: {
    sol: { gras: 0xa3a468, regain: 0xc6ba7c, sec: 0xe2d29a, lande: 0x9c9462, fleur: 0xc7b67a, tapis: 0.1, champs: 0, mares: 0, pierraille: 0.55, roche: [1.34, 1.27, 1.14], humus: [1.5, 1.45, 1.1], couvert: 0.35 },
    flore: {
      bois: 0.55, haut: 0.72, bosquets: 0.12, fourres: 0.25, bois_mort: 0.3, fleurettes: 0.5,
      foret: [['pin', 6, ton(1.05, 1.05, 0.95, 0.2)], ['bouleau', 2, ton(1.5, 1.3, 0.9)], ['sapin', 1, SAPIN]],
      pres: [['pin', 1, ton(1.05, 1.05, 0.95, 0.2)]],
      buissons: [['genevrier', 1, ton(0.75, 0.95, 0.95)]],
      sousBois: [['epis', 0.4, ton(2.1, 1.9, 1.5)], ['bruyere', 0.1, SEC]],
      herbes: [['epis', 0.6, ton(2.3, 2, 1.55)], ['arnica', 0.05, SEC], ['marguerite', 0.06, SEC]],
    },
    signes: [['moutons', 'pre', 0.045], ['muret', 'pre', 0.03]],
    lumiere: { soleil: [1.06, 1.04, 1], ciel: [0.82, 0.98, 1.2], ambiante: 0.96, expo: 1.06, sature: 0.98, ombres: [0.95, 0.99, 1.09], lumieres: [1.04, 1.02, 0.97] },
  },
  /* la gorge verte : mousse sur tout, fougères jusqu'aux genoux, l'eau n'est jamais loin */
  vallee_durolle: {
    sol: { gras: 0x447a3c, regain: 0x639648, sec: 0x86a956, lande: 0x3f6b36, fleur: 0x5f8f42, tapis: 0.25, champs: 0, mares: 0.2, pierraille: 0, roche: [0.78, 1.12, 0.52], humus: [0.95, 1.7, 0.75] },
    flore: {
      bois: 1.05, haut: 1.05, bosquets: 1.5, fourres: 1.6, bois_mort: 1.3, fleurettes: 0.4,
      foret: [['hetre', 5, ton(0.72, 0.94, 0.72)], ['chene', 2, ton(0.64, 0.88, 0.74)], ['sapin', 1, ton(0.7, 1.15, 0.8)]],
      pres: [['hetre', 1, ton(0.76, 0.99, 0.74)]],
      buissons: [['buisson', 1, ton(0.72, 0.94, 0.72)]],
      sousBois: [['fougere', 0.95, ton(0.95, 1.2, 0.84, 0.4)], ['digitale', 0.05, SEC]],
      herbes: [['fougere', 0.6, ton(0.95, 1.24, 0.84, 0.4)], ['drue', 0.35, ton(1.15, 1.85, 1)]],
    },
    signes: [['meule', 'bois', 0.03], ['meule', 'pre', 0.035]],
    lumiere: { soleil: [0.95, 1.03, 0.88], ciel: [0.85, 1.06, 0.95], ambiante: 1.05, expo: 0.98, sature: 0.84, ombres: [0.92, 1.04, 1], lumieres: [1, 1.04, 0.93] },
  },
  /* les sagnes : tourbe rousse, mares noires, linaigrettes blanches et bouleaux sous un ciel d'argent */
  lac_sagnes: {
    sol: { gras: 0x7a6238, regain: 0x92653a, sec: 0xa56e42, lande: 0x6b452b, fleur: 0x945a30, tapis: 0.62, champs: 0, mares: 0.95, pierraille: 0, roche: [0.92, 0.78, 0.64], humus: [1.35, 1.05, 0.85], couvert: 0.5 },
    flore: {
      bois: 0.62, haut: 0.9, bosquets: 0.75, fourres: 0.6, bois_mort: 2, fleurettes: 0.4,
      foret: [['bouleau', 5, ton(1.3, 1.15, 0.95, 0.5)], ['chandelle', 1.2, ton(1.5, 1.5, 1.5, 0.2)]],
      pres: [['bouleau', 3, ton(1.45, 1.2, 0.9, 0.5)], ['chandelle', 1.6, ton(1.5, 1.5, 1.5, 0.2)]],
      buissons: [['buisson', 1, ton(1.5, 1.05, 0.7, 0.5)]],
      sousBois: [['jonc', 0.4, ton(1.5, 1.2, 0.8)], ['linaigrette', 0.35, ton(2.2, 2.1, 2.1, 0)]],
      herbes: [['jonc', 0.5, ton(1.6, 1.25, 0.8)], ['linaigrette', 0.5, ton(2.4, 2.3, 2.3, 0)], ['epis', 0.15, ton(1.9, 1.35, 0.9)]],
    },
    signes: [['tourbe', 'pre', 0.025], ['barque', 'pre', 0.025]],
    lumiere: { soleil: [0.94, 0.98, 1.04], ciel: [1.02, 1.04, 1.02], ambiante: 1.18, expo: 1.03, sature: 0.84, ombres: [0.96, 1, 1.05], lumieres: [1, 1.01, 1.01] },
  },
  /* le val d'or : c'est toujours l'automne autour du trésor */
  maison_tresor: {
    sol: { gras: 0x9c8240, regain: 0xb8903f, sec: 0xcca352, lande: 0x9c6034, fleur: 0xc08a40, tapis: 0.6, champs: 0, mares: 0, pierraille: 0, roche: [1.3, 1.08, 0.78], humus: [3.6, 1.75, 0.8] },
    flore: {
      bois: 1, haut: 1.12, bosquets: 1.6, fourres: 0.9, bois_mort: 0.8, fleurettes: 0.6,
      foret: [['hetre', 4, [[3.1, 1.02, 0.42], [3.8, 1.42, 0.5]]], ['chene', 3, [[2.6, 0.55, 0.45], [3.4, 0.9, 0.5]]]],
      pres: [['hetre', 1, [[3.1, 1.02, 0.42], [3.8, 1.42, 0.5]]], ['chene', 1, [[2.6, 0.55, 0.45], [3.4, 0.9, 0.5]]]],
      buissons: [['buisson', 1, [[2.8, 0.7, 0.5], [3.4, 1.2, 0.55]]]],
      sousBois: [['fougere', 0.45, ton(2.5, 1.25, 0.6, 0.3)]],
      herbes: [['epis', 0.35, ton(2.5, 1.75, 0.9)], ['fougere', 0.2, ton(2.5, 1.3, 0.6, 0.3)], ['arnica', 0.08, SEC]],
    },
    signes: [['lanterne', 'voie', 0.08], ['cepes', 'pre', 0.04], ['cepes', 'bois', 0.04]],
    lumiere: { soleil: [1.1, 0.98, 0.78], ciel: [1.06, 1, 0.9], ambiante: 1, expo: 1.03, sature: 1.04, ombres: [1.03, 0.98, 0.98], lumieres: [1.08, 1.01, 0.88] },
  },
  /* la campagne du château : terre rose, chênes ronds, haies de roses, tout est tenu */
  chatellenie_cervieres: {
    sol: { gras: 0x71964e, regain: 0x9bb062, sec: 0xcfae98, lande: 0xb08678, fleur: 0xd0a898, tapis: 0.5, champs: 0.3, mares: 0, pierraille: 0, roche: [1.62, 1.08, 0.98], humus: [2, 1.3, 1.25], couvert: 0.45 },
    flore: {
      bois: 0.62, haut: 0.95, bosquets: 0.8, fourres: 3.4, bois_mort: 0.2, fleurettes: 1,
      foret: [['chene', 1, ton(1.12, 1.2, 0.85)]],
      pres: [['chene', 1, ton(1.15, 1.25, 0.85)]],
      buissons: [['rosier', 4, ton(1, 1, 1, 0.2)], ['buisson', 2, VERT]],
      sousBois: [['drue', 0.3, ton(1.5, 1.7, 1.1)], ['digitale', 0.18, SEC]],
      herbes: [['drue', 0.25, ton(1.7, 1.85, 1.15)], ['marguerite', 0.2, SEC], ['digitale', 0.1, SEC]],
    },
    signes: [['cloture', 'pre', 0.06], ['cloture', 'bois', 0.03], ['cloture', 'voie', 0.035]],
    lumiere: { soleil: [1.05, 0.97, 0.94], ciel: [1.05, 0.98, 1.05], ambiante: 1.04, expo: 1.07, sature: 0.98, ombres: [1.01, 0.97, 1.04], lumieres: [1.06, 1, 0.96] },
  },
  /* la futaie : des hêtres hauts comme des piliers, vert tendre sur un lit de feuilles cuivrées */
  futaies_viscomtat: {
    sol: { gras: 0x7f9c4c, regain: 0x9fb35a, sec: 0xb9bc68, lande: 0x84552f, fleur: 0xa87040, tapis: 0.52, champs: 0, mares: 0, pierraille: 0, roche: [1.05, 1.1, 0.88], humus: [2.5, 1.35, 0.8] },
    flore: {
      bois: 1.15, haut: 1.42, bosquets: 3.2, fourres: 0.3, bois_mort: 1.4, fleurettes: 0.5,
      foret: [['hetre', 1, ton(1.12, 1.24, 0.78, 0.3)]],
      pres: [['hetre', 1, ton(1.16, 1.28, 0.78, 0.3)]],
      buissons: [['buisson', 1, ton(1.1, 1.2, 0.75)]],
      sousBois: [['fougere', 0.2, ton(1.6, 1.8, 0.8)]],
      herbes: [['drue', 0.35, ton(1.9, 2.3, 1)], ['fougere', 0.3, [[1.2, 1.5, 0.8], [2.6, 1.3, 0.6]]], ['bleuet', 0.1, SEC]],
    },
    signes: [['souche', 'pre', 0.03], ['souche', 'bois', 0.04]],
    lumiere: { soleil: [1.03, 1.04, 0.86], ciel: [0.98, 1.04, 0.92], ambiante: 1.04, expo: 1.03, sature: 0.98, ombres: [0.98, 1.02, 0.99], lumieres: [1.04, 1.04, 0.91] },
  },
  /* la sapinière noire : on n'y voit pas au travers, et la terre est noire */
  coeur_bois_noirs: {
    sol: { gras: 0x4a5c45, regain: 0x5b6c4e, sec: 0x6e7557, lande: 0x3f4b40, fleur: 0x52614f, tapis: 0.3, champs: 0, mares: 0, pierraille: 0, roche: [0.78, 0.84, 0.93], humus: [0.95, 0.95, 1.05] },
    flore: {
      bois: 1, haut: 1.2, bosquets: 3.6, fourres: 0.4, bois_mort: 2.4, fleurettes: 0,
      foret: [['sapin', 1, ton(0.52, 0.72, 0.85, 0.4)]],
      pres: [['sapin', 6, ton(0.52, 0.72, 0.85, 0.4)], ['chandelle', 1, ton(1, 1.05, 1.1, 0.2)]],
      buissons: [['buisson', 1, ton(0.6, 0.72, 0.72)]],
      sousBois: [['fougere', 0.2, ton(0.7, 0.85, 0.8)], ['myrtille', 0.4, ton(0.85, 0.95, 1.1)]],
      herbes: [['myrtille', 0.32, ton(0.85, 0.95, 1.1)], ['drue', 0.16, ton(0.95, 1.05, 0.9)], ['fougere', 0.1, ton(0.75, 0.9, 0.85)]],
    },
    signes: [['lueurs', 'bois', 0.05], ['lueurs', 'pre', 0.035], ['corbeau', 'voie', 0.03]],
    lumiere: { soleil: [0.84, 0.95, 1.06], ciel: [0.82, 0.96, 1.1], ambiante: 1.12, expo: 1.13, sature: 0.86, ombres: [0.93, 0.99, 1.08], lumieres: [0.97, 1.01, 1.03] },
  },
  /* le plat pays : seigle, trèfle et labours cousus ensemble, coquelicots dans les coutures */
  pays_noiretable: {
    sol: { gras: 0x84984a, regain: 0xa2a858, sec: 0xdab458, lande: 0x9a8a48, fleur: 0xc4a254, tapis: 0, champs: 0.96, mares: 0, pierraille: 0, roche: [1.18, 1.08, 0.88], humus: [1.3, 1.25, 0.8], couvert: 0.6 },
    flore: {
      bois: 0.72, haut: 0.85, bosquets: 0.4, fourres: 0.9, bois_mort: 0.2, fleurettes: 1.2,
      foret: [['chene', 3, ton(1.15, 1.12, 0.7)], ['hetre', 1, VERT]],
      pres: [['chene', 1, ton(1.2, 1.15, 0.7)]],
      buissons: [['buisson', 1, ton(1.1, 1.15, 0.75)]],
      sousBois: [['epis', 0.2, ton(2.1, 1.75, 1)], ['fougere', 0.15, VERT]],
      herbes: [['epis', 0.42, ton(1.95, 1.55, 0.95)], ['coquelicot', 0.27, ton(1.2, 1, 1, 0)], ['bleuet', 0.12, SEC]],
    },
    signes: [['gerbes', 'pre', 0.045], ['meulon', 'pre', 0.025], ['epouvantail', 'pre', 0.012]],
    lumiere: { soleil: [1.06, 1, 0.86], ciel: [0.94, 1.01, 1.06], ambiante: 1, expo: 1.05, sature: 1.05, ombres: [0.99, 0.99, 1.02], lumieres: [1.06, 1.02, 0.91] },
  },
  /* la montagne mauve : bruyère à perte de vue, pins tordus, silence */
  hermitage_peyrotine: {
    sol: { gras: 0x7a7550, regain: 0x95805f, sec: 0xa98c6c, lande: 0x66525a, fleur: 0x9a6c8c, tapis: 0.98, champs: 0, mares: 0, pierraille: 0.15, roche: [1.02, 0.98, 1.08], humus: [1.35, 1, 1.35] },
    flore: {
      bois: 0.85, haut: 1.05, bosquets: 0.6, fourres: 0.2, bois_mort: 0.6, fleurettes: 0,
      foret: [['pin', 1, ton(0.85, 0.98, 0.95)]],
      pres: [['pin', 1, ton(0.9, 1, 0.95)]],
      buissons: [['genevrier', 1, ton(0.7, 0.9, 0.95)]],
      sousBois: [['bruyere', 0.95, [[0.52, 0.8, 1.15], [0.95, 0.9, 1.1]]]],
      herbes: [['bruyere', 1.2, [[0.55, 0.82, 1.2], [1, 0.95, 1.15]]], ['epis', 0.08, ton(1.8, 1.5, 1.2)]],
    },
    signes: [['ruches', 'pre', 0.03], ['calvaire', 'voie', 0.05]],
    lumiere: { soleil: [1.02, 0.96, 1.02], ciel: [1.01, 0.97, 1.05], ambiante: 1.04, expo: 1, sature: 0.92, ombres: [1.01, 0.98, 1.03], lumieres: [1.04, 0.99, 1] },
  },
  /* le pays des carriers : pierre bleue à fleur d'herbe, genévriers, lumière blanche */
  vollore_pamole: {
    sol: { gras: 0x6c8064, regain: 0x869a78, sec: 0xa4ae90, lande: 0x77848f, fleur: 0xa3b1bc, tapis: 0.56, champs: 0, mares: 0, pierraille: 1, roche: [1.02, 1.12, 1.27], humus: [1.6, 1.7, 1.75], couvert: 0.35 },
    flore: {
      bois: 0.55, haut: 0.8, bosquets: 0.25, fourres: 1.6, bois_mort: 0.15, fleurettes: 0.3,
      foret: [['pin', 2, ton(0.8, 0.95, 1.05)], ['chene', 1, ton(0.85, 0.98, 1.05)]],
      pres: [['pin', 1, ton(0.8, 0.95, 1.05)]],
      buissons: [['genevrier', 1, ton(0.72, 0.95, 1.1)]],
      sousBois: [['drue', 0.25, ton(1.4, 1.45, 1.7)]],
      herbes: [['drue', 0.25, ton(1.35, 1.4, 1.5)], ['bleuet', 0.18, SEC]],
    },
    signes: [['aiguille', 'pre', 0.045], ['gravats', 'pre', 0.05], ['dalles', 'pre', 0.03]],
    lumiere: { soleil: [0.98, 1.01, 1.08], ciel: [0.94, 1.02, 1.12], ambiante: 1.05, expo: 1.05, sature: 0.92, ombres: [0.94, 0.99, 1.08], lumieres: [1.01, 1.02, 1.02] },
  },
  /* la marche : prés d'un vert profond, bouleaux blancs, genêts en or, et du vent */
  marche_renaudie: {
    sol: { gras: 0x46734a, regain: 0x5f8b59, sec: 0x80a36c, lande: 0x4c7f4e, fleur: 0x9a9c3c, tapis: 0.2, champs: 0, mares: 0, pierraille: 0, roche: [1.06, 1.1, 1.08], humus: [0.95, 1.4, 1.05], couvert: 0.6 },
    flore: {
      bois: 0.7, haut: 0.95, bosquets: 0.7, fourres: 3, bois_mort: 0.2, fleurettes: 0.8,
      foret: [['bouleau', 1, ton(1.15, 1.25, 0.85, 0.4)]],
      pres: [['bouleau', 1, ton(1.2, 1.3, 0.85, 0.4)]],
      buissons: [['genet', 1, ton(1, 1, 1, 0.2)]],
      sousBois: [['genet', 0.3, ton(1.3, 1.25, 0.8, 0.2)], ['drue', 0.3, ton(0.95, 1.8, 1.2)]],
      herbes: [['genet', 0.32, ton(1.3, 1.25, 0.8, 0.2)], ['drue', 0.3, ton(0.95, 1.85, 1.2)], ['arnica', 0.12, SEC]],
    },
    signes: [['vache', 'pre', 0.04], ['pierre-levee', 'pre', 0.025]],
    lumiere: { soleil: [1.02, 1.02, 0.96], ciel: [0.86, 1, 1.12], ambiante: 1, expo: 1.02, sature: 1.05, ombres: [0.93, 1.01, 1.06], lumieres: [1.03, 1.03, 0.93] },
  },
  /* la grande route : terre battue ocre, peupliers au garde-à-vous, poussière */
  grande_chaussee: {
    sol: { gras: 0x929350, regain: 0xb3a45c, sec: 0xcda968, lande: 0xb98a58, fleur: 0xd0a670, tapis: 0.72, champs: 0, mares: 0, pierraille: 0.2, roche: [1.36, 1.12, 0.84], humus: [2.2, 1.55, 1], couvert: 0.75 },
    flore: {
      bois: 0.8, haut: 1.15, bosquets: 1.2, allee: ['peuplier', 1, ton(1, 1.08, 0.8)], fourres: 0.35, bois_mort: 0.1, fleurettes: 0.5,
      foret: [['peuplier', 1, ton(1, 1.08, 0.8)]],
      pres: [['peuplier', 1, ton(1, 1.08, 0.8)]],
      buissons: [['buisson', 1, ton(1, 1, 0.7)]],
      sousBois: [['epis', 0.25, ton(2.1, 1.65, 1.05)]],
      herbes: [['epis', 0.3, ton(2.2, 1.7, 1.05)], ['coquelicot', 0.06, SEC]],
    },
    signes: [['lieue', 'voie', 0.05], ['charrette', 'voie', 0.025]],
    lumiere: { soleil: [1.06, 1, 0.9], ciel: [1, 1, 0.98], ambiante: 1.04, expo: 1.04, sature: 0.95, ombres: [1, 0.99, 1], lumieres: [1.05, 1.01, 0.92] },
  },

  /* ── En-Bas ── */
  /* le lavoir des Fades : calcaire blanc, mousse d'eau, linge qui sèche on ne sait comment */
  gour_des_fades: {
    sol: { gras: 0x2f5a4c, regain: 0x477462, sec: 0x6a8a78, lande: 0x3c665c, fleur: 0x568474, tapis: 0.35, champs: 0, mares: 0.85, pierraille: 0.4, roche: [1.3, 1.36, 1.26], humus: [0.85, 1.55, 1.5], couvert: 0.6 },
    flore: {
      bois: 0.68, haut: 1.05, bosquets: 0.95, fourres: 1, bois_mort: 0, fleurettes: 0.5, gazon: 0.8,
      foret: [['champignon', 4, [[0.45, 1.5, 1.7], [0.7, 2.1, 2]]], ['champignon', 1, [[1.1, 0.95, 2.2], [1.5, 1.3, 2.7]]], ['stalagmite', 1.4, ton(3.1, 3.2, 2.9, 0.15)]],
      pres: [['stalagmite', 2.4, ton(3.1, 3.2, 2.9, 0.15)], ['champignon', 1.8, [[0.45, 1.5, 1.7], [0.7, 2.1, 2]]]],
      buissons: [['mousseron', 3, [[0.6, 1.6, 1.8], [1.1, 2, 2.1]]], ['stalagmite', 0.5, ton(3.1, 3.2, 2.9, 0.15)]],
      sousBois: [['fougere', 0.6, ton(0.7, 1.5, 1.2, 0.4)]],
      herbes: [['fougere', 0.34, ton(0.7, 1.5, 1.2, 0.4)], ['linaigrette', 0.14, ton(2.3, 2.5, 2.6, 0)]],
    },
    signes: [['linge', 'pre', 0.03], ['lanterne', 'voie', 0.07], ['mousserons', 'bois', 0.05]],
    lumiere: { soleil: [0.9, 1.04, 1.06], ciel: [0.8, 1.08, 1.14], ambiante: 1.08, expo: 1.04, sature: 0.96, ombres: [0.9, 1.03, 1.1], lumieres: [0.99, 1.03, 1.02] },
  },
  /* la Vaure : des champignons comme des arbres, un tapis d'humus, et quelqu'un qui a laissé les lanternes allumées */
  cavernes_vaure: {
    sol: { gras: 0x6a5c3c, regain: 0x8a7348, sec: 0xa58a5e, lande: 0x624a4a, fleur: 0x86606a, tapis: 0.5, champs: 0, mares: 0.15, pierraille: 0.1, roche: [1.12, 0.96, 0.82], humus: [1.7, 1.15, 1], couvert: 1 },
    flore: {
      bois: 0.8, haut: 1.25, bosquets: 1.1, fourres: 1.2, bois_mort: 0.8, fleurettes: 0.3, gazon: 0.5,
      foret: [['champignon', 4, [[2.1, 0.85, 0.4], [2.9, 1.5, 0.55]]], ['champignon', 2.4, [[1.25, 0.7, 1.9], [1.8, 1, 2.5]]], ['champignon', 1, [[0.6, 1.3, 1.7], [0.8, 1.6, 2]]]],
      pres: [['champignon', 3, [[2.1, 0.85, 0.4], [2.9, 1.5, 0.55]]], ['stalagmite', 1, ton(3, 2.5, 2.1, 0.2)]],
      buissons: [['mousseron', 2, [[2.6, 1.2, 0.5], [3, 1.9, 0.7]]], ['mousseron', 1.4, [[1.4, 0.8, 2.1], [1.9, 1.1, 2.6]]]],
      sousBois: [['fougere', 0.7, ton(1.3, 1.25, 0.6, 0.4)]],
      herbes: [['fougere', 0.35, ton(1.3, 1.25, 0.6, 0.4)], ['bruyere', 0.12, SEC]],
    },
    signes: [['cepes', 'pre', 0.05], ['mousserons', 'bois', 0.08], ['lanterne', 'voie', 0.1]],
    lumiere: { soleil: [1.08, 0.98, 0.86], ciel: [1.06, 0.94, 1.06], ambiante: 1.05, expo: 1.04, sature: 1, ombres: [1.04, 0.95, 1.06], lumieres: [1.05, 1, 0.92] },
  },
  /* le filon : schiste noir, minerai qui luit, rails qui ne mènent plus nulle part */
  filon_luisant: {
    sol: { gras: 0x565a52, regain: 0x6c7060, sec: 0x8c8e80, lande: 0x5c6068, fleur: 0x737a72, tapis: 0.5, champs: 0, mares: 0, pierraille: 0.95, roche: [0.78, 0.82, 0.86], humus: [1, 1.05, 0.95], couvert: 0.7 },
    flore: {
      bois: 0.55, haut: 1, bosquets: 0.8, fourres: 0.8, bois_mort: 0.5, fleurettes: 0, gazon: 0.12,
      foret: [['cristal', 3, [[5.4, 9, 1.2], [8.2, 10.6, 2]]], ['stalagmite', 2, ton(1.7, 1.8, 1.9, 0.2)]],
      pres: [['stalagmite', 2.4, ton(1.7, 1.8, 1.9, 0.2)], ['cristal', 1.2, [[5.4, 9, 1.2], [8.2, 10.6, 2]]]],
      buissons: [['eclat', 1, [[5.4, 9, 1.2], [8.2, 10.6, 2]]]],
      sousBois: [['fougere', 0.12, ton(1, 1.1, 0.7)]],
      herbes: [['fougere', 0.04, ton(1, 1.1, 0.7)]],
    },
    signes: [['wagonnet', 'voie', 0.045], ['etai', 'voie', 0.07], ['filon', 'pre', 0.03]],
    lumiere: { soleil: [1, 1.04, 0.86], ciel: [0.95, 1.05, 0.94], ambiante: 1.12, expo: 1.08, sature: 0.9, ombres: [0.96, 1.02, 0.98], lumieres: [1.02, 1.05, 0.9] },
  },
  /* la mer : sable gris, eau tiède qui éclaire par en dessous, cristaux bleus */
  mer_sans_soleil: {
    sol: { gras: 0x47535c, regain: 0x5d6a70, sec: 0x7f8680, lande: 0x4a5a6c, fleur: 0x63768a, tapis: 0.4, champs: 0, mares: 0.55, pierraille: 0.4, roche: [0.92, 1.04, 1.2], humus: [0.9, 1.2, 1.4], couvert: 0.5 },
    flore: {
      bois: 0.6, haut: 1.05, bosquets: 1, fourres: 0.95, bois_mort: 0.6, fleurettes: 0, gazon: 0.35,
      foret: [['cristal', 3, [[1.6, 5.2, 9.6], [2.6, 7.6, 11]]], ['stalagmite', 2, ton(2.7, 3, 3.4, 0.15)]],
      pres: [['stalagmite', 2.4, ton(2.5, 2.7, 3, 0.15)], ['cristal', 1.6, [[1.6, 5.2, 9.6], [2.6, 7.6, 11]]]],
      buissons: [['eclat', 1.4, [[1.6, 5.2, 9.6], [2.6, 7.6, 11]]], ['mousseron', 1, [[0.6, 1.2, 2], [0.9, 1.6, 2.4]]]],
      sousBois: [['jonc', 0.2, ton(0.9, 1.3, 1.5)]],
      herbes: [['jonc', 0.12, ton(0.9, 1.3, 1.5)]],
    },
    signes: [['barque', 'pre', 0.02], ['cristaux', 'pre', 0.03], ['lanterne', 'voie', 0.07]],
    lumiere: { soleil: [0.92, 1, 1.08], ciel: [0.88, 1, 1.1], ambiante: 1.25, expo: 1.17, sature: 0.84, ombres: [0.9, 0.98, 1.14], lumieres: [0.98, 1.01, 1.05] },
  },
  /* les cheminées : basalte en orgues, cendre, lave ; il fait bon, un peu trop */
  cheminees: {
    sol: { gras: 0x52484a, regain: 0x6a5a56, sec: 0x8c766a, lande: 0x5e4240, fleur: 0x8a5a48, tapis: 0.55, champs: 0, mares: 0, pierraille: 0.8, roche: [0.8, 0.7, 0.7], humus: [1.1, 0.85, 0.8], couvert: 0.7 },
    flore: {
      bois: 0.55, haut: 1, bosquets: 0.95, fourres: 0.6, bois_mort: 0.3, fleurettes: 0, gazon: 0.06,
      foret: [['orgue', 4, ton(1.8, 1.65, 1.7, 0.2)], ['cristal', 1, [[9.4, 3, 0.7], [11, 5, 1.2]]]],
      pres: [['orgue', 3, ton(1.8, 1.65, 1.7, 0.2)], ['stalagmite', 1, ton(1.6, 1.35, 1.3, 0.2)]],
      buissons: [['eclat', 1, [[9.4, 3, 0.7], [11, 5, 1.2]]], ['orgue', 1, ton(1.8, 1.65, 1.7, 0.2)]],
      sousBois: [['bruyere', 0.06, ton(1.6, 0.7, 0.5)]],
      herbes: [['bruyere', 0.05, ton(1.6, 0.7, 0.5)]],
    },
    signes: [['fumerolle', 'pre', 0.05], ['lanterne', 'voie', 0.05]],
    lumiere: { soleil: [1.14, 0.94, 0.78], ciel: [1.12, 0.92, 0.88], ambiante: 1.1, expo: 1.06, sature: 0.98, ombres: [1.06, 0.95, 0.94], lumieres: [1.08, 0.99, 0.88] },
  },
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
  const t = (v: V3, a = 0): number[] => [...v.map((x) => Math.sqrt(x / 4)), a];
  return [c(s.gras, s.champs), c(s.regain, s.tapis), c(s.sec, s.mares), c(s.lande, s.pierraille), c(s.fleur, 0), t(s.roche), t(s.humus, s.couvert ?? 1)];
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

  /** `part` : ce qu'une case garde des mesures de son pays (cultures, tapis, mares, pierraille) */
  constructor(
    private readonly monde: Pick<WorldMap, 'cols' | 'rows' | 'region'>,
    part: (i: number, mesure: number) => number = () => 1,
  ) {
    const { cols, rows, region } = monde;
    /* ce que chaque pays pèse autour d'une case */
    const parts: { code: number[][]; poids: Float32Array }[] = [];
    const total = new Float32Array(cols * rows);
    LISTE.forEach((pays, r) => {
      const chez = Float32Array.from(region, (x) => (x === r ? 1 : 0));
      if (!chez.some(Boolean)) return;
      const poids = flou(chez, cols, rows, 1.7, 0);
      for (let i = 0; i < poids.length; i++) total[i] = total[i]! + poids[i]!;
      parts.push({ code: encoder(pays), poids });
    });
    this.sol = tisser(cols, rows, (i, k, q) => {
      let v = 0;
      for (const { code, poids } of parts) if (poids[i]! > 0) v += poids[i]! * code[k]![q]!;
      return (v / total[i]!) * (q === 3 && k < 4 ? part(i, k) : 1);
    });
  }

  /** Le pays d'une plante : aux confins, les essences se mêlent au lieu de s'arrêter net. */
  en(x: number, z: number): Identite {
    const m = this.monde;
    const c = Math.floor(x + (bruit2(x * 0.23, z * 0.23) - 0.5) * 5 + (alea(x * 97, z * 89, 7) - 0.5) * 4.5);
    const r = Math.floor(z + (bruit2(x * 0.23 + 40, z * 0.23) - 0.5) * 5 + (alea(x * 83, z * 101, 9) - 0.5) * 4.5);
    return LISTE[m.region[Math.min(m.rows - 1, Math.max(0, r)) * m.cols + Math.min(m.cols - 1, Math.max(0, c))]!]!;
  }

  /** La lumière qu'il fait là où l'on regarde : celle des pays alentour, chacun pour sa part. */
  lumiere(x: number, z: number): LumierePays {
    const m = this.monde;
    const o = eteinte();
    const cases = new Map<number, number>();
    for (let b = -6; b <= 6; b += 2)
      for (let a = -6; a <= 6; a += 2) {
        const r = m.region[Math.min(m.rows - 1, Math.max(0, Math.floor(z + b))) * m.cols + Math.min(m.cols - 1, Math.max(0, Math.floor(x + a)))]!;
        cases.set(r, (cases.get(r) ?? 0) + 1);
      }
    for (const [r, n] of cases) mesurer(o, LISTE[r]!.lumiere, (v, w) => v + (w * n) / 49);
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
