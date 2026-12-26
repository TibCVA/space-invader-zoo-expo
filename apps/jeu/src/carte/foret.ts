/** Forêts, prairies et landes : tout ce qui pousse, par tuiles instanciées et sous le vent. */
import * as THREE from 'three';
import { TERRAINS, type Terrain as Nature, type WorldMap } from '@auvergne/engine';
import { alea, bruit2, type Relief } from './relief.js';
import { habiller } from '../rendu/communs.js';
import type { Qualite } from '../rendu/qualite.js';

const TUILE = 16;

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

/** L'écorce est prise dans un petit coin opaque de l'atlas : la tige du hêtre. */
function tronc(p: Plan, r0: number, r1: number, h: number, cotes: number): void {
  const b = p.pos.length / 3;
  for (let k = 0; k < 2; k++)
    for (let i = 0; i <= cotes; i++) {
      const a = (i / cotes) * Math.PI * 2;
      const r = k ? r1 : r0;
      p.pos.push(Math.cos(a) * r, k * h, Math.sin(a) * r);
      p.nor.push(Math.cos(a), 0.1, Math.sin(a));
      p.uv.push(0.7505, 0.7495);
      p.col.push(0.9 + k * 0.1, 0.75, 0.62);
    }
  for (let i = 0; i < cotes; i++) p.idx.push(b + i, b + i + cotes + 1, b + i + 1, b + i + 1, b + i + cotes + 1, b + i + cotes + 2);
}

/** Sapin : étages de branches tombantes, plus courtes vers la cime. */
export function sapin(etages: number, branches: number, plis: number): THREE.BufferGeometry {
  const p = neuf();
  tronc(p, 0.035, 0.012, 0.95, 5);
  for (let e = 0; e < etages; e++) {
    const t = e / (etages - 1);
    const y = 0.16 + t * 0.78;
    const R = 0.36 * Math.pow(1 - t, 0.82) + 0.035;
    const n = Math.max(3, Math.round(branches * (1 - t * 0.45)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (e % 2) * 0.5) / n) * Math.PI * 2 + alea(e, i, 1) * 0.5;
      const l = R * (0.85 + alea(e, i, 2) * 0.3);
      const larg = l * 0.6;
      const vif = 0.8 + alea(e, i, 4) * 0.42;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const chute = 0.34 + 0.25 * (1 - t);
      const b = p.pos.length / 3;
      for (let k = 0; k <= plis; k++) {
        const u = k / plis;
        const r = u * l;
        const yy = y + 0.07 * (1 - t) - u * u * l * chute + (u > 0.75 ? (u - 0.75) * l * 0.25 : 0);
        for (const m of [-1, 1]) {
          const w = larg * m;
          p.pos.push(c * r - s * w, yy - Math.abs(m) * larg * 0.22, s * r + c * w);
          const nx = c * (0.35 + u * 0.5) - s * m * 0.35;
          const nz = s * (0.35 + u * 0.5) + c * m * 0.35;
          const nl = Math.hypot(nx, 0.75, nz);
          p.nor.push(nx / nl, 0.75 / nl, nz / nl);
          p.uv.push(0.25 + m * 0.18, 0.505 + u * 0.485);
          const o = (0.3 + 0.7 * u * (0.65 + 0.35 * t) + 0.1 * t) * vif;
          p.col.push(o, o, o);
        }
        if (k < plis) p.idx.push(b + k * 2, b + k * 2 + 1, b + k * 2 + 2, b + k * 2 + 2, b + k * 2 + 1, b + k * 2 + 3);
      }
    }
  }
  /* cime */
  const b = p.pos.length / 3;
  for (const [cx, cz] of [[1, 0], [0, 1]] as const)
    for (const [m, h] of [[-1, 0.84], [1, 0.84], [-1, 1.06], [1, 1.06]] as const) {
      p.pos.push(cx * m * 0.05, h, cz * m * 0.05);
      p.nor.push(0, 1, 0);
      p.uv.push(0.25 + m * 0.1, h < 0.9 ? 0.6 : 0.985);
      p.col.push(0.95, 0.95, 0.95);
    }
  for (const o of [0, 4]) p.idx.push(b + o, b + o + 1, b + o + 2, b + o + 2, b + o + 1, b + o + 3);
  return geometrie(p);
}

