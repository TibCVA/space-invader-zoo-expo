/** Forêts, prairies et landes : tout ce qui pousse, par tuiles instanciées et sous le vent. */
import * as THREE from 'three';
import { TERRAINS, type Terrain as Nature, type WorldMap } from '@auvergne/engine';
import * as essences from './arbres.js';
import type { Detail } from './arbres.js';
import { alea, bruit2, TUILE, type Relief } from './relief.js';
import { habiller, retenir } from '../rendu/communs.js';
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
export const uPercee = { value: new THREE.Vector4(-99, -99, 0, 0) };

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
    fragEmission: /* glsl */ `{ vec3 v=normalize(vMonde-cameraPosition); float tr=pow(max(dot(v,uSoleilDir),0.),3.)*.5+.05; totalEmissiveRadiance+=diffuseColor.rgb*uSoleilCol*tr*.16; }`,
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
  mort: { faire: essences.boisMort, graines: [0, 1, 2], taille: 0.75 },
} as const;
type Espece = keyof typeof ESSENCES;
/** Au loin, trois silhouettes suffisent ; la teinte fait le reste. */
const DE_LOIN: Partial<Record<Espece, readonly [Espece, number, number, number]>> = { sapin: ['sapin', 1, 1, 1], hetre: ['hetre', 1, 1, 1], bouleau: ['hetre', 1.35, 1.2, 1.4], buisson: ['hetre', 0.85, 0.85, 0.95], chene: ['chene', 1, 1, 1], pin: ['chene', 0.78, 0.96, 1.35] };

