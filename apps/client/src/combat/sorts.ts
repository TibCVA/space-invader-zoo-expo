/**
 * Un sort, un geste : ce qu'on voit et ce qu'on entend quand il part, puis quand il porte.
 *
 * La scène règle le rythme (le héros lève la main, la caméra, la cascade d'une troupe à l'autre) ; cette table dit ce
 * qui fait qu'on reconnaît « Voile de pluie » sans lire son nom. Les sorts qui blessent gardent leur chute dans la
 * scène, faite de coups et de souffles : ici, seulement leurs couleurs et leurs bruits.
 */
import * as THREE from 'three';
import { FEU, SPECTRE, type Effets, type Palette, type SonCombat } from './effets.js';

export interface Geste {
  /** la main se lève, puis le sort porte */
  readonly sons: readonly [SonCombat, SonCombat];
  readonly c: Palette;
  /** faux quand cela ne part pas de la main, mais du sol ou du ciel */
  readonly file?: false;
  /** d'un seul tenant, pour tout le camp visé, avant que les troupes ne soient touchées une à une */
  readonly champ?: (f: Effets, lieux: readonly THREE.Vector3[], main: THREE.Vector3) => Promise<void>;
  /** sur chaque troupe : ses pieds, sa taille */
  readonly sur?: (f: Effets, p: THREE.Vector3, h: number) => void;
}

const EAU = [0xf2fdff, 0x3fb4ff, 0x20405a] as const;
const ROSEE = [0xf6fff4, 0x8fe6d0, 0x2a4a44] as const;
const AUBE = [0xfffdf0, 0xffe39a, 0x5a4a2a] as const;
const FEUILLE = [0xf0ffc0, 0x6fd23a, 0x23301a] as const;
const ECORCE = [0xffe6b0, 0xa8783a, 0x2e2114] as const;
const CENDRE = [0xffc890, 0xb0785a, 0x3a3430] as const;
const BRUME = [0xf6f8fa, 0xc2ccd4, 0x9aa3a8] as const;
const LUNE = [0xffffff, 0xbfd0ff, 0x2a3048] as const;

const milieu = (l: readonly THREE.Vector3[]): THREE.Vector3 => l.reduce((v, p) => v.addScaledVector(p, 1 / Math.max(1, l.length)), new THREE.Vector3());

