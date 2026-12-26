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

export type Teinte = 'rien' | 'portee' | 'chemin' | 'cible' | 'visee' | 'actif' | 'survol' | 'menace' | 'approche' | 'sort' | 'fosse' | 'allie';
/* rvb, fond, bord */
const TEINTES: Record<Teinte, [number, number, number, number, number]> = {
  rien: [0.95, 0.9, 0.75, 0, 0.085],
  portee: [0.55, 0.85, 0.35, 0.16, 0.34],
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
};

export class Grille {
  readonly mesh: THREE.InstancedMesh;
  private readonly but = new Float32Array(N * 4);
  private readonly val: THREE.InstancedBufferAttribute;
  private readonly bordBut = new Float32Array(N);
  private readonly bord: THREE.InstancedBufferAttribute;
  private anime = 1;

  constructor(y: number) {
    const g = new THREE.PlaneGeometry(PAS * 1.2, PAS * 1.2);
    g.rotateX(-Math.PI / 2);
    this.val = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    this.bord = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    g.setAttribute('teinte', this.val);
    g.setAttribute('bord', this.bord);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { uT: communs.uT, uNuit: communs.uNuit, uGivre: communs.uGivre, uR: { value: PAS / 2 } },
      vertexShader: 'attribute vec4 teinte; attribute float bord; varying vec4 vT; varying float vB; varying vec2 vP; void main(){ vT=teinte; vB=bord; vP=position.xz; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `varying vec4 vT; varying float vB; varying vec2 vP; uniform float uT,uR,uNuit,uGivre;
        void main(){ vec2 p=abs(vP); float d=max(p.x,p.x*.5+p.y*.8660254); float r=uR*.965; if(d>r) discard; float aa=fwidth(d)*1.2;
          float li=smoothstep(r-.016-aa,r-.004,d); float hal=smoothstep(r*.55,r,d); float puls=.88+.12*sin(uT*3.4);
          float a=vT.a*(.55+.75*hal*hal)*puls+vB*li; vec3 c=vT.rgb*(1.+vB*li*.7);
          /* sur la neige, la lumière ne se voit pas : on teinte au lieu d'éclairer */
          c=mix(c,c*c*vec3(.42,.5,.42),uGivre); a*=1.+uGivre*.9; gl_FragColor=vec4(c*mix(1.,.75,uNuit),clamp(a,0.,1.)); }`,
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
    for (let i = 0; i < N; i++) {
      const [r, g, b, a, e] = TEINTES[f(i, { col: i % HEX_COLS, row: Math.floor(i / HEX_COLS) })];
      this.but.set([r, g, b, a], i * 4);
      this.bordBut[i] = e;
    }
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
