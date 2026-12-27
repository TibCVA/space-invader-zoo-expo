/**
 * Ce qui est bâti ou semé en pierre sur le sol : les ponts en dos d'âne là où
 * une route passe l'eau, les pierres de gué ailleurs, les galets des rives et
 * les éboulis au pied des rochers. Tout est instancié.
 */
import * as THREE from 'three';
import { habiller } from '../rendu/communs.js';
import { alea, type Pont, type Relief } from './relief.js';
import { GLSL_SOLS, type Sols } from './terrain.js';

/** demi-longueur du modèle, demi-largeur hors tout, demi-largeur roulante */
const DEMI = 1;
const LARGE = 0.4;
const VOIE = 0.31;
const ARCHE = { a: 0.47, bas: -0.14, haut: 0.27 };
const MUR = 0.13;

/** Dos d'âne : hauteur du tablier au-dessus de l'eau, `x` de -1 à 1 d'une culée à l'autre. */
const tablier = (x: number): number => 0.17 + 0.23 * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(x))));
const etire = (p: Pont): number => THREE.MathUtils.clamp((p.long + 0.62) / 2, 0.82, 1.35);

export function niveauEau(r: Relief, x: number, z: number): number {
  return r.eauNiveau[Math.min(r.hr - 1, Math.round(z * 4)) * r.hc + Math.min(r.hc - 1, Math.round(x * 4))]! + 0.03;
}

/** Où se posent les sabots : le sol, le dos du pont ou les pierres du gué. */
export function hauteurPassage(r: Relief, x: number, z: number): number {
  const sol = r.hauteur(x, z);
  let h = sol;
  for (const p of r.ponts) {
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz > 2.2) continue;
    const u = dx * Math.cos(p.angle) - dz * Math.sin(p.angle);
    const v = dx * Math.sin(p.angle) + dz * Math.cos(p.angle);
    const l = p.pierre ? etire(p) : p.long / 2;
    const dedans = (1 - THREE.MathUtils.smoothstep(Math.abs(u), l * 0.86, l * 1.05)) * (1 - THREE.MathUtils.smoothstep(Math.abs(v), 0.36, 0.62));
    if (dedans <= 0) continue;
    const y = niveauEau(r, p.x, p.z) + (p.pierre ? tablier(u / l) : 0.05);
    h = Math.max(h, sol + (y - sol) * dedans);
  }
  return h;
}

/** Une maçonnerie facette par facette : genre 0 pavage, 1 moellons, 2 pierre de taille. */
class Macon {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly gen: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], genre: number, teinte = 0.5): void {
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const v = [d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0]!, p[1]!, p[2]!);
      this.nor.push(n[0]! / l, n[1]! / l, n[2]! / l);
      this.gen.push(genre, teinte);
    }
  }
  /** pierre taillée : centre, demi-côtés, inclinaison dans le plan du mur */
  pierre(x: number, y: number, z: number, hx: number, hy: number, hz: number, tour: number, teinte: number, pointe = 0): void {
    const c = Math.cos(tour);
    const s = Math.sin(tour);
    const q = (i: number, j: number, k: number): number[] => {
      const r = j > 0 ? 0.965 : 1;
      return [x + i * hx * r * c - j * hy * s, y + i * hx * r * s + j * hy * c, z + k * hz * r];
    };
    this.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), 2, teinte);
    this.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), 2, teinte);
    this.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), 2, teinte);
    this.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), 2, teinte);
    if (!pointe) this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), 2, teinte);
    else {
      const h = [x, y + hy + pointe, z];
      for (const [a, b] of [[q(-1, 1, 1), q(1, 1, 1)], [q(1, 1, 1), q(1, 1, -1)], [q(1, 1, -1), q(-1, 1, -1)], [q(-1, 1, -1), q(-1, 1, 1)]] as const) this.quad(a, b, h, h, 2, teinte);
    }
  }
  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aPierre', new THREE.Float32BufferAttribute(this.gen, 2));
    return g;
  }
}

