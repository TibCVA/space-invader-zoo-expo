/** Une courtine : un pan de mur peint, tendu d'angle en angle et répété autant qu'il faut. */
import * as THREE from 'three';
import type { BuildingId } from '@auvergne/engine';
import { charger } from '../rendu/modeles.js';
import { HAUT, PLONGEE } from './camera.js';
import type { Lumiere } from './diorama.js';
import { Ouvrage, type Pose } from './ouvrage.js';

/** Un angle du mur : son pied dans le monde, et sa hauteur là. */
export interface Angle {
  p: THREE.Vector3;
  h: number;
}

/** Subdivisions d'un pan : de quoi soulever les merlons sans alourdir la cité. */
const [NX, NY] = [10, 6];

export class Courtine extends Ouvrage {
  private angles: Angle[] = [];

  static async tendre(id: BuildingId, dessin: string, angles: Angle[], o: Omit<Pose, 'large'> & { eau?: boolean }): Promise<Courtine> {
    const m = await charger(dessin, { horsCarte: true });
    const t = m.matiere.map!;
    for (const x of [t, m.relief!]) x.wrapS = THREE.RepeatWrapping;
    const im = t.image as HTMLImageElement;
    const large = angles.reduce((a, b) => a + b.h, 0) / angles.length;
    const milieu = angles[0]!.p.clone().lerp(angles[angles.length - 1]!.p, 0.5);
    const c = new Courtine(id, dessin, bande(angles, milieu, large, im.height / im.width), t, m.relief, { ...o, large });
    c.angles = angles;
    c.groupe.position.copy(milieu);
    c.u['uEau']!.value = o.eau ? 1 : 0;
    c.u['uBande']!.value = 1;
    return c;
  }

  protected override ombre(lumiere: Lumiere, rang: number, geo: THREE.BufferGeometry): THREE.Mesh {
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uJour: lumiere.uJour } as unknown as Record<string, THREE.IUniform>,
        /* la même bande, couchée au pied du mur */
        vertexShader: `varying float vV; uniform vec3 uJour; void main(){ vV=uv.y; vec3 p=position-vec3(0.,${Math.cos(PLONGEE).toFixed(4)},${(-Math.sin(PLONGEE)).toFixed(4)})*(uv.y*.64+.2); p.x-=uJour.x*.16*(1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: 'varying float vV; void main(){ gl_FragColor=vec4(.012,.014,.022,smoothstep(.0,.6,vV)*.72); }',
      }),
    );
    m.scale.setScalar(this.large);
    m.renderOrder = 10 + rang - 0.0004;
    return m;
  }

  override pied(k: number): THREE.Vector3 {
    const x = Math.min(0.999, Math.max(0, k + 0.5)) * (this.angles.length - 1);
    const i = Math.floor(x);
    return this.angles[i]!.p.clone().lerp(this.angles[i + 1]!.p, x - i);
  }

  override sommet(marge = 0): THREE.Vector3 {
    const m = this.angles[this.angles.length >> 1]!;
    return m.p.clone().addScaledVector(HAUT, m.h * (1 + marge));
  }

  override touche(ray: THREE.Ray): boolean {
    const q = new THREE.Vector3();
    const haut = (a: Angle): THREE.Vector3 => a.p.clone().addScaledVector(HAUT, a.h);
    return this.angles.slice(1).some((b, i) => {
      const a = this.angles[i]!;
      return !!(ray.intersectTriangle(haut(a), a.p, b.p, false, q) ?? ray.intersectTriangle(haut(a), b.p, haut(b), false, q));
    });
  }

  override liberer(): void {
    super.liberer();
    this.mesh.geometry.dispose();
  }
}

/** La bande, autour du milieu de son pied, à l'échelle d'une hauteur moyenne ; chaque côté reçoit un nombre entier de pans. */
function bande(angles: Angle[], milieu: THREE.Vector3, large: number, elancement: number): THREE.BufferGeometry {
  const [pos, uv, face, idx]: [number[], number[], number[], number[]] = [[], [], [], []];
  const v = new THREE.Vector3();
  let vus = 0;
  angles.slice(1).forEach((b, k) => {
    const a = angles[k]!;
    const n = Math.max(1, Math.round((a.p.distanceTo(b.p) / ((a.h + b.h) / 2)) * elancement));
    /* un mur qui monte vers la droite regarde vers la droite : il prend le soleil du soir, pas celui du matin */
    const cote = THREE.MathUtils.clamp(((b.p.y - a.p.y) / Math.max(1e-3, b.p.x - a.p.x)) * 2.4, -1, 1);
    const l = n * NX + 1;
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i < l; i++) {
        const [s, t] = [i / (l - 1), j / NY];
        const o = pos.length / 3;
        v.copy(a.p).lerp(b.p, s).addScaledVector(HAUT, (t - 0.035) * (a.h + (b.h - a.h) * s)).sub(milieu).divideScalar(large);
        pos.push(v.x, v.y, v.z);
        uv.push(vus + s * n, t);
        face.push(cote, 0, 0);
        if (i < l - 1 && j < NY) idx.push(o, o + 1, o + l, o + 1, o + l + 1, o + l);
      }
    vus += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  /* lue par la peinture comme le côté où regarde le mur */
  g.setAttribute('normal', new THREE.Float32BufferAttribute(face, 3));
  g.setIndex(idx);
  return g;
}
