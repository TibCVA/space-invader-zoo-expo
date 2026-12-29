/** Forêts, prairies et landes : tout ce qui pousse, par tuiles instanciées et sous le vent. */
import * as THREE from 'three';
import { TERRAINS, type Terrain as Nature, type WorldMap } from '@auvergne/engine';
import { CLARTES, lumiereDe, type Clarte } from './antre.js';
import * as essences from './arbres.js';
import type { Detail } from './arbres.js';
import { HERBE, teindre, tirer, type Pays, type Semence } from './pays.js';
import { alea, bruit2, TUILE, type Relief } from './relief.js';
import { habiller, retenir, uPercee } from '../rendu/communs.js';
import type { Qualite } from '../rendu/qualite.js';

interface Plan {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
  idx: number[];
}
const neuf = (): Plan => ({ pos: [], nor: [], uv: [], col: [], idx: [] });

function geometrie(p: Plan): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
  g.setIndex(p.idx);
  return g;
}

/** Touffe : deux ou trois plans croisés pris dans une case de l'atlas. */
export function touffe(cu: number, cv: number, plans: number, l: number, h: number): THREE.BufferGeometry {
  const p = neuf();
  for (let i = 0; i < plans; i++) {
    const a = (i / plans) * Math.PI + 0.3;
    const c = Math.cos(a) * l * 0.5;
    const s = Math.sin(a) * l * 0.5;
    const b = p.pos.length / 3;
    for (const [m, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      p.pos.push(c * m, y * h, s * m);
      p.nor.push(0, 1, 0);
      p.uv.push((cu + 0.5 + m * 0.48) / 4, 1 - (cv + 0.99 - y * 0.97) / 4);
      const o = 0.82 + y * 0.42;
      p.col.push(o, o, o);
    }
    p.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  return geometrie(p);
}

/** Coussin : des plans couchés vers l'extérieur ; se lit aussi bien d'en haut que de côté. */
export function coussin(cu: number, cv: number, cartes: number, l: number, h: number, ouverture: number): THREE.BufferGeometry {
  const p = neuf();
  for (let i = 0; i < cartes; i++) {
    const a = (i / cartes) * Math.PI * 2 + alea(i, 77) * 0.7;
    const o = ouverture * (0.45 + alea(i, 78) * 0.75);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const b = p.pos.length / 3;
    for (const [m, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      const r = 0.02 + y * Math.sin(o) * h;
      const w = m * l * 0.5 * (0.75 + y * 0.25);
      p.pos.push(c * r - s * w, y * Math.cos(o) * h, s * r + c * w);
      p.nor.push(c * 0.3, 0.95, s * 0.3);
      p.uv.push((cu + 0.5 + m * 0.48) / 4, 1 - (cv + 0.99 - y * 0.97) / 4);
      const v = 0.6 + y * 0.45;
      p.col.push(v, v, v);
    }
    p.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  return geometrie(p);
}

const atlas = new Map<string, Promise<THREE.Texture>>();
/** la planche des arbres, chargée en même temps que celle des herbes */
let ramures: THREE.Texture | null = null;
export function chargerFeuillage(q: Qualite): Promise<THREE.Texture> {
  const lire = (url: string): Promise<THREE.Texture> =>
    new THREE.TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(4, q.anisotropie);
      return t;
    });
  return retenir(atlas, 'feuillage', async () => {
    const [herbes, arbres] = await Promise.all([lire('/tex/feuillage.webp'), lire('/tex/arbres.webp')]);
    ramures = arbres;
    return herbes;
  });
}

/** Emplacement du héros suivi : les arbres s'écartent pour ne jamais le cacher. */
export { uPercee };

/** Toutes les plantes d'une tuile en un seul appel : la case de l'atlas voyage dans le rouge de la teinte, par paliers de huit. */
const SOMMET_NAPPE = /* glsl */ `{ float k=floor(instanceColor.r/8.+.001); vColor.rgb=mix(color.rgb,vec3(1.),.3)*vec3(instanceColor.r-k*8.,instanceColor.gb); vMapUv+=vec2(mod(k,4.),-floor(k/4.))/4.; }`;

export function matiereFeuillage(t: THREE.Texture, vent: number, q: Qualite, horsCarte = false, sorte: 'arbre' | 'nappe' | '' = ''): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide, alphaTest: q.msaa ? 0.35 : 0.42, roughness: 0.82, envMapIntensity: 0.5 });
  m.alphaToCoverage = q.msaa > 0;
  return habiller(m, {
    vent,
    masquer: true,
    horsCarte,
    uniforms: { uPercee },
    sommetDecl: 'uniform vec4 uPercee;',
    sommetFin: horsCarte ? '' : '{ }',
    /* les ramures frissonnent, le bois non */
    sommet: ({ '': '', nappe: SOMMET_NAPPE, arbre: `if(uv.y>.25) transformed+=vec3(sin(uT*3.9+position.x*23.+position.y*13.),sin(uT*3.1+position.z*21.),cos(uT*3.5+position.y*17.))*.006*uVent;` }[sorte]) + (horsCarte ? '' : /* glsl */ `{ vec3 o0=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec2 dp=o0.xz-uPercee.xy; dp.y=dp.y>0.?dp.y*.62:dp.y*1.3; transformed*=mix(1.,smoothstep(.45,1.5,length(dp))*.8+.2,uPercee.z); }`),
    /* la nuit éteint les couleurs vives : genêts, fleurs et hêtres roux ne luisent pas */
    fragCouleur: /* glsl */ `{ float g=dot(diffuseColor.rgb,vec3(.3,.59,.11)); float vif=smoothstep(.12,.5,max(diffuseColor.r,diffuseColor.b*1.2)); diffuseColor.rgb=mix(diffuseColor.rgb,g*vec3(.62,.72,.86)*mix(1.,.55,vif),uNuit*(.3+.55*vif)); }`,
    /* la lumière traverse les feuilles à contre-jour ; les deux faces s'éclairent pareil */
    fragNormale: /* glsl */ `normal*=faceDirection;`,
    fragEmission: /* glsl */ `{ vec3 v=normalize(vMonde-cameraPosition); float tr=pow(max(dot(v,uSoleilDir),0.),3.)*.5+.05; totalEmissiveRadiance+=diffuseColor.rgb*uSoleilCol*tr*.16; totalEmissiveRadiance+=min(diffuseColor.rgb,vec3(1.6))*smoothstep(6.,10.,max(vColor.r,max(vColor.g,vColor.b)))*.6; }`,
  });
}

