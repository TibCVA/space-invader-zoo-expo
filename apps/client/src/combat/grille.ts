/** La trame d'hexagones, posée au sol : un seul dessin instancié, teintes animées. */
import * as THREE from 'three';
import { HEX_COLS, HEX_ROWS, type HexCoord } from '@auvergne/engine';
import { communs } from '../rendu/communs.js';
import { CX, CZ, PAS } from './lieu.js';

const N = HEX_COLS * HEX_ROWS;
export const RANG = (PAS * Math.sqrt(3)) / 2;

export function centreHex(h: HexCoord, y = 0): THREE.Vector3 {
  return new THREE.Vector3(CX + (h.col - (HEX_COLS - 1) / 2 + (h.row & 1 ? 0.5 : 0) - 0.25) * PAS, y, CZ + (h.row - (HEX_ROWS - 1) / 2) * RANG);
}

export function hexDe(x: number, z: number): HexCoord | null {
  let mieux: HexCoord | null = null;
  let d = (PAS * 0.62) ** 2;
  const r0 = Math.round((z - CZ) / RANG + (HEX_ROWS - 1) / 2);
  for (let row = r0 - 1; row <= r0 + 1; row++) {
    if (row < 0 || row >= HEX_ROWS) continue;
    const col = Math.round((x - CX) / PAS + (HEX_COLS - 1) / 2 - (row & 1 ? 0.5 : 0) + 0.25);
    if (col < 0 || col >= HEX_COLS) continue;
    const p = centreHex({ col, row });
    const e = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (e < d) {
      d = e;
      mieux = { col, row };
    }
  }
  return mieux;
}

export type Teinte = 'rien' | 'portee' | 'chemin' | 'cible' | 'visee' | 'actif' | 'survol' | 'menace' | 'approche' | 'sort' | 'fosse' | 'allie' | 'rang' | 'barree' | 'risque' | 'gue' | 'occupee';
/* rvb, fond, bord */
const TEINTES: Record<Teinte, [number, number, number, number, number]> = {
  rien: [1, 0.96, 0.82, 0, 0.25],
  portee: [0.55, 0.85, 0.35, 0.22, 0.4],
  chemin: [1, 0.85, 0.4, 0.42, 0.7],
  cible: [1, 0.24, 0.12, 0.26, 0.85],
  visee: [1, 0.3, 0.12, 0.5, 1.3],
  actif: [1, 0.76, 0.28, 0.34, 1.35],
  survol: [1, 0.94, 0.75, 0.24, 0.9],
  menace: [0.95, 0.25, 0.15, 0.13, 0.22],
  approche: [1, 0.72, 0.25, 0.4, 1.1],
  sort: [0.45, 0.7, 1, 0.26, 0.9],
  fosse: [0.12, 0.2, 0.24, 0.75, 0.3],
  allie: [0.4, 0.75, 1, 0.2, 0.75],
  /* où ranger ses troupes : la seule chose à voir, avant la bataille */
  rang: [0.6, 1, 0.38, 0.42, 0.95],
  barree: [0.07, 0.055, 0.045, 0.5, 0.1],
  /* zone de danger allumée : j'y vais, mais on peut m'y atteindre */
  risque: [1, 0.5, 0.12, 0.4, 0.6],
  /* fossé, haie ou braises à portée : on passe, et on s'y blesse */
  gue: [0.14, 0.52, 0.66, 0.5, 0.75],
  /* une troupe s'y tient : rien ne l'assombrit */
  occupee: [1, 0.96, 0.82, 0, 0.16],
};

/** Les cases où la pile en jeu peut se trouver ce tour-ci : elles forment un seul terrain, cerné d'un trait. */
const TERRAIN = new Set<Teinte>(['portee', 'chemin', 'approche', 'actif', 'rang', 'risque', 'gue']);

/** Les six voisines, dans l'ordre des arêtes du dessin : E, SE, SO puis O, NO, NE. */
export function voisines(h: HexCoord): HexCoord[] {
  const d = h.row & 1 ? 1 : 0;
  return [[1, 0], [d, 1], [d - 1, 1], [-1, 0], [d - 1, -1], [d, -1]].map(([c, r]) => ({ col: h.col + c!, row: h.row + r! }));
}

/** Sur un petit écran, une case fait la taille d'un ongle : le terrain s'y peint plus franchement. */
const petitEcran = (): number => (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 600 ? 1 : 0);

export class Grille {
  readonly mesh: THREE.InstancedMesh;
  private readonly but = new Float32Array(N * 4);
  private readonly val: THREE.InstancedBufferAttribute;
  private readonly bordBut = new Float32Array(N);
  private readonly bord: THREE.InstancedBufferAttribute;
  /** les arêtes au bord du terrain de la pile en jeu, trois par attribut */
  private readonly lisiere: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly petit = { value: petitEcran() };
  private anime = 1;

