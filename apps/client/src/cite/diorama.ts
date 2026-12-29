/**
 * Le décor d'une cité : une grande peinture dépliée en volume par sa carte de
 * profondeur. Tout ce qui y vit — nuages qui passent, brumes entre deux plans,
 * eau qui court, feuillages, fenêtres — est peint par-dessus dans le shader.
 */
import * as THREE from 'three';
import type { FactionId } from '@auvergne/engine';
import { communs, GLSL_BRUIT, lireToile } from '../rendu/communs.js';
import { deplier } from './camera.js';
import { planDe, type Plan } from './plan.js';

/* 1/z = A + B × disparité */
const PRES = 1 / 13;
const LOIN = 1 / 95;

/** L'heure de la cité, partagée par le décor et ses bâtiments. */
export interface Lumiere {
  /** fond de lumière des bâtiments (1 = celle du peintre) */
  uTeinte: THREE.IUniform<THREE.Color>;
  /** d'où vient le jour, dans le plan de la peinture */
  uJour: THREE.IUniform<THREE.Vector3>;
  uAir: THREE.IUniform<THREE.Color>;
  uFeux: THREE.IUniform<number>;
  uNuages: THREE.IUniform<number>;
  uBruit: THREE.IUniform<THREE.Texture>;
  uT: THREE.IUniform<number>;
  uAspect: THREE.IUniform<number>;
}

export const GLSL_CIEL = /* glsl */ `
uniform vec3 uTeinte,uJour,uAir; uniform float uFeux,uNuages,uT,uAspect;
${GLSL_BRUIT}
float ombreNuage(vec2 p){ float n=bruits(vec2(p.x*uAspect,p.y*1.8)*2.1+vec2(uT*.018,uT*.004)); return 1.-uNuages*smoothstep(.46,.72,n); }
`;

type Heure = 'aube' | 'midi' | 'crepuscule';
/** Les deux peintures à mêler pour une heure donnée, et le mélange. */
export function palette(h: number, f?: FactionId): { de: Heure; vers: Heure; k: number } {
  const pas = THREE.MathUtils.smoothstep;
  if (f === 'fades') return { de: 'midi', vers: 'midi', k: 0 }; // sous terre, une seule peinture : la grotte n'a pas d'aube
  if (h < 0.24) return { de: 'aube', vers: 'midi', k: pas(h, 0.06, 0.24) };
  return { de: 'midi', vers: 'crepuscule', k: pas(h, 0.6, 0.8) };
}

/** Le jour tombe de la cascade, à gauche ; les lanternes ne s'éteignent jamais. */
const GROTTE = { teinte: [0.8, 0.82, 0.92] as [number, number, number], jour: [-0.7, 0.5, 0.45] as [number, number, number], air: 0x4a6488, nuages: 0, feux: 0.62 };
const TEINTES: Record<FactionId, Record<Heure, { teinte: [number, number, number]; jour: [number, number, number]; air: number; nuages: number; feux: number }>> = {
  granit: {
    aube: { teinte: [0.8, 0.86, 1.06], jour: [-0.8, 0.35, 0.5], air: 0x9db1cc, nuages: 0.12, feux: 0.25 },
    midi: { teinte: [1, 1, 1], jour: [-0.6, 0.6, 0.55], air: 0xaebfd2, nuages: 0.34, feux: 0 },
    crepuscule: { teinte: [0.5, 0.39, 0.45], jour: [-0.75, 0.25, 0.4], air: 0x8a5a5e, nuages: 0.1, feux: 1 },
  },
  ermitage: {
    aube: { teinte: [0.5, 0.64, 0.92], jour: [-0.8, 0.5, 0.4], air: 0x6f8fc0, nuages: 0.12, feux: 0.35 },
    midi: { teinte: [0.94, 0.98, 0.94], jour: [-0.6, 0.65, 0.5], air: 0x9fb8b4, nuages: 0.3, feux: 0 },
    crepuscule: { teinte: [0.26, 0.32, 0.52], jour: [0.6, 0.7, 0.3], air: 0x2b4470, nuages: 0.08, feux: 1 },
  },
  fades: {
    aube: GROTTE,
    midi: GROTTE,
    crepuscule: GROTTE,
  },
};