/** Chaque essence : son dessin, ses silhouettes (graines), sa taille en cases. */
const ESSENCES = {
  sapin: { faire: essences.sapin, graines: [0, 1, 2, 3], taille: 1.42 },
  hetre: { faire: essences.hetre, graines: [3, 8, 14], taille: 1.3 },
  chene: { faire: essences.chene, graines: [2, 7, 11], taille: 1.18 },
  bouleau: { faire: essences.bouleau, graines: [1, 5], taille: 1.22 },
  pin: { faire: essences.pin, graines: [4, 9], taille: 1.45 },
  buisson: { faire: essences.buisson, graines: [2, 5, 6], taille: 0.4 },
  peuplier: { faire: essences.peuplier, graines: [2, 6], taille: 2.7 },
  genevrier: { faire: essences.genevrier, graines: [1, 4], taille: 0.62 },
  genet: { faire: essences.genet, graines: [1, 3], taille: 0.44 },
  rosier: { faire: essences.rosier, graines: [2, 5], taille: 0.42 },
  /** les fûts gris que l'eau ou la foudre a tués */
  chandelle: { faire: essences.boisMort, graines: [0, 3], taille: 1.5 },
  mort: { faire: essences.boisMort, graines: [0, 1, 2], taille: 0.75 },
  /** sous terre */
  champignon: { faire: essences.champignon, graines: [1, 4, 7], taille: 1.3 },
  mousseron: { faire: essences.champignon, graines: [2, 5], taille: 0.46 },
  cristal: { faire: essences.cristal, graines: [1, 3, 6], taille: 1 },
  eclat: { faire: essences.cristal, graines: [2, 4], taille: 0.42 },
  stalagmite: { faire: essences.stalagmite, graines: [1, 2, 5], taille: 1.35 },
  orgue: { faire: essences.orgues, graines: [1, 3], taille: 1.15 },
} as const;
export type Espece = keyof typeof ESSENCES;
/** Au loin, trois silhouettes suffisent ; la teinte et la carrure font le reste. */
const DE_LOIN: Partial<Record<Espece, readonly [Espece, number, number, number, number?]>> = { sapin: ['sapin', 1, 1, 1], hetre: ['hetre', 1, 1, 1], bouleau: ['hetre', 1.35, 1.2, 1.4], buisson: ['hetre', 0.85, 0.85, 0.95], chene: ['chene', 1, 1, 1], pin: ['chene', 0.78, 0.96, 1.35], peuplier: ['chene', 1, 1, 1, 0.34], genevrier: ['sapin', 1.1, 1.1, 1.1, 0.8], genet: ['hetre', 3.4, 1.8, 0.6], rosier: ['hetre', 2.8, 0.95, 2.4], chandelle: ['chandelle', 1, 1, 1], champignon: ['champignon', 1, 1, 1], cristal: ['cristal', 1, 1, 1], stalagmite: ['stalagmite', 1, 1, 1], orgue: ['orgue', 1, 1, 1] };
const AU_LOIN = [...new Set(Object.values(DE_LOIN).map(([e]) => e))];