/** Feuillu : une couronne de ramures dont les normales suivent la boule, pour une lumière douce. */
export function feuillu(cartes: number, taille: number): THREE.BufferGeometry {
  const p = neuf();
  tronc(p, 0.045, 0.02, 0.55, 5);
  for (let i = 0; i < cartes; i++) {
    const v = (i + 0.5) / cartes;
    const ph = Math.acos(1 - 1.75 * v);
    const th = i * 2.39996;
    const r = 0.72 + alea(i, 3) * 0.28;
    const dx = Math.sin(ph) * Math.cos(th);
    const dy = Math.cos(ph);
    const dz = Math.sin(ph) * Math.sin(th);
    /* trois lobes décalés rompent la boule */
    const lobe = i % 3;
    const la = lobe * 2.1 + 0.4;
    const ox = Math.cos(la) * 0.13;
    const oz = Math.sin(la) * 0.13;
    const oy = [0.1, -0.05, 0.02][lobe]!;
    const cx = ox + dx * 0.25 * r;
    const cy = 0.66 + oy + dy * 0.24 * r;
    const cz = oz + dz * 0.25 * r;
    /* le plan de la ramure est tangent à la boule, un peu penché au hasard */
    const n = new THREE.Vector3(dx + (alea(i, 5) - 0.5) * 0.9, dy + 0.25 + (alea(i, 6) - 0.5) * 0.9, dz + (alea(i, 7) - 0.5) * 0.9).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), alea(i, 8) * 6.28));
    const b = p.pos.length / 3;
    const s = taille * (0.75 + alea(i, 9) * 0.55);
    const vif = 0.72 + alea(i, 12) * 0.62;
    for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const c = new THREE.Vector3(u * s, w * s, 0).applyQuaternion(q);
      const x = cx + c.x;
      const y = cy + c.y;
      const z = cz + c.z;
      p.pos.push(x, y, z);
      const l = Math.hypot(x, (y - 0.6) * 1.15, z) || 1;
      p.nor.push(x / l, ((y - 0.6) * 1.15) / l + 0.18, z / l);
      p.uv.push(0.75 + u * 0.235, 0.75 + w * 0.235);
      const o = 0.45 + 0.55 * Math.min(1, Math.max(0, (y - 0.3) / 0.62)) * (0.75 + 0.25 * r);
      p.col.push(o * vif, o * vif, o * vif * 0.92);
    }
    p.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  return geometrie(p);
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

let atlas: Promise<THREE.Texture> | null = null;
export function chargerFeuillage(q: Qualite): Promise<THREE.Texture> {
  return (atlas ??= new THREE.TextureLoader().loadAsync('/tex/feuillage.webp').then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, q.anisotropie);
    return t;
  }));
}

/** Emplacement du héros suivi : les arbres s'écartent pour ne jamais le cacher. */
export const uPercee = { value: new THREE.Vector4(-99, -99, 0, 0) };