export function eclairer(l: Lumiere, f: FactionId, h: number): void {
  const p = palette(h, f);
  const [a, b] = [TEINTES[f][p.de], TEINTES[f][p.vers]];
  const nuit = THREE.MathUtils.smoothstep(h, 0.86, 1);
  const m = (x: number, y: number): number => x + (y - x) * p.k;
  l.uTeinte.value.setRGB(m(a.teinte[0], b.teinte[0]) * (1 - nuit * 0.3), m(a.teinte[1], b.teinte[1]) * (1 - nuit * 0.22), m(a.teinte[2], b.teinte[2]) * (1 - nuit * 0.04));
  l.uJour.value.set(m(a.jour[0], b.jour[0]), m(a.jour[1], b.jour[1]), m(a.jour[2], b.jour[2])).normalize();
  l.uAir.value.set(a.air).lerp(new THREE.Color(b.air), p.k);
  l.uNuages.value = m(a.nuages, b.nuages);
  l.uFeux.value = m(a.feux, b.feux);
}

interface Releve {
  l: number;
  h: number;
  d: Float32Array;
}
async function lireProfondeur(url: string): Promise<Releve> {
  const img = await new THREE.ImageLoader().loadAsync(url);
  const c = document.createElement('canvas');
  const l = (c.width = Math.round(img.width / 2));
  const h = (c.height = Math.round(img.height / 2));
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, l, h);
  const px = x.getImageData(0, 0, l, h).data;
  const brut = new Float32Array(l * h);
  for (let i = 0; i < l * h; i++) brut[i] = px[i * 4]! / 255;
  /* un voile d'adoucissement : huit bits font des marches dans les lointains */
  const d = new Float32Array(l * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < l; i++) {
      let s = 0;
      let n = 0;
      for (let b = Math.max(0, j - 1); b <= Math.min(h - 1, j + 1); b++)
        for (let a = Math.max(0, i - 1); a <= Math.min(l - 1, i + 1); a++) {
          s += brut[b * l + a]!;
          n++;
        }
      d[j * l + i] = s / n;
    }
  return { l, h, d };
}

/** Les toiles d'une cité à cette heure : un ciel, ou deux que l'on fond, puis ce qui leur donne du relief. */
export function toilesDe(f: FactionId, portrait: boolean, heure: number): { ciels: string[]; masque: string; profondeur: string } {
  const s = portrait ? '-portrait' : '';
  const p = palette(heure, f);
  const ciel = (h: Heure): string => `/img/cites/${f}-${h}${s}.webp`;
  return { ciels: p.k >= 1 ? [ciel(p.vers)] : p.k > 0 ? [ciel(p.de), ciel(p.vers)] : [ciel(p.de)], masque: `/img/cites/profondeur/${f}${s}-masque.webp`, profondeur: `/img/cites/profondeur/${f}${s}.webp` };
}

interface Lot {
  readonly clef: string;
  readonly toiles: Promise<{ a: THREE.Texture; b: THREE.Texture | null; masque: THREE.Texture; relief: Releve }>;
  usages: number;
}
/** Les toiles de la dernière cité vue restent montées : on y revient souvent, et aussitôt. */
let dernier: Lot | null = null;
function emprunter(f: FactionId, portrait: boolean, heure: number, anisotropie: number): Lot {
  const { ciels, masque, profondeur } = toilesDe(f, portrait, heure);
  const clef = [...ciels, masque].join();
  if (dernier?.clef !== clef) {
    const lire = async (): Lot['toiles'] => {
      const [a, b, m, relief] = await Promise.all([lireToile(ciels[0]!), ciels[1] ? lireToile(ciels[1]) : null, lireToile(masque), lireProfondeur(profondeur)]);
      for (const t of [a, b, m]) if (t) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      for (const t of [a, b])
        if (t) {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = anisotropie;
        }
      return { a, b, masque: m, relief };
    };
    const lot: Lot = { clef, toiles: lire(), usages: 0 };
    lot.toiles.catch(() => dernier === lot && (dernier = null));
    const avant = dernier;
    dernier = lot;
    if (avant && !avant.usages) jeter(avant);
  }
  dernier!.usages++;
  return dernier!;
}
function rendre(l: Lot): void {
  if (!--l.usages && l !== dernier) jeter(l);
}
function jeter(l: Lot): void {
  void l.toiles.then((t) => [t.a, t.b, t.masque].forEach((x) => x?.dispose()), () => undefined);
}

export class Diorama {
  readonly groupe = new THREE.Group();
  readonly plan: Plan;
  readonly aspect: number;
  private readonly matiere: THREE.ShaderMaterial;
  private readonly rayons: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lot: Lot | null = null;