export const GESTES: Readonly<Record<string, Geste>> = {
  /* ── Braises ── */
  braises_1: { sons: ['enclume', 'flamme'], c: FEU },
  braises_2: {
    sons: ['enclume', 'lame'],
    c: FEU,
    sur: (f, p, h) => f.tremper(p, h),
  },
  braises_3: {
    sons: ['souffle', 'malefice'],
    c: CENDRE,
    sur: (f, p, h) => {
      f.vrille(p, h * 1.15, CENDRE, 1.3, 0.4);
      f.voiler(p, h * 0.8, 0x5a524c, 0x2e2a28, 26);
    },
  },
  braises_4: { sons: ['flamme', 'explosion'], c: FEU },
  braises_5: { sons: ['flamme', 'foyer'], c: FEU },
  braises_6: { sons: ['lancer', 'explosion'], c: FEU },
  braises_7: { sons: ['souffle', 'flamme'], c: FEU },
  braises_8: { sons: ['terre', 'explosion'], c: FEU },

  /* ── Sources ── */
  sources_1: {
    sons: ['pluie', 'soin'],
    c: ROSEE,
    sur: (f, p, h) => f.perler(p, h, ROSEE),
  },
  sources_3: {
    sons: ['vague', 'soin'],
    c: EAU,
    sur: (f, p, h) => {
      f.vrille(p, h * 1.5, EAU, 1.3, 0.42);
      f.onde(p, 0.7, EAU, 0.8);
      f.eclairer(p, EAU[1], 4, 4);
    },
  },
  sources_4: {
    sons: ['pluie', 'faveur'],
    c: EAU,
    file: false,
    sur: (f, p, h) => {
      f.averse(p, h, EAU);
      f.bulle(p, h, EAU, 1.6);
    },
  },
  sources_5: {
    sons: ['terre', 'vague'],
    c: EAU,
    file: false,
    sur: (f, p, h) => f.source(p, h),
  },
  sources_6: {
    sons: ['vague', 'faveur'],
    c: EAU,
    file: false,
    champ: (f, l, main) => f.courir(main, l, EAU),
    sur: (f, p) => f.eclabousser(p, EAU),
  },
  sources_7: {
    sons: ['cloche', 'soin'],
    c: AUBE,
    file: false,
    sur: (f, p, h) => {
      f.rayons(p, h * 3, AUBE, 1.8);
      f.neiger(p, h, 0xffffff, 0xffe9b0);
    },
  },
  sources_8: {
    sons: ['vague', 'cloche'],
    c: EAU,
    file: false,
    champ: async (f, l) => {
      const m = milieu(l);
      f.source(m, 1.5);
      f.onde(m, 2.6, EAU, 1.1);
      await f.jaillir(m, l, EAU);
    },
    sur: (f, p, h) => {
      f.eclabousser(p, EAU);
      f.bulle(p, h, ROSEE, 1.5);
    },
  },

  /* ── Brumes ── */
  brumes_1: {
    sons: ['spectre', 'givre'],
    c: BRUME,
    file: false,
    sur: (f, p) => f.napper(p, BRUME),
  },
  brumes_4: {
    sons: ['hulotte', 'ailes'],
    c: LUNE,
    file: false,
    champ: (f, l, main) => f.planer(main, milieu(l), LUNE),
    sur: (f, p, h) => f.neiger(p, h, 0xf4f0e4, 0xc8c4d8),
  },
  brumes_6: {
    sons: ['spectre', 'souffle'],
    c: SPECTRE,
    file: false,
    champ: (f, l) => f.croiser(l, SPECTRE),
    sur: (f, p, h) => f.voiler(p, h * 0.5, 0x211c30, 0x4a3f78, 24),
  },
  brumes_7: {
    sons: ['spectre', 'tonnerre'],
    c: SPECTRE,
    sur: (f, p, h) => f.maudire(p, h, SPECTRE),
  },
  brumes_8: {
    sons: ['souffle', 'spectre'],
    c: BRUME,
    file: false,
    sur: (f, p, h) => {
      f.napper(p, BRUME);
      f.vrille(p, h * 1.3, BRUME, 1.6, 0.46);
      f.bulle(p, h, LUNE, 1.8);
    },
  },

  /* ── Racines ── */
  racines_1: {
    sons: ['ronces', 'faveur'],
    c: ECORCE,
    sur: (f, p, h) => f.ecorcer(p, h),
  },
  racines_2: { sons: ['feuillage', 'ronces'], c: FEUILLE },
  racines_3: {
    sons: ['feuillage', 'faveur'],
    c: FEUILLE,
    file: false,
    sur: (f, p, h) => {
      f.rayons(p, h * 2.6, FEUILLE, 1.6);
      f.effeuiller(p, h);
    },
  },
  racines_4: {
    sons: ['meute', 'feuillage'],
    c: FEUILLE,
    sur: (f, p) => f.napper(p, BRUME),
  },
  racines_5: {
    sons: ['terre', 'ronces'],
    c: FEUILLE,
    file: false,
    sur: (f, p, h) => f.ronces(p, h * 0.6),
  },
  racines_6: { sons: ['terre', 'fracas'], c: ECORCE },
  racines_8: {
    sons: ['terre', 'clameur'],
    c: FEUILLE,
    file: false,
    sur: (f, p, h) => {
      f.ecorcer(p, h);
      f.effeuiller(p, h);
    },
  },
};

/** Le geste d'un sort qu'on ne connaît pas encore : une simple lueur, plutôt que rien. */
export const GESTE_SIMPLE: Geste = {
  sons: ['spectre', 'faveur'],
  c: SPECTRE,
  sur: (f, p, h) => f.benir(p, h, SPECTRE),
};