/** Les plantes basses : case de l'atlas, largeur, hauteur. */
const PLANTES: readonly (readonly [number, number, number])[] = [
  /* gazon : herbe, jaunes, blanches, joncs */
  [8, 0.26, 0.13], [9, 0.24, 0.16], [10, 0.24, 0.16], [11, 0.34, 0.36],
  /* sous-bois et landes : fougère, callune, myrtille, genêt */
  [12, 0.44, 0.22], [13, 0.28, 0.18], [14, 0.3, 0.2], [15, 0.32, 0.32],
  /* nappes : graminées, coquelicots, bleuets, digitales, marguerites, herbe drue, gentianes, arnicas */
  [0, 0.42, 0.34], [1, 0.36, 0.26], [2, 0.36, 0.26], [3, 0.36, 0.42], [4, 0.36, 0.26], [5, 0.44, 0.27], [6, 0.38, 0.27], [7, 0.36, 0.26],
];
/** Le gazon prend la couleur de son pré. */
const [REGAIN, SECHE] = [new THREE.Color(), new THREE.Color()];
const brinDe = (regain: number, sec: number, h: number): THREE.Color => {
  const c = REGAIN.setHex(regain).lerp(SECHE.setHex(sec), h * 0.9);
  return new THREE.Color().setRGB(c.r * 3, c.g * 2.45, c.b * 6, THREE.LinearSRGBColorSpace);
};
const NOMS = Object.keys(ESSENCES) as Espece[];

interface Semis {
  readonly m: THREE.Matrix4;
  readonly c: THREE.Color;
}
interface Tuile {
  x: number;
  z: number;
  /** du plus fin au plus sobre ; rien tant qu'elle n'est pas plantée */
  rangs: [THREE.InstancedMesh[], THREE.InstancedMesh[], THREE.InstancedMesh[]] | null;
  /** le gazon, semé à nos pieds */
  herbes: THREE.InstancedMesh | null;
  /** nappes de fleurs, hautes herbes et fougères, qui se voient de plus loin */
  nappes: THREE.InstancedMesh | null;
}

/** L'ombre d'un arbre se contente du bois et d'une partie des ramures. */
const allegerOmbre = (m: THREE.InstancedMesh): void => {
  m.onBeforeShadow = (_r, _o, _c, _s, g) => g.setDrawRange(0, (g.userData['ombre'] as number | undefined) ?? Infinity);
  m.onAfterShadow = (_r, _o, _c, _s, g) => g.setDrawRange(0, Infinity);
};