  private constructor(
    readonly faction: FactionId,
    readonly portrait: boolean,
    private readonly prof: Releve,
    readonly lumiere: Lumiere,
    a: THREE.Texture,
    b: THREE.Texture,
    masque: THREE.Texture,
    k: number,
    fin: boolean,
  ) {
    this.plan = planDe(faction, portrait);
    this.aspect = this.plan.l / this.plan.h;
    this.matiere = new THREE.ShaderMaterial({
      uniforms: { ...lumiere, uA: { value: a }, uB: { value: b }, uK: { value: k }, uMasque: { value: masque }, uNuit: communs.uNuit } as unknown as Record<string, THREE.IUniform>,
      /* les fonds reculent un peu dans la profondeur : rien de peint ne mord sur un bâtiment */
      vertexShader: /* glsl */ `attribute float aZ; varying vec2 vUv; varying float vZ;
        void main(){ vUv=uv; vZ=aZ; vec4 v=viewMatrix*vec4(position,1.); vec4 c=projectionMatrix*v; float z=v.z*1.2-.6; c.z=(projectionMatrix[2][2]*z+projectionMatrix[3][2])/(-z)*c.w; gl_Position=c; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vZ; uniform sampler2D uA,uB,uMasque; uniform float uK,uNuit; ${GLSL_CIEL}
        vec3 peinture(vec2 p){ return mix(texture2D(uA,p).rgb,texture2D(uB,p).rgb,uK); }
        void main(){ vec2 p=vUv; vec4 q=texture2D(uMasque,p); float eau=smoothstep(.15,.6,q.r), feu=q.g;
          vec2 onde=vec2(bruit(p*vec2(70.,46.)+vec2(uT*.35,uT*1.5))-.5,bruit(p*vec2(64.,52.)+vec2(-uT*.28,uT*1.8)+9.)-.5);
          p+=onde*eau*vec2(.0042,.0052);
          float raf=.35+bruit(p*5.+vec2(uT*.22,0.)); p+=vec2(sin(uT*1.5+p.y*90.+p.x*40.),cos(uT*1.2+p.x*80.)*.5)*feu*raf*.0007;
          vec3 c=peinture(p); float l=dot(c,vec3(.3,.59,.11));
          float n=bruit(p*vec2(230.*uAspect,150.)+vec2(uT*.6,uT*3.2)); c+=eau*uTeinte*(smoothstep(.82,.97,n)*.5*smoothstep(.02,.2,l)*smoothstep(48.,30.,vZ)+(bruit(p*vec2(40.,26.)+vec2(0.,uT*1.1))-.5)*l*.35);
          c*=1.+(bruit(p*vec2(1500.*uAspect,1500.))-.5)*.09;
          float pres=smoothstep(75.,45.,vZ);
          c*=mix(1.,ombreNuage(p),pres);
          float chaud=smoothstep(.2,.55,c.r)*smoothstep(.12,.36,c.r-c.b)*pres*uFeux; float vac=.8+.35*bruit(vec2(uT*5.,floor(p.x*60.)+floor(p.y*40.)*7.));
          c+=c*chaud*vac*1.5;
          /* brumes : trois nappes, chacune derrière ce qui est plus près qu'elle */
          for(int i=0;i<3;i++){ float f=float(i); float d=30.+f*17.; float m=bruits(vec2(vUv.x*uAspect*(2.2-f*.3),vUv.y*(5.-f*.6))+vec2(uT*(.02+.008*f),f*7.3)); c=mix(c,uAir*(1.-uNuit*.5),smoothstep(.44,.8,m)*smoothstep(d,d*1.35,vZ)*${portrait ? '.2' : '.24'}); }
          c*=mix(vec3(1.),vec3(.5,.6,.86),uNuit*.7);
          gl_FragColor=vec4(c,1.); }`,
    });
    const nx = portrait ? (fin ? 150 : 96) : fin ? 264 : 170;
    const ny = portrait ? (fin ? 264 : 170) : fin ? 150 : 96;
    const bord = 0.07;
    const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
    const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
    const az = new Float32Array((nx + 1) * (ny + 1));
    const v = new THREE.Vector3();
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const n = j * (nx + 1) + i;
        const u = -bord + (i / nx) * (1 + 2 * bord);
        const w = -bord + (j / ny) * (1 + 2 * bord);
        const z = this.profondeur(u, w);
        deplier(u, w, z, this.aspect, v);
        pos.set([v.x, v.y, v.z], n * 3);
        uv.set([u, w], n * 2);
        az[n] = z;
      }
    const idx: number[] = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const n = j * (nx + 1) + i;
        idx.push(n, n + 1, n + nx + 1, n + 1, n + nx + 2, n + nx + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aZ', new THREE.BufferAttribute(az, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.matiere);
    m.frustumCulled = false;
    m.renderOrder = -50;
    this.rayons = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...lumiere, uForce: { value: 0 }, uCoul: { value: new THREE.Color(0xffe2a8) } } as unknown as Record<string, THREE.IUniform>,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uForce; uniform vec3 uCoul; ${GLSL_CIEL}
          void main(){ vec2 s=vec2(-.12,1.22); vec2 d=vUv-s; d.x*=1.5; float a=atan(d.y,d.x); float r=length(d); float f=bruit(vec2(a*17.,uT*.05))*.6+bruit(vec2(a*41.+3.,uT*.08))*.4; f=smoothstep(.42,.85,f)*smoothstep(1.55,.25,r)*(.7+.3*bruit(vUv*4.+uT*.04)); gl_FragColor=vec4(uCoul*f*uForce,1.); }`,
      }),
    );
    this.rayons.frustumCulled = false;
    this.rayons.renderOrder = 60;
    this.groupe.add(m, this.rayons, this.oiseaux());
  }

  static async creer(f: FactionId, portrait: boolean, heure: number, lumiere: Lumiere, o: { anisotropie: number; fin: boolean }): Promise<Diorama> {
    const p = palette(heure, f);
    const lot = emprunter(f, portrait, heure, o.anisotropie);
    const { a, b, masque, relief } = await lot.toiles;
    const r = new Diorama(f, portrait, relief, lumiere, a, b ?? a, masque, b ? p.k : 0, o.fin);
    r.lot = lot;
    const u = r.rayons.material.uniforms;
    const matin = 1 - THREE.MathUtils.smoothstep(heure, 0.1, 0.45);
    u['uForce']!.value = f === 'fades' ? 0.045 : f === 'ermitage' ? 0.05 + matin * 0.12 - THREE.MathUtils.smoothstep(heure, 0.6, 0.75) * 0.05 : matin * 0.12;
    r.rayons.visible = u['uForce']!.value > 0.01;
    return r;
  }

  /** Profondeur sous le pinceau ; `u, v` de 0 à 1, v vers le haut. */
  profondeur(u: number, v: number): number {
    const { l, h, d } = this.prof;
    const miroir = (k: number): number => (k < 0 ? -k : k > 1 ? 2 - k : k);
    const x = miroir(u) * (l - 1);
    const y = (1 - miroir(v)) * (h - 1);
    const [i, j] = [Math.min(l - 2, Math.floor(x)), Math.min(h - 2, Math.floor(y))];
    const [a, b] = [x - i, y - j];
    const q = (p: number, r: number): number => d[r * l + p]!;
    const s = (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    return 1 / (LOIN + (PRES - LOIN) * s);
  }

  /** Point du monde sous le pixel `x, y` de la peinture. */
  point(x: number, y: number, z?: number): { p: THREE.Vector3; z: number } {
    const [u, v] = [x / this.plan.l, 1 - y / this.plan.h];
    const q = z ?? this.profondeur(u, v);
    return { p: deplier(u, v, q, this.aspect), z: q };
  }

  /** Quelques corneilles sur la vallée : deux triangles et un battement d'ailes. */
  private oiseaux(): THREE.Mesh {
    const pos: number[] = [];
    const cen: number[] = [];
    const par: number[] = [];
    for (const o of this.plan.vols) {
      const c = this.point(o.x, o.y, o.z).p;
      for (let i = 0; i < 6; i++) {
        const ph = i * 0.33 + (i % 2) * 0.16;
        const e = 0.3 + (i % 3) * 0.06;
        for (const s of [-1, 1])
          for (const [x, z] of [[0, -0.22], [0, 0.2], [s, 0.06]] as const) {
            pos.push(x * e, 0, z * e);
            cen.push(c.x, c.y + (i % 3) * 0.5, c.z);
            par.push(ph, o.r + (i % 4) * 0.5, i);
          }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('centre', new THREE.Float32BufferAttribute(cen, 3));
    g.setAttribute('par', new THREE.Float32BufferAttribute(par, 3));
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...this.lumiere } as unknown as Record<string, THREE.IUniform>,
      vertexShader: /* glsl */ `attribute vec3 centre,par; uniform float uT; void main(){ float t=uT*.16+par.x; vec2 c=vec2(cos(t),sin(t*.93)); vec2 v=normalize(vec2(-sin(t),cos(t*.93))); float plane=step(.55,fract(uT*.07+par.z*.37)); vec3 p=position; p.y=abs(p.x)*(sin(uT*9.+par.z*2.)*.75*(1.-plane)+.22);
        vec3 w=centre+vec3(c.x*par.y*1.6,sin(t*2.+par.z)*.4,c.y*par.y*.7)+vec3(v.y*p.x+v.x*p.z,p.y,-v.x*p.x+v.y*p.z); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: 'uniform vec3 uAir; void main(){ gl_FragColor=vec4(uAir*.12+.01,1.); }',
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    return o;
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.groupe.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    if (this.lot) rendre(this.lot);
    this.lot = null;
  }
}