export function matiereFeuillage(t: THREE.Texture, vent: number, q: Qualite, horsCarte = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide, alphaTest: q.msaa ? 0.35 : 0.42, roughness: 0.82, envMapIntensity: 0.5 });
  m.alphaToCoverage = q.msaa > 0;
  return habiller(m, {
    vent,
    masquer: true,
    horsCarte,
    uniforms: { uPercee },
    sommetDecl: 'uniform vec4 uPercee;',
    sommetFin: horsCarte ? '' : '{ }',
    sommet: horsCarte ? '' : /* glsl */ `{ vec3 o0=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec2 dp=o0.xz-uPercee.xy; dp.y=dp.y>0.?dp.y*.62:dp.y*1.3; transformed*=mix(1.,smoothstep(.45,1.5,length(dp))*.8+.2,uPercee.z); }`,
    /* la lumière traverse les feuilles à contre-jour ; les deux faces s'éclairent pareil */
    fragNormale: /* glsl */ `normal*=faceDirection;`,
    fragEmission: /* glsl */ `{ vec3 v=normalize(vMonde-cameraPosition); float tr=pow(max(dot(v,uSoleilDir),0.),3.)*.5+.05; totalEmissiveRadiance+=diffuseColor.rgb*uSoleilCol*tr*.16; }`,
  });
}

type Espece = 'sapin' | 'feuillu';
interface Tuile {
  x: number;
  z: number;
  proches: THREE.InstancedMesh[];
  lointains: THREE.InstancedMesh[];
  herbes: THREE.InstancedMesh[] | null;
}