/** Le pont, d'une rive à l'autre selon X, posé au niveau de l'eau. */
function modelePont(): THREE.BufferGeometry {
  const m = new Macon();
  const { a, bas, haut } = ARCHE;
  const arc = (x: number): number => bas + (haut - bas) * Math.sqrt(Math.max(0, 1 - (x / a) ** 2));
  const demi = [0, 0.16, 0.3, 0.39, 0.445, a, 0.6, 0.74, 0.88, DEMI];
  const xs = [...demi.slice(1).reverse().map((x) => -x), ...demi];
  const pied = -0.85;
  for (let i = 0; i < xs.length - 1; i++) {
    const [x, y] = [xs[i]!, xs[i + 1]!];
    const [tx, ty] = [tablier(x), tablier(y)];
    const sous = Math.max(Math.abs(x), Math.abs(y)) <= a + 1e-6;
    const [bx, by] = sous ? [arc(x), arc(y)] : [pied, pied];
    m.quad([x, tx, VOIE], [y, ty, VOIE], [y, ty, -VOIE], [x, tx, -VOIE], 0);
    m.quad([x, bx, LARGE], [y, by, LARGE], [y, ty + MUR, LARGE], [x, tx + MUR, LARGE], 1);
    m.quad([y, by, -LARGE], [x, bx, -LARGE], [x, tx + MUR, -LARGE], [y, ty + MUR, -LARGE], 1);
    m.quad([y, ty, VOIE], [x, tx, VOIE], [x, tx + MUR, VOIE], [y, ty + MUR, VOIE], 1);
    m.quad([x, tx, -VOIE], [y, ty, -VOIE], [y, ty + MUR, -VOIE], [x, tx + MUR, -VOIE], 1);
    if (sous) m.quad([y, by, LARGE], [x, bx, LARGE], [x, bx, -LARGE], [y, by, -LARGE], 1);
  }
  for (const s of [1, -1]) m.quad([s * a, bas, s * LARGE], [s * a, bas, -s * LARGE], [s * a, pied, -s * LARGE], [s * a, pied, s * LARGE], 1);
  /* claveaux de l'arche, chaperons des garde-corps, bornes aux quatre coins */
  const nc = 9;
  for (const c of [1, -1]) {
    for (let i = 0; i < nc; i++) {
      const t = ((i + 0.5) / nc) * Math.PI;
      const clef = i === (nc - 1) / 2;
      const e = clef ? 0.066 : 0.05;
      m.pierre(Math.cos(t) * (a + e - 0.012), bas + Math.sin(t) * (haut - bas + e - 0.012), c * (LARGE - 0.004), e, 0.083, clef ? 0.026 : 0.018, t, alea(i, c + 2, 1));
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 2 * 0.93 - 0.93;
      const p = (tablier(x + 0.05) - tablier(x - 0.05)) / 0.1;
      m.pierre(x, tablier(x) + MUR + 0.016, (c * (LARGE + VOIE)) / 2, 0.118, 0.022 + alea(i, c, 4) * 0.006, 0.062, Math.atan(p), alea(i, c + 7, 2));
    }
    for (const s of [1, -1]) m.pierre(s * 0.97, 0.12, (c * (LARGE + VOIE)) / 2, 0.068, 0.27, 0.075, 0, alea(s, c, 3), 0.055);
  }
  return m.geometrie();
}

function hachure(g: number): () => number {
  let k = g;
  return () => alea(k++, g, 9);
}

/** Un caillou : une boule taillée de quelques plans francs. */
function modeleRoche(detail: number, plans: number, graine: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes['position'] as THREE.BufferAttribute;
  const de = hachure(graine);
  const coupes = Array.from({ length: plans }, () => ({ n: new THREE.Vector3(de() - 0.5, (de() - 0.35) * 0.9, de() - 0.5).normalize(), c: 0.48 + de() * 0.3 }));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.88 + 0.24 * alea(Math.round(v.x * 40), Math.round(v.z * 40), Math.round(v.y * 40)));
    for (const { n, c } of coupes) {
      const d = v.dot(n);
      if (d > c) v.addScaledVector(n, c - d);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const gen = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) gen[i * 2] = 3;
  g.setAttribute('aPierre', new THREE.BufferAttribute(gen, 2));
  g.deleteAttribute('uv');
  return g;
}