export class Vegetation {
  readonly groupe = new THREE.Group();
  private readonly tuiles: Tuile[] = [];
  private readonly mArbre: THREE.MeshStandardMaterial;
  private readonly mHerbe: THREE.MeshStandardMaterial;
  private readonly geo = new Map<string, THREE.BufferGeometry>();
  /** deux gabarits pour toutes les herbes : le brin dressé et le bouquet ouvert */
  private readonly brin: THREE.BufferGeometry;
  private readonly bouquet: THREE.BufferGeometry;
  /** sous terre, ce que les plantes éclairent autour d'elles, à mesure qu'elles se plantent */
  readonly clartes: Clarte[] = [];
  private readonly fin: boolean;

  constructor(
    private readonly monde: WorldMap,
    private readonly relief: Relief,
    private readonly q: Qualite,
    tex: THREE.Texture,
    /** cases à laisser dégagées (lieux, entrées) */
    private readonly libres: Set<number>,
    /** terrain qui doit rester lisible : ni buisson, ni genêt, ni callune */
    private readonly rase: ((x: number, z: number) => boolean) | undefined,
    private readonly pays: Pays,
  ) {
    this.mArbre = matiereFeuillage(ramures ?? tex, 0.03, q, false, 'arbre');
    this.mHerbe = matiereFeuillage(tex, 0.16, q, false, 'nappe');
    this.fin = q.nom === 'haut' || q.nom === 'ultra';
    this.brin = touffe(0, 0, 2, 1, 1);
    this.bouquet = coussin(0, 0, this.fin ? 4 : 3, 1, 1, 0.72);
    for (let z = TUILE / 2; z < monde.rows + TUILE / 2; z += TUILE) for (let x = TUILE / 2; x < monde.cols + TUILE / 2; x += TUILE) this.tuiles.push({ x, z, rangs: null, herbes: null, nappes: null });
  }

  private nature(c: number, r: number): Nature | null {
    if (c < 0 || r < 0 || c >= this.monde.cols || r >= this.monde.rows) return null;
    return TERRAINS[this.monde.terrain[r * this.monde.cols + c]!]!;
  }

  /** cases de forêt parmi les quatre voisines */
  private bois(c: number, r: number): number {
    return [this.nature(c - 1, r), this.nature(c + 1, r), this.nature(c, r - 1), this.nature(c, r + 1)].filter((n) => n === 'foret').length;
  }

  private geometrie(e: Espece, v: number, d: Detail): THREE.BufferGeometry {
    const clef = `${e}${v}${d}`;
    let g = this.geo.get(clef);
    if (!g) this.geo.set(clef, (g = ESSENCES[e].faire(ESSENCES[e].graines[v]!, d)));
    return g;
  }

  /** chaussée, chemin ou rive : rien n'y pousse */
  private occupe(x: number, z: number, marge = 0): boolean {
    return this.relief.peint(x, z, 1) > 0.05 + marge || this.relief.peint(x, z, 0) > 0.05 || this.relief.peint(x, z, 2) < 0.62 - marge;
  }

  /** Quelle essence pousse là : celles de son pays, qui aiment se tenir entre elles. */
  private essence(l: readonly Semence<Espece>[], c: number, r: number, k: number): Semence<Espece> {
    const entre = Math.min(0.999, Math.max(0, (bruit2(c * 0.15 + 90, r * 0.15) - 0.5) * 1.7 + 0.5));
    return tirer(l, entre * 0.55 + alea(c, r, 50 + k) * 0.45)!;
  }