export class Vegetation {
  readonly groupe = new THREE.Group();
  private readonly tuiles: Tuile[] = [];
  private readonly mArbre: THREE.MeshStandardMaterial;
  private readonly mHerbe: THREE.MeshStandardMaterial;
  private readonly geo: Record<Espece, [THREE.BufferGeometry, THREE.BufferGeometry]>;
  private readonly touffes: THREE.BufferGeometry[];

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
    this.mArbre = matiereFeuillage(tex, 0.035, q);
    this.mHerbe = matiereFeuillage(tex, 0.16, q);
    const fin = q.nom === 'haut' || q.nom === 'ultra';
    this.geo = { sapin: [sapin(fin ? 10 : 8, fin ? 9 : 7, fin ? 2 : 1), sapin(6, 5, 1)], feuillu: [feuillu(fin ? 84 : 48, fin ? 0.13 : 0.16), feuillu(20, 0.21)] };
    this.touffes = [touffe(0, 2, 2, 0.24, 0.12), touffe(1, 2, 2, 0.24, 0.16), touffe(2, 2, 2, 0.24, 0.16), touffe(3, 2, 2, 0.28, 0.34), coussin(0, 3, 4, 0.36, 0.24, 1.1), coussin(1, 3, 5, 0.2, 0.17, 0.95), coussin(2, 3, 6, 0.3, 0.26, 0.9), coussin(3, 3, 6, 0.26, 0.34, 0.8)];
    for (let tz = 0; tz < Math.ceil(monde.rows / TUILE); tz++) for (let tx = 0; tx < Math.ceil(monde.cols / TUILE); tx++) this.planter(tx, tz);
  }

  private nature(c: number, r: number): Nature | null {
    if (c < 0 || r < 0 || c >= this.monde.cols || r >= this.monde.rows) return null;
    return TERRAINS[this.monde.terrain[r * this.monde.cols + c]!]!;
  }

  private planter(tx: number, tz: number): void {
    const listes: Record<Espece, { m: THREE.Matrix4; c: THREE.Color }[]> = { sapin: [], feuillu: [] };
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let r = tz * TUILE; r < Math.min(this.monde.rows, (tz + 1) * TUILE); r++)
      for (let c = tx * TUILE; c < Math.min(this.monde.cols, (tx + 1) * TUILE); c++) {
        const n = this.nature(c, r);
        const i = r * this.monde.cols + c;
        if (!n || this.libres.has(i)) continue;
        const dense = bruit2(c * 0.21 + 3, r * 0.21 + 8);
        let nb = 0;
        if (n === 'foret') nb = this.q.arbres * (0.7 + dense * 0.6);
        else if (n === 'prairie') nb = dense > 0.68 ? 0.55 : 0.1;
        else if (n === 'pente' || n === 'lande') nb = dense > 0.6 ? 0.45 : 0.12;
        else if (n === 'rocher') nb = 0.3;
        nb = Math.floor(nb + alea(c, r, 20));
        const devant = this.libres.has(i - this.monde.cols) || this.libres.has(i - this.monde.cols - 1) || this.libres.has(i - this.monde.cols + 1);
        for (let k = 0; k < nb; k++) {
          const x = c + 0.08 + alea(c, r, 30 + k) * 0.84;
          const z = r + 0.08 + alea(c, r, 40 + k) * 0.84;
          if (this.relief.peint(x, z, 1) > 0.05 || this.relief.peint(x, z, 0) > 0.05 || this.relief.peint(x, z, 2) < 0.62) continue;
          const alt = this.relief.hauteur(x, z);
          const feu = alea(c, r, 50 + k) < (n === 'foret' ? 0.3 - alt * 0.018 : 0.62) + (bruit2(c * 0.12 + 90, r * 0.12) - 0.5) * 0.7;
          const taille = (feu ? 0.95 : 1.25) * (0.68 + alea(c, r, 60 + k) * 0.62) * (devant ? 0.55 : 1) * (n === 'rocher' ? 0.65 : 1);
          e.set((alea(c, r, 70 + k) - 0.5) * 0.1, alea(c, r, 80 + k) * 6.28, (alea(c, r, 90 + k) - 0.5) * 0.1);
          const larg = taille * (0.9 + alea(c, r, 95 + k) * 0.25);
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, alt - 0.03, z), q.setFromEuler(e), new THREE.Vector3(larg, taille, larg));
          const t = alea(c, r, 100 + k);
          const v = 0.8 + alea(c, r, 110 + k) * 0.4;
          const automne = feu && bruit2(c * 0.3 + 40, r * 0.3) + t * 0.35 > 0.86;
          const col = automne ? new THREE.Color(2.4 * v, (0.95 + t * 0.6) * v, 0.35 * v) : feu ? new THREE.Color((0.95 + t * 0.35) * v, v * 1.02, 0.8 * v) : new THREE.Color((0.72 + t * 0.3) * v, v * 0.92, (0.86 + t * 0.2) * v);
          listes[feu ? 'feuillu' : 'sapin'].push({ m, c: col });
        }
      }
    const tuile: Tuile = { x: (tx + 0.5) * TUILE, z: (tz + 0.5) * TUILE, proches: [], lointains: [], herbes: null };
    for (const esp of ['sapin', 'feuillu'] as const) {
      const l = listes[esp];
      if (!l.length) continue;
      const pres = new THREE.InstancedMesh(this.geo[esp][0], this.mArbre, l.length);
      l.forEach((a, i) => {
        pres.setMatrixAt(i, a.m);
        pres.setColorAt(i, a.c);
      });
      pres.computeBoundingSphere();
      const loin = new THREE.InstancedMesh(this.geo[esp][1], this.mArbre, l.length);
      loin.instanceMatrix = pres.instanceMatrix;
      loin.instanceColor = pres.instanceColor;
      loin.boundingSphere = pres.boundingSphere;
      for (const m of [pres, loin]) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.visible = false;
        this.groupe.add(m);
      }
      tuile.proches.push(pres);
      tuile.lointains.push(loin);
    }
    this.tuiles.push(tuile);
  }

  /** Les herbes ne sont semées qu'à l'approche, et retirées au loin. */
  private semer(t: Tuile): THREE.InstancedMesh[] {
    const listes: { m: THREE.Matrix4; c: THREE.Color }[][] = this.touffes.map(() => []);
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const c0 = Math.round(t.x - TUILE / 2);
    const r0 = Math.round(t.z - TUILE / 2);
    for (let r = r0; r < Math.min(this.monde.rows, r0 + TUILE); r++)
      for (let c = c0; c < Math.min(this.monde.cols, c0 + TUILE); c++) {
        const n = this.nature(c, r);
        if (!n || n === 'eau' || n === 'falaise') continue;
        const f = n === 'prairie' ? 1 : n === 'lande' ? 1 : n === 'pente' ? 0.7 : n === 'humide' ? 0.8 : n === 'foret' ? 0.45 : n === 'chemin' || n === 'route' ? 0.55 : 0.25;
        const nb = Math.round(this.q.herbe * f);
        const fleuri = bruit2(c * 0.35 + 11, r * 0.35 + 5);
        for (let k = 0; k < nb; k++) {
          const x = c + alea(c, r, 200 + k);
          const z = r + alea(c, r, 300 + k);
          if (this.relief.peint(x, z, 1) > 0.12 || this.relief.peint(x, z, 0) > 0.02 || this.relief.peint(x, z, 2) < 0.56) continue;
          if (this.relief.normale(x, z)[1] < 0.8) continue;
          const h = alea(c, r, 400 + k);
          let g = 0;
          if (n === 'lande') g = h < 0.5 + fleuri * 0.35 ? 5 : h > 0.965 ? 7 : 0;
          else if (n === 'humide') g = h < 0.65 ? 3 : 0;
          else if (n === 'foret') g = h < 0.7 ? 4 : 6;
          else if (n === 'rocher') g = h < 0.5 ? 0 : 5;
          else g = fleuri > 0.62 && h < 0.4 ? 1 : fleuri < 0.34 && h < 0.35 ? 2 : h > 0.985 ? 6 : h > 0.975 ? 7 : 0;
          if (g >= 4 && this.rase(x, z)) g = 0;
          const s = 0.75 + alea(c, r, 500 + k) * 0.6;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, this.relief.hauteur(x, z) - 0.015, z), q.setFromAxisAngle(Y, alea(c, r, 600 + k) * 6.28), new THREE.Vector3(s, s, s));
          const sec = bruit2(x * 0.11, z * 0.11);
          listes[g]!.push({ m, c: g <= 2 ? new THREE.Color(0.8 + sec * 0.65, 0.98, 0.7) : g === 5 ? new THREE.Color(0.72 + sec * 0.35, 0.78 + sec * 0.2, 0.72) : new THREE.Color(0.95, 0.95, 0.95) });
        }
      }
    return listes.flatMap((l, i) => {
      if (!l.length) return [];
      const m = new THREE.InstancedMesh(this.touffes[i]!, this.mHerbe, l.length);
      l.forEach((a, k) => {
        m.setMatrixAt(k, a.m);
        m.setColorAt(k, a.c);
      });
      m.receiveShadow = true;
      m.computeBoundingSphere();
      this.groupe.add(m);
      return [m];
    });
  }

  ajuster(cible: THREE.Vector3, recul: number): void {
    const fin = this.q.nom === 'ultra' ? 30 : this.q.nom === 'haut' ? 22 : 15;
    for (const t of this.tuiles) {
      const d = Math.max(0, Math.hypot(t.x - cible.x, t.z - cible.z) - TUILE * 0.7);
      const pres = d + recul * 0.6 < fin;
      const vu = d < 70 + recul;
      for (const m of t.proches) m.visible = pres && vu;
      for (const m of t.lointains) m.visible = !pres && vu;
      const herbe = this.q.herbe > 0 && d + recul * 0.55 < 20;
      if (herbe && !t.herbes) t.herbes = this.semer(t);
      if (t.herbes) {
        if (d > 48) {
          for (const m of t.herbes) {
            this.groupe.remove(m);
            m.dispose();
          }
          t.herbes = null;
        } else for (const m of t.herbes) m.visible = herbe;
      }
    }
  }

  liberer(): void {
    for (const t of this.tuiles) for (const m of [...t.proches, ...t.lointains, ...(t.herbes ?? [])]) m.dispose();
    for (const g of [...this.geo.sapin, ...this.geo.feuillu, ...this.touffes]) g.dispose();
    this.mArbre.dispose();
    this.mHerbe.dispose();
  }
}