/** Une seule matière de pierre, dans les planches du sol : pavage, moellons, taille, caillou. */
function matierePierre(s: Sols): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.55 }), {
    masquer: true,
    neige: false,
    uniforms: { uSolC: { value: s.couleur }, uSolR: { value: s.relief } },
    sommetDecl: 'attribute vec2 aPierre; varying vec3 vLoc,vNl; varying float vEau; flat out vec2 vPi;',
    sommet: /* glsl */ `vPi=aPierre; vNl=normal; vLoc=position; vEau=position.y;
      #ifdef USE_INSTANCING
        if(aPierre.x>2.5){ vNl=normalize(mat3(instanceMatrix)*normal); vLoc=(instanceMatrix*vec4(position,1.)).xyz; vEau=1.; } else vLoc.x*=length(instanceMatrix[0].xyz);
      #endif`,
    fragDecl: /* glsl */ `${GLSL_SOLS} varying vec3 vLoc,vNl; varying float vEau; flat in vec2 vPi; vec3 pRel; vec2 pUv;`,
    fragCouleur: /* glsl */ `
      vec3 an=abs(vNl); float pk=vPi.x<.5?.95:vPi.x<1.5?.62:vPi.x<2.5?1.1:.8; pUv=(an.y>.62?vLoc.xz:an.x>an.z?vLoc.zy:vLoc.xy)*pk+vPi.y*3.7; float pc=vPi.x<1.5?5.:3.;
      vec3 pt=texture(uSolC,vec3(pUv,pc)).rgb; pRel=texture(uSolR,vec3(pUv,pc)).rgb;
      if(vPi.x<.5) pt*=vec3(.96,.92,.86); else if(vPi.x<1.5) pt=pt*vec3(1.12,1.03,.9)*(.8+.4*bruits(vLoc.xy*1.7)); else if(vPi.x<2.5) pt=mix(pt,vec3(dot(pt,vec3(.33))),.4)*vec3(1.85,1.66,1.36)*(.82+.4*vPi.y); else pt=pt*vec3(1.5,1.38,1.18);
      /* mousse au ras de l'eau et sur ce qui regarde le ciel */
      float bas=smoothstep(.2,-.02,vEau+(bruit(vMonde.xz*7.)-.5)*.08); float ms=clamp(bas*.75+smoothstep(.5,.75,bruits(vMonde.xz*2.1+vMonde.y*3.))*smoothstep(.3,.9,vNl.y)*(vPi.x<.5?.25:.7),0.,1.);
      pt=mix(pt,vec3(.085,.115,.035)*(.6+pRel.b),ms*.8); pt*=mix(1.,.5,bas); diffuseColor.rgb=pt*mix(1.,.7,uMouille);`,
    fragRugosite: 'roughnessFactor=mix(.88,.42,max(bas,uMouille*.7));',
    fragNormale: /* glsl */ `{ vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition); vec2 u1=dFdx(pUv),u2=dFdy(pUv); vec3 q2=cross(p2,normal),q1=cross(normal,p1); vec3 T=q2*u1.x+q1*u2.x,B=-(q2*u1.y+q1*u2.y); float l=max(dot(T,T),dot(B,B)); if(l>1e-20){ vec2 nn=(pRel.rg-.5)*2.; float s=inversesqrt(l); normal=normalize(T*s*nn.x+B*s*nn.y+normal); } }`,
  });
}

const HAUT = new THREE.Vector3(0, 1, 0);

/** Ponts et gués : posés une fois pour toutes. */
function construirePonts(r: Relief, matiere: THREE.Material): THREE.InstancedMesh[] {
  const beaux = r.ponts.filter((p) => p.pierre);
  if (!beaux.length) return [];
  const im = new THREE.InstancedMesh(modelePont(), matiere, beaux.length);
  const q = new THREE.Quaternion();
  beaux.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, niveauEau(r, p.x, p.z), p.z), q.setFromAxisAngle(HAUT, p.angle), new THREE.Vector3(etire(p), 1, 1))));
  im.castShadow = im.receiveShadow = true;
  im.computeBoundingSphere();
  return [im];
}

interface Semis {
  readonly m: THREE.Matrix4;
  readonly c: THREE.Color;
}

/** Galets, éboulis, pierres de gué : semés tuile par tuile, au moment où l'on s'en approche. */
export class Pierres {
  readonly ponts: THREE.InstancedMesh[];
  private readonly matiere: THREE.MeshStandardMaterial;
  private readonly galet: THREE.BufferGeometry;
  private readonly roc: THREE.BufferGeometry;

  constructor(
    private readonly relief: Relief,
    sols: Sols,
    private readonly leger: boolean,
  ) {
    this.matiere = matierePierre(sols);
    this.galet = modeleRoche(0, 0, 5);
    this.roc = modeleRoche(leger ? 0 : 1, 9, 12);
    this.ponts = construirePonts(relief, this.matiere);
  }