/** Les plantes basses : case de l'atlas, largeur, hauteur. */
const PLANTES: readonly (readonly [number, number, number])[] = [
  /* gazon : herbe, jaunes, blanches, joncs */
  [8, 0.26, 0.13], [9, 0.24, 0.16], [10, 0.24, 0.16], [11, 0.34, 0.36],
  /* sous-bois et landes : fougère, callune, myrtille, genêt */
  [12, 0.44, 0.22], [13, 0.28, 0.18], [14, 0.3, 0.2], [15, 0.32, 0.32],
  /* nappes : graminées, coquelicots, bleuets, digitales, marguerites, herbe drue, gentianes, arnicas */
  [0, 0.42, 0.34], [1, 0.36, 0.26], [2, 0.36, 0.26], [3, 0.36, 0.42], [4, 0.36, 0.26], [5, 0.44, 0.27], [6, 0.38, 0.27], [7, 0.36, 0.26],
];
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
  private readonly fin: boolean;

  constructor(
    private readonly monde: WorldMap,
    private readonly relief: Relief,
    private readonly q: Qualite,
    tex: THREE.Texture,
    /** cases à laisser dégagées (lieux, entrées) */
    private readonly libres: Set<number>,
    /** terrain qui doit rester lisible : ni buisson, ni genêt, ni callune */
    private readonly rase: (x: number, z: number) => boolean = () => false,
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

  /** Quelle essence pousse là : le chêne dans les prés, le hêtre et le sapin au bois, pins et bouleaux sur les hauteurs. */
  private essence(n: Nature, c: number, r: number, k: number, alt: number, oree: boolean): Espece {
    const h = alea(c, r, 50 + k);
    const h2 = alea(c, r, 55 + k);
    const nappe = (bruit2(c * 0.12 + 90, r * 0.12) - 0.5) * 0.9;
    if (n === 'foret') {
      if (h < 0.34 - alt * this.relief.echelle * 0.018 + nappe + (oree ? 0.22 : 0)) return h2 < (oree ? 0.5 : 0.7) ? 'hetre' : h2 < 0.8 ? 'chene' : 'bouleau';
      return bruit2(c * 0.17 + 33, r * 0.17 + 71) > 0.72 && h2 < 0.38 ? 'pin' : 'sapin';
    }
    if (n === 'prairie') return h < 0.42 ? 'chene' : h < 0.7 ? 'hetre' : h < 0.88 ? 'bouleau' : 'sapin';
    if (n === 'rocher') return h < 0.55 ? 'pin' : h < 0.88 ? 'sapin' : 'bouleau';
    return h < 0.3 ? 'pin' : h < 0.62 ? 'bouleau' : h < 0.8 ? 'hetre' : 'sapin';
  }

  private planter(tuile: Tuile): NonNullable<Tuile['rangs']> {
    const [tx, tz] = [Math.floor(tuile.x / TUILE), Math.floor(tuile.z / TUILE)];
    const rangs: NonNullable<Tuile['rangs']> = [[], [], []];
    const listes = new Map<string, Semis[]>();
    const semer = (e: Espece, v: number, s: Semis): void => {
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
        const dense = bruit2(c * 0.21 + 3, r * 0.21 + 8);
        const voisins = this.bois(c, r);
        const oree = n === 'foret' ? voisins < 4 : voisins > 0;
        let nb = 0;
        if (n === 'foret') nb = this.q.arbres * (oree ? 0.85 : 0.72) * (0.7 + dense * 0.6);
        else if (n === 'prairie') nb = (dense > 0.68 ? 0.5 : 0.07) + (oree ? 0.25 : 0);
        else if (n === 'pente' || n === 'lande') nb = (dense > 0.6 ? 0.45 : 0.12) + (oree ? 0.2 : 0);
        else if (n === 'rocher') nb = 0.3;
        nb = Math.floor(nb + alea(c, r, 20));
        /* devant un lieu ou un objet, les arbres restent bas ; un rang plus loin et sur les côtés, ils grandissent doucement */
        const libre = (dc: number, dr: number): boolean => this.libres.has(i + dr * this.monde.cols + dc);
        const devant = libre(0, -1) || libre(-1, -1) || libre(1, -1) ? 0.42 : libre(0, -2) || libre(-1, -2) || libre(1, -2) ? 0.62 : libre(0, -3) || libre(-1, 0) || libre(1, 0) ? 0.8 : 1;
        for (let k = 0; k < nb; k++) {
          const x = c + 0.08 + alea(c, r, 30 + k) * 0.84;
          const z = r + 0.08 + alea(c, r, 40 + k) * 0.84;
          if (this.occupe(x, z)) continue;
          const alt = this.relief.hauteur(x, z);
          const esp = this.essence(n, c, r, k, alt, oree);
          const s = i * 9 + k;
          /* les vieux dominent, les jeunes comblent ; l'orée descend vers le pré */
          const age = alea(c, r, 60 + k);
          const taille = ESSENCES[esp].taille * (0.58 + age * 0.62) * devant * (n === 'rocher' ? 0.6 : 1) * (oree && n === 'foret' ? 0.88 : 1);
          const larg = taille * (0.92 + alea(c, r, 95 + k) * 0.24);
          const t = alea(c, r, 100 + k);
          const v = 0.86 + alea(c, r, 110 + k) * 0.3;
          const automne = (esp === 'hetre' || esp === 'bouleau') && bruit2(c * 0.3 + 40, r * 0.3) + t * 0.35 > 0.92;
          const col = automne ? new THREE.Color(2.1 * v, (0.92 + t * 0.5) * v, 0.42 * v) : esp === 'sapin' ? new THREE.Color((0.86 + t * 0.4) * v, v * 1.02, (0.86 + t * 0.2) * v) : esp === 'pin' ? new THREE.Color(1.1 * v, 1.05 * v, 0.95 * v) : new THREE.Color((0.98 + t * 0.34) * v, v * 1.08, 0.88 * v);
          semer(esp, silhouette(esp, alea(s, 12)), { m: poser(x, z, alt - 0.02, larg, taille, s, 0.1), c: col });
        }
        /* l'ourlet : buissons des deux côtés de l'orée, et le bois tombé qu'on ne ramasse pas */
        const nBuissons = n === 'chemin' || n === 'route' || n === 'falaise' ? 0 : Math.floor((oree ? (n === 'foret' ? 1.3 : 1.1) : n === 'foret' ? 0.35 : n === 'prairie' && dense > 0.62 ? 0.3 : 0.07) * (this.fin ? 1 : 0.6) + alea(c, r, 21));
        for (let k = 0; k < nBuissons; k++) {
          const x = c + alea(c, r, 130 + k);
          const z = r + alea(c, r, 140 + k);
          if (this.occupe(x, z) || this.rase(x, z)) continue;
          const s = i * 9 + k + 5;
          const taille = ESSENCES.buisson.taille * (0.55 + alea(s, 13) * 0.75) * Math.max(0.7, devant);
          const v = 0.8 + alea(s, 14) * 0.45;
          semer('buisson', silhouette('buisson', alea(s, 15)), { m: poser(x, z, this.relief.hauteur(x, z) - 0.03, taille * 1.15, taille, s, 0.2), c: new THREE.Color((0.95 + alea(s, 16) * 0.35) * v, v, 0.82 * v) });
        }
        if (alea(c, r, 22) < (n === 'foret' ? (oree ? 0.22 : 0.1) : oree ? 0.08 : n === 'pente' || n === 'rocher' ? 0.05 : 0.012)) {
          const x = c + 0.2 + alea(c, r, 150) * 0.6;
          const z = r + 0.2 + alea(c, r, 160) * 0.6;
          if (!this.occupe(x, z) && !this.rase(x, z)) {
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
    for (const esp of ['sapin', 'hetre', 'chene'] as const) {
      const siens = [...listes].flatMap(([clef, l]) => {
        const [vers, vr, vg, vb] = DE_LOIN[clef.split(' ')[0] as Espece] ?? [];
        return vers === esp ? l.map((a) => ({ m: a.m, c: a.c.clone().setRGB(a.c.r * vr!, a.c.g * vg!, a.c.b * vb!, THREE.LinearSRGBColorSpace) })) : [];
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
        const nb = Math.round(enNappes ? Math.min(16, 5 + this.q.herbe * 0.36) * (lieu ? 0.35 : 1) : this.q.herbe * f * 0.8);
        for (let k = 0; k < nb; k++) {
          const g0 = enNappes ? 700 : 200;
          const x = c + alea(c, r, g0 + k);
          const z = r + alea(c, r, g0 + 50 + k);
          if (this.relief.peint(x, z, 1) > 0.12 || this.relief.peint(x, z, 0) > 0.02 || this.relief.peint(x, z, 2) < 0.56) continue;
          if (this.relief.normale(x, z)[1] < 0.8) continue;
          const h = alea(c, r, g0 + 100 + k);
          const s = 0.75 + alea(c, r, g0 + 150 + k) * 0.6;
          const a = alea(c, r, g0 + 200 + k);
          const sec = bruit2(x * 0.11, z * 0.11);
          const vert = new THREE.Color(0.8 + sec * 0.65, 0.98, 0.7);
          /* les nappes se lisent d'en haut : leurs verts s'accordent au pré, au soleil */
          const pre = new THREE.Color(1.75 + sec * 0.9, 1.85, 1.15);
          const paille = new THREE.Color(1.75 + sec * 0.4, 1.7, 1.25);
          if (!enNappes) {
            const fleuri = bruit2(c * 0.35 + 11, r * 0.35 + 5);
            const g = n === 'humide' ? (h < 0.5 ? 3 : 0) : fleuri > 0.62 && h < 0.4 ? 1 : fleuri < 0.34 && h < 0.35 ? 2 : 0;
            ajout(g, x, z, s, a, g === 3 ? new THREE.Color(0.95, 0.95, 0.95) : vert);
            continue;
          }
          if (this.rase(x, z)) continue;
          /* les nappes : un bruit dit où, un autre dit quoi ; elles s'éclaircissent sur leurs bords */
          const nappe = bruit2(x * 0.42 + 11, z * 0.42 + 5) * 0.65 + bruit2(x * 1.1 + 3, z * 1.1) * 0.35;
          const haute = bruit2(x * 0.3 + 60, z * 0.3 + 27) * 0.7 + bruit2(x * 0.9, z * 0.9 + 14) * 0.3;
          const quoi = Math.floor(bruit2(x * 0.13 + 7, z * 0.13 + 31) * 1.6 * 4 + 3) % 4;
          const clair = new THREE.Color(1, 1, 1).multiplyScalar(0.85 + h * 0.25);
          if (n === 'foret' || oree) {
            if (h < (n === 'foret' ? 0.5 : 0.32)) ajout(4, x, z, s, a, new THREE.Color(1.1 + sec * 0.5, 1.2, 0.85));
            else if (h < 0.62) ajout(13, x, z, s, a, new THREE.Color(1.25 + sec * 0.4, 1.35, 0.95));
            else if (h > 0.95) ajout(11, x, z, s, a, clair);
            else if (h > 0.88) ajout(14, x, z, s, a, clair);
            else if (h > 0.8) ajout(6, x, z, s, a, clair);
          } else if (n === 'lande' || n === 'pente' || n === 'rocher') {
            if (nappe > 0.56 - (n === 'lande' ? 0.16 : 0) && h < 0.7) ajout(5, x, z, s * 1.05, a, new THREE.Color(0.8 + sec * 0.3, 0.8 + sec * 0.2, 0.82));
            else if (haute > 0.52 && h < 0.8) ajout(8, x, z, s * 0.85, a, paille);
            else if (h > 0.975) ajout(7, x, z, s, a, new THREE.Color(0.82, 0.8, 0.7));
            else if (h > 0.93) ajout(14, x, z, s * 0.8, a, clair);
          } else if (n === 'humide') {
            if (h < 0.55) ajout(3, x, z, s * 1.2, a, clair);
            else if (h < 0.75) ajout(13, x, z, s, a, pre);
          } else if (n === 'prairie') {
            if (nappe > 0.57 && h < 0.35 + (nappe - 0.57) * 5) ajout([12, 9, 10, 15][quoi]!, x, z, s * 0.9, a, clair);
            else if (haute > 0.55 && h < 0.3 + (haute - 0.55) * 5) ajout(k % 3 ? 8 : 13, x, z, s * 0.95, a, k % 3 ? paille : pre);
            else if (haute < 0.42 && h > 0.55) ajout(13, x, z, s * 0.85, a, pre);
            else if (h > 0.985) ajout(14, x, z, s * 0.8, a, clair);
            else if (h > 0.98 && !lieu) ajout(7, x, z, s, a, new THREE.Color(0.82, 0.8, 0.7));
          } else if (h > 0.8) ajout(13, x, z, s * 0.8, a, pre);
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