  constructor(y: number) {
    const g = new THREE.PlaneGeometry(PAS * 1.2, PAS * 1.2);
    g.rotateX(-Math.PI / 2);
    this.val = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    this.bord = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    g.setAttribute('teinte', this.val);
    g.setAttribute('bord', this.bord);
    this.lisiere = [new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)];
    g.setAttribute('arA', this.lisiere[0]);
    g.setAttribute('arB', this.lisiere[1]);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { uT: communs.uT, uNuit: communs.uNuit, uGivre: communs.uGivre, uR: { value: PAS / 2 }, uPetit: this.petit },
      vertexShader: 'attribute vec4 teinte; attribute float bord; attribute vec3 arA,arB; varying vec4 vT; varying float vB; varying vec2 vP; varying vec3 vE,vF; void main(){ vT=teinte; vB=bord; vE=arA; vF=arB; vP=position.xz; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `varying vec4 vT; varying float vB; varying vec2 vP; varying vec3 vE,vF; uniform float uT,uR,uNuit,uGivre,uPetit;
        void main(){ vec2 p=abs(vP); float d=max(p.x,p.x*.5+p.y*.8660254); float r=uR*.965; float aa=fwidth(d)*1.2;
          /* le terrain de la pile en jeu : ses arêtes extérieures, en un trait continu d'au moins deux points */
          vec3 n=vec3(vP.x,vP.x*.5+vP.y*.8660254,-vP.x*.5+vP.y*.8660254); float ep=max(.034,aa*1.7);
          vec3 l3=max(vE*smoothstep(uR-ep-aa,uR-ep*.55,n),vF*smoothstep(uR-ep-aa,uR-ep*.55,-n)); float cerne=d>uR?0.:max(l3.x,max(l3.y,l3.z));
          if(d>r&&cerne<=0.) discard;
          float li=d>r?0.:smoothstep(r-.016-aa,r-.004,d); float hal=smoothstep(r*.55,r,d); float puls=.88+.12*sin(uT*3.4);
          float a=d>r?0.:max(vT.a,0.)*(.55+.75*hal*hal+.5*uPetit)*puls+vB*li;
          /* un ourlet sombre sous chaque trait clair : la case se lit sur la paille et la roche pâle comme sur le pré */
          float voile=d>r?0.:max(-vT.a,min(.36,vB*1.3)*smoothstep(r-.05-aa,r-.012,d)*(1.-uGivre)); vec3 c=vT.rgb*(1.+vB*li*.7);
          /* sur la neige, la lumière ne se voit pas : on teinte au lieu d'éclairer ; la nuit, l'eau d'un fossé reste sombre */
          c=mix(c,c*c*vec3(.2,.27,.32),uGivre); a*=1.+uGivre*1.3; c*=mix(1.,mix(.25,.75,smoothstep(.3,.8,max(vT.r,max(vT.g,vT.b)))),uNuit);
          vec3 t=mix(vec3(.86,1.,.5),vec3(.03,.24,.02),uGivre); float q=cerne*(.8+.2*uPetit); a=clamp(max(a,q*.95),0.,1.); float A=a+voile*(1.-a); gl_FragColor=vec4(mix(c,t,q)*a/max(A,.001),A); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, N);
    const mat = new THREE.Matrix4();
    for (let r = 0; r < HEX_ROWS; r++) for (let c = 0; c < HEX_COLS; c++) this.mesh.setMatrixAt(r * HEX_COLS + c, mat.setPosition(centreHex({ col: c, row: r }, y)));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.peindre(() => 'rien');
    this.val.array.set(this.but);
    this.bord.array.set(this.bordBut);
  }

  peindre(f: (clef: number, h: HexCoord) => Teinte): void {
    const t: Teinte[] = [];
    for (let i = 0; i < N; i++) {
      t[i] = f(i, { col: i % HEX_COLS, row: Math.floor(i / HEX_COLS) });
      const [r, g, b, a, e] = TEINTES[t[i]!];
      this.but.set([r, g, b, a], i * 4);
      this.bordBut[i] = e;
    }
    const range = t.includes('rang');
    const ouvert = range || t.includes('portee') || t.includes('risque');
    this.petit.value = petitEcran();
    /* sur un petit écran, ce qui est hors de portée s'assombrit : un fond négatif est un voile */
    if (range || (ouvert && this.petit.value)) for (let i = 0; i < N; i++) if (t[i] === 'rien') this.but[i * 4 + 3] = range ? -0.42 : -0.3;
    const dedans = (h: HexCoord): boolean => h.col >= 0 && h.col < HEX_COLS && h.row >= 0 && h.row < HEX_ROWS && TERRAIN.has(t[h.row * HEX_COLS + h.col]!);
    for (let i = 0; i < N; i++) {
      const h = { col: i % HEX_COLS, row: Math.floor(i / HEX_COLS) };
      const v = ouvert && dedans(h) ? voisines(h).map((x) => (dedans(x) ? 0 : 1)) : [0, 0, 0, 0, 0, 0];
      this.lisiere[0].array.set(v.slice(0, 3), i * 3);
      this.lisiere[1].array.set(v.slice(3), i * 3);
    }
    this.lisiere[0].needsUpdate = this.lisiere[1].needsUpdate = true;
    this.anime = 0.5;
  }

  animer(dt: number): void {
    if (this.anime <= 0) return;
    this.anime -= dt;
    const k = this.anime <= 0 ? 1 : 1 - Math.exp(-dt * 16);
    const v = this.val.array as Float32Array;
    const b = this.bord.array as Float32Array;
    for (let i = 0; i < v.length; i++) v[i]! += (this.but[i]! - v[i]!) * k;
    for (let i = 0; i < N; i++) b[i]! += (this.bordBut[i]! - b[i]!) * k;
    this.val.needsUpdate = this.bord.needsUpdate = true;
  }
}