  semer(x0: number, z0: number, cote: number): THREE.InstancedMesh[] {
    const r = this.relief;
    const galets: Semis[] = [];
    const rocs: Semis[] = [];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const poser = (l: Semis[], x: number, y: number, z: number, t: number, plat: number, g: number, clair: number): void => {
      const a = alea(g, 3, 1);
      e.set((a - 0.5) * 0.5, alea(g, 5, 2) * 6.28, (alea(g, 7, 3) - 0.5) * 0.5);
      const chaud = alea(g, 11, 4);
      l.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(t * (0.85 + a * 0.5), t * plat, t)), c: new THREE.Color(clair * (0.92 + chaud * 0.2), clair, clair * (1.06 - chaud * 0.22)) });
    };
    const roche = (x: number, z: number): number => {
      const i = (Math.min(r.mr - 1, Math.floor(z * 2)) * r.mc + Math.min(r.mc - 1, Math.floor(x * 2))) * 4;
      return Math.max(r.matieres[i + 1]!, r.matieres[i + 3]!) / 255;
    };
    const essais = this.leger ? 6 : 16;
    const socles = r.socles.filter((s) => s.col > x0 - s.r && s.col < x0 + cote + s.r && s.row > z0 - s.r && s.row < z0 + cote + s.r);
    for (let row = z0; row < Math.min(r.rows, z0 + cote); row++)
      for (let col = x0; col < Math.min(r.cols, x0 + cote); col++) {
        const eau = r.peint(col + 0.5, row + 0.5, 2) < 0.995;
        const k = roche(col + 0.5, row + 0.5);
        for (let i = 0; i < (eau ? essais : k > 0.1 ? 4 : 0); i++) {
          const x = col + alea(col, row, 700 + i);
          const z = row + alea(col, row, 800 + i);
          const g = (row * 131 + col) * 40 + i;
          if (r.peint(x, z, 1) > 0.05 || r.peint(x, z, 0) > 0.05 || socles.some((s) => Math.hypot(x - s.col, z - s.row) < s.r)) continue;
          const d = (r.peint(x, z, 2) * 255 - 128) / 110 + 0.5;
          const h = alea(col, row, 900 + i);
          if (d < 0.95) {
            /* sur la grève, des galets ; dans le courant, quelques pierres qui affleurent */
            if (d > 0.52 && d < 0.84 && h < 0.8) poser(galets, x, r.hauteur(x, z) + 0.004, z, 0.022 + h * h * 0.075, 0.55, g, 0.75 + alea(g, 2) * 0.65);
            else if (d > 0.3 && d <= 0.52 && h < 0.09) poser(rocs, x, niveauEau(r, x, z) - 0.03, z, 0.07 + alea(g, 6) * 0.08, 0.75, g, 0.62);
            continue;
          }
          const kk = roche(x, z);
          /* serrées contre la roche, elles se raréfient dès qu'on s'en éloigne */
          if (kk < 0.1 || h > 0.12 + kk * 0.9) continue;
          const pente = r.normale(x, z)[1];
          if (pente < 0.72) continue;
          const u = alea(g, 13, 5);
          const t = kk < 0.45 ? 0.03 + u * u * 0.12 : 0.05 + u * u * u * 0.22;
          poser(rocs, x, r.hauteur(x, z) - t * 0.22, z, t, 0.78, g, 0.85 + alea(g, 2) * 0.4);
        }
      }
    for (const p of r.ponts) {
      if (p.pierre || p.col < x0 || p.col >= x0 + cote || p.row < z0 || p.row >= z0 + cote) continue;
      const n = Math.max(4, Math.round(p.long / 0.24));
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * p.long * 1.02;
        const v = (alea(p.col + i, p.row, 31) - 0.5) * 0.12;
        const x = p.x + Math.cos(p.angle) * u + Math.sin(p.angle) * v;
        const z = p.z - Math.sin(p.angle) * u + Math.cos(p.angle) * v;
        poser(rocs, x, niveauEau(r, p.x, p.z) - 0.02, z, 0.105 + alea(p.col, p.row + i, 32) * 0.035, 0.55, p.col * 977 + p.row * 31 + i, 1.05);
      }
    }
    return [
      { l: galets, g: this.galet, ombre: false },
      { l: rocs, g: this.roc, ombre: true },
    ].flatMap(({ l, g, ombre }) => {
      if (!l.length) return [];
      const m = new THREE.InstancedMesh(g, this.matiere, l.length);
      l.forEach((s, i) => {
        m.setMatrixAt(i, s.m);
        m.setColorAt(i, s.c);
      });
      m.castShadow = ombre;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      return [m];
    });
  }

  liberer(): void {
    for (const m of this.ponts) {
      m.geometry.dispose();
      m.dispose();
    }
    this.galet.dispose();
    this.roc.dispose();
    this.matiere.dispose();
  }
}