  private planter(tuile: Tuile): NonNullable<Tuile['rangs']> {
    const [tx, tz] = [Math.floor(tuile.x / TUILE), Math.floor(tuile.z / TUILE)];
    const rangs: NonNullable<Tuile['rangs']> = [[], [], []];
    const listes = new Map<string, Semis[]>();
    const semer = (e: Espece, v: number, s: Semis): void => {
      const luit = this.monde.dessous === 0 && CLARTES[e];
      if (luit) {
        const p = s.m.elements;
        const large = Math.hypot(p[0]!, p[1]!, p[2]!);
        this.clartes.push({ x: p[12]!, z: p[14]!, force: luit[0], rayon: luit[1] * (0.6 + large * 0.5), teinte: lumiereDe(s.c) });
      }
      const clef = `${e} ${v}`;
      const l = listes.get(clef);
      if (l) l.push(s);
      else listes.set(clef, [s]);
    };
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const poser = (x: number, z: number, y: number, larg: number, haut: number, s: number, penche: number): THREE.Matrix4 =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set((alea(s, 70) - 0.5) * penche, alea(s, 80) * 6.28, (alea(s, 90) - 0.5) * penche)), new THREE.Vector3(larg, haut, larg));
    /* par tuile, deux silhouettes des essences communes et une des rares : assez pour varier, assez peu pour dessiner d'un trait */
    const silhouette = (esp: Espece, h: number): number => {
      const n = ESSENCES[esp].graines.length;
      return (Math.floor(alea(tx, tz, NOMS.indexOf(esp)) * n) + (h < 0.5 || (esp !== 'sapin' && esp !== 'hetre') ? 0 : 1 + (n > 3 ? (tx + tz) % 2 : 0))) % n;
    };
    for (let r = tz * TUILE; r < Math.min(this.monde.rows, (tz + 1) * TUILE); r++)
      for (let c = tx * TUILE; c < Math.min(this.monde.cols, (tx + 1) * TUILE); c++) {
        const n = this.nature(c, r);
        const i = r * this.monde.cols + c;
        if (!n || n === 'eau' || this.libres.has(i)) continue;
        const { flore } = this.pays.en(c + 0.5, r + 0.5);
        const dense = bruit2(c * 0.21 + 3, r * 0.21 + 8);
        const voisins = this.bois(c, r);
        const oree = n === 'foret' ? voisins < 4 : voisins > 0;
        let nb = 0;
        if (n === 'foret') nb = this.q.arbres * (oree ? 0.85 : 0.72) * (0.7 + dense * 0.6) * flore.bois;
        else if (n === 'prairie') nb = ((dense > 0.68 ? 0.5 : 0.07) + (oree ? 0.25 : 0)) * flore.bosquets;
        else if (n === 'pente' || n === 'lande') nb = ((dense > 0.6 ? 0.45 : 0.12) + (oree ? 0.2 : 0)) * flore.bosquets;
        else if (n === 'rocher') nb = 0.3 * Math.min(1.6, flore.bosquets);
        nb = Math.floor(nb + alea(c, r, 20));
        /* devant un lieu ou un objet, les arbres restent bas ; un rang plus loin et sur les côtés, ils grandissent doucement */
        const libre = (dc: number, dr: number): boolean => this.libres.has(i + dr * this.monde.cols + dc);
        const devant = libre(0, -1) || libre(-1, -1) || libre(1, -1) ? 0.42 : libre(0, -2) || libre(-1, -2) || libre(1, -2) ? 0.62 : libre(0, -3) || libre(-1, 0) || libre(1, 0) ? 0.8 : 1;
        for (let k = 0; k < nb; k++) {
          const x = c + 0.08 + alea(c, r, 30 + k) * 0.84;
          const z = r + 0.08 + alea(c, r, 40 + k) * 0.84;
          if (this.occupe(x, z)) continue;
          const alt = this.relief.hauteur(x, z);
          const [esp, , tons] = this.essence(n === 'foret' ? flore.foret : flore.pres, c, r, k);
          const s = i * 9 + k;
          /* les vieux dominent, les jeunes comblent ; l'orée descend vers le pré */
          const age = alea(c, r, 60 + k);
          const taille = ESSENCES[esp].taille * (0.58 + age * 0.62) * devant * (devant === 1 ? flore.haut : 1) * (n === 'rocher' ? 0.6 : 1) * (oree && n === 'foret' ? 0.88 : 1);
          const larg = taille * (0.92 + alea(c, r, 95 + k) * 0.24);
          const col = teindre(tons, alea(c, r, 100 + k), 0.86 + alea(c, r, 110 + k) * 0.3);
          semer(esp, silhouette(esp, alea(s, 12)), { m: poser(x, z, alt - 0.02, larg, taille, s, 0.1), c: col });
        }
        /* les arbres d'alignement, au nord et sur les côtés de la route : jamais entre elle et nous */
        if (flore.allee && n !== 'route' && n !== 'chemin' && this.nature(c, r - 1) !== 'route' && this.nature(c, r - 2) !== 'route' && (this.nature(c, r + 1) === 'route' || this.nature(c - 1, r) === 'route' || this.nature(c + 1, r) === 'route') && alea(c, r, 25) < 0.72) {
          const [esp, , tons] = flore.allee;
          const [x, z] = [c + 0.4 + alea(c, r, 26) * 0.2, r + 0.35 + alea(c, r, 27) * 0.2];
          const taille = ESSENCES[esp].taille * (0.95 + alea(c, r, 28) * 0.25) * devant;
          if (this.relief.peint(x, z, 0) < 0.1 && !this.occupe(x, z)) semer(esp, silhouette(esp, alea(c, r, 29)), { m: poser(x, z, this.relief.hauteur(x, z) - 0.02, taille, taille, i, 0.05), c: teindre(tons, alea(c, r, 29)) });
        }
        /* l'ourlet : buissons des deux côtés de l'orée, et le bois tombé qu'on ne ramasse pas */
        const nBuissons = n === 'chemin' || n === 'route' || n === 'falaise' ? 0 : Math.floor((oree ? (n === 'foret' ? 1.3 : 1.1) : n === 'foret' ? 0.35 : n === 'prairie' && dense > 0.62 ? 0.3 : 0.07) * (this.fin ? 1 : 0.6) * flore.fourres + alea(c, r, 21));
        for (let k = 0; k < nBuissons; k++) {
          const x = c + alea(c, r, 130 + k);
          const z = r + alea(c, r, 140 + k);
          if (this.occupe(x, z) || this.rase?.(x, z)) continue;
          const s = i * 9 + k + 5;
          const [esp, , tons] = tirer(flore.buissons, alea(s, 17))!;
          const taille = ESSENCES[esp].taille * (0.55 + alea(s, 13) * 0.75) * Math.max(0.7, devant);
          semer(esp, silhouette(esp, alea(s, 15)), { m: poser(x, z, this.relief.hauteur(x, z) - 0.03, taille * 1.15, taille, s, 0.2), c: teindre(tons, alea(s, 16), 0.8 + alea(s, 14) * 0.45) });
        }
        if (alea(c, r, 22) < flore.bois_mort * (n === 'foret' ? (oree ? 0.22 : 0.1) : oree ? 0.08 : n === 'pente' || n === 'rocher' ? 0.05 : 0.012)) {
          const x = c + 0.2 + alea(c, r, 150) * 0.6;
          const z = r + 0.2 + alea(c, r, 160) * 0.6;
          if (!this.occupe(x, z) && !this.rase?.(x, z)) {
            const taille = ESSENCES.mort.taille * (0.75 + alea(c, r, 23) * 0.5) * Math.max(0.7, devant);
            semer('mort', silhouette('mort', alea(c, r, 24)), { m: poser(x, z, this.relief.hauteur(x, z) - 0.01, taille, taille, i * 9 + 8, 0.12), c: new THREE.Color(1, 1, 1) });
          }
        }
      }
    const lot = (l: readonly Semis[], g: THREE.BufferGeometry, frere?: THREE.InstancedMesh): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(g, this.mArbre, l.length);
      if (frere) {
        m.instanceMatrix = frere.instanceMatrix;
        m.instanceColor = frere.instanceColor;
        m.boundingSphere = frere.boundingSphere;
      } else {
        l.forEach((a, k) => {
          m.setMatrixAt(k, a.m);
          m.setColorAt(k, a.c);
        });
        m.computeBoundingSphere();
      }
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      allegerOmbre(m);
      this.groupe.add(m);
      return m;
    };
    for (const [clef, l] of listes) {
      const [esp, v] = clef.split(' ') as [Espece, string];
      const moyen = lot(l, this.geometrie(esp, Number(v), 1));
      rangs[1].push(moyen);
      rangs[0].push(this.fin ? lot(l, this.geometrie(esp, Number(v), 0), moyen) : moyen);
    }
    for (const esp of AU_LOIN) {
      const siens = [...listes].flatMap(([clef, l]) => {
        const [vers, vr, vg, vb, large = 1] = DE_LOIN[clef.split(' ')[0] as Espece] ?? [];
        return vers === esp ? l.map((a) => ({ m: large === 1 ? a.m : a.m.clone().scale(new THREE.Vector3(large, 1, large)), c: a.c.clone().setRGB(a.c.r * vr!, a.c.g * vg!, a.c.b * vb!, THREE.LinearSRGBColorSpace) })) : [];
      });
      if (siens.length) rangs[2].push(lot(siens, this.geometrie(esp, silhouette(esp, 0), 2)));
    }
    return rangs;
  }

  /** Les herbes ne sont semées qu'à l'approche, et retirées au loin. */
  private semer(t: Tuile, enNappes: boolean): THREE.InstancedMesh | null {
    const l: Semis[] = [];
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const c0 = Math.round(t.x - TUILE / 2);
    const r0 = Math.round(t.z - TUILE / 2);
    const ajout = (g: number, x: number, z: number, s: number, a: number, c: THREE.Color): void => {
      const [k, larg, haut] = PLANTES[g]!;
      l.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, this.relief.hauteur(x, z) - 0.015, z), q.setFromAxisAngle(Y, a * 6.28), new THREE.Vector3(s * larg, s * haut, s * larg)), c: c.clone().setRGB(Math.min(7.9, c.r) + k * 8, c.g, c.b, THREE.LinearSRGBColorSpace) });
    };
    for (let r = r0; r < Math.min(this.monde.rows, r0 + TUILE); r++)
      for (let c = c0; c < Math.min(this.monde.cols, c0 + TUILE); c++) {
        const n = this.nature(c, r);
        if (!n || n === 'eau' || n === 'falaise') continue;
        const f = n === 'prairie' || n === 'lande' ? 1 : n === 'pente' ? 0.7 : n === 'humide' ? 0.8 : n === 'foret' ? 0.45 : n === 'chemin' || n === 'route' ? 0.55 : 0.25;
        const lieu = this.libres.has(r * this.monde.cols + c);
        const oree = n !== 'foret' && this.bois(c, r) > 0;
        const nb = Math.round(enNappes ? Math.min(16, 5 + this.q.herbe * 0.36) * (lieu ? 0.35 : 1) : this.q.herbe * f * 0.8 * (this.pays.en(c + 0.5, r + 0.5).flore.gazon ?? 1));
        for (let k = 0; k < nb; k++) {
          const g0 = enNappes ? 700 : 200;
          const x = c + alea(c, r, g0 + k);
          const z = r + alea(c, r, g0 + 50 + k);
          if (this.relief.peint(x, z, 1) > 0.12 || this.relief.peint(x, z, 0) > 0.02 || this.relief.peint(x, z, 2) < 0.56) continue;
          if (this.relief.normale(x, z)[1] < 0.8) continue;
          const h = alea(c, r, g0 + 100 + k);
          const s = 0.75 + alea(c, r, g0 + 150 + k) * 0.6;
          const a = alea(c, r, g0 + 200 + k);
          const { flore, sol } = this.pays.en(x, z);
          if (!enNappes) {
            const fleuri = bruit2(c * 0.35 + 11, r * 0.35 + 5);
            const g = n === 'humide' ? (h < 0.5 ? 3 : 0) : fleuri > 0.62 && h < 0.4 * flore.fleurettes ? 1 : fleuri < 0.34 && h < 0.35 * flore.fleurettes ? 2 : 0;
            ajout(g, x, z, s, a, g === 3 ? new THREE.Color(0.95, 0.95, 0.95) : brinDe(sol.regain, sol.sec, bruit2(x * 0.11, z * 0.11)));
            continue;
          }
          if (this.rase?.(x, z)) continue;
          if (n === 'humide' && h < 0.55) {
            ajout(3, x, z, s * 1.2, a, new THREE.Color(1, 1, 1));
            continue;
          }
          /* les nappes : chaque plante a ses taches, qui s'éclaircissent sur leurs bords */
          const plantes = n === 'foret' || oree ? flore.sousBois : flore.herbes;
          const grain = bruit2(x * 1.1 + 3, z * 1.1) * 0.3;
          let v = n === 'chemin' || n === 'route' ? h * 3 : h;
          for (const [i, [nom, part, tons]] of plantes.entries()) {
            const la = part * Math.min(1.7, Math.max(0, (bruit2(x * 0.33 + i * 17 + 11, z * 0.33 + i * 29 + 5) * 0.7 + grain - 0.3) * 3.8));
            if (v < la) {
              ajout(HERBE[nom] + (HERBE[nom] < 8 ? 8 : -8), x, z, s, a, teindre(tons, alea(c, r, g0 + 250 + k), 0.85 + (v / la) * 0.25));
              break;
            }
            v -= la;
          }
        }
      }
    if (!l.length) return null;
    const m = new THREE.InstancedMesh(enNappes ? this.bouquet : this.brin, this.mHerbe, l.length);
    l.forEach((a, k) => {
      m.setMatrixAt(k, a.m);
      m.setColorAt(k, a.c);
    });
    m.receiveShadow = true;
    m.computeBoundingSphere();
    this.groupe.add(m);
    return m;
  }

  /**
   * `ouvertes` : les seules tuiles qui puissent se voir ; `loisir` : les millisecondes qu'on peut donner à
   * planter celles qui manquent, les plus proches d'abord.
   */
  ajuster(cible: THREE.Vector3, recul: number, ouvertes?: Uint8Array, loisir = Infinity): void {
    const eloignement = (t: Tuile): number => Math.max(0, Math.hypot(t.x - cible.x, t.z - cible.z) - TUILE * 0.7);
    const friches = this.tuiles.filter((t, i) => !t.rangs && (!ouvertes || ouvertes[i] === 1) && eloignement(t) <= 70 + recul).sort((a, b) => eloignement(a) - eloignement(b));
    const debut = performance.now();
    for (const t of friches) {
      if (performance.now() - debut >= loisir) break;
      t.rangs = this.planter(t);
    }
    const [pres, mi] = this.q.nom === 'ultra' ? [22, 38] : this.q.nom === 'haut' ? [12, 25] : [0, this.q.nom === 'moyen' ? 16 : 13];
    for (const [i, t] of this.tuiles.entries()) {
      if (!t.rangs) continue;
      const d = eloignement(t);
      const k = d + recul * 0.6;
      const rang = d > 70 + recul || ouvertes?.[i] === 0 ? -1 : k < pres ? 0 : k < mi ? 1 : 2;
      t.rangs.forEach((l, i) => {
        if (i !== rang) for (const m of l) m.visible = false;
      });
      if (rang >= 0) for (const m of t.rangs[rang as Detail]) m.visible = true;
      const loin = rang < 0 ? Infinity : d + recul * 0.55;
      t.herbes = this.entretenir(t, t.herbes, false, loin < 20, d > 48);
      t.nappes = this.entretenir(t, t.nappes, true, loin < (this.fin ? 30 : 22), d > 48);
    }
  }

  private entretenir(t: Tuile, m: THREE.InstancedMesh | null, enNappes: boolean, vu: boolean, oublier: boolean): THREE.InstancedMesh | null {
    if (!m) return vu && this.q.herbe > 0 ? this.semer(t, enNappes) : null;
    if (oublier) {
      this.groupe.remove(m);
      m.dispose();
      return null;
    }
    m.visible = vu;
    return m;
  }

  liberer(): void {
    for (const t of this.tuiles) for (const m of [...(t.rangs?.flat() ?? []), t.herbes, t.nappes]) m?.dispose();
    for (const g of [...this.geo.values(), this.brin, this.bouquet]) g.dispose();
    this.mArbre.dispose();
    this.mHerbe.dispose();
  }
}
