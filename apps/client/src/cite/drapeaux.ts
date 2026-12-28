/** Les couleurs du maître : une bannière à la pointe de chaque tour du château, toutes d'un seul appel de dessin. */
import * as THREE from 'three';
import { communs } from '../rendu/communs.js';
import { HAUT, PLONGEE } from './camera.js';
import { GLSL_CIEL, type Lumiere } from './diorama.js';
import type { Ouvrage } from './ouvrage.js';

/** Où se plante la hampe sur chaque dessin, y vers le bas, et la longueur de l'étoffe, le tout en parts de l'image. */
const POINTES: Readonly<Record<string, readonly (readonly [number, number, number])[]>> = {
  'tour-0': [[0.19, 0.14, 0.34]],
  'tour-3': [[0.5, 0.08, 0.34]],
  tours: [[0.187, 0.3, 0.2], [0.748, 0.38, 0.2]],
  'donjon-citadelle': [[0.5, 0.02, 0.42]],
  'donjon-chateau': [[0.51, 0.13, 0.5]],
};
const COMBIEN = 40;

/** Une hampe et sa pièce d'étoffe, plantées à l'origine : `uv.x` va de la hampe à la queue, −1 sur le bois. */
function etendard(): THREE.BufferGeometry {
  const drap = new THREE.PlaneGeometry(1, 0.52, 12, 1).translate(0.5, 0.72, 0);
  const g = new THREE.BufferGeometry();
  const [p, uv] = [drap.attributes['position']!.array, drap.attributes['uv']!.array];
  const n = p.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p, -0.045, -0.1, 0, 0.045, -0.1, 0, 0.035, 1.06, 0, -0.035, 1.06, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, -1, 0, -1, 0, -1, 1, -1, 1], 2));
  g.setIndex([...drap.index!.array, n, n + 1, n + 2, n, n + 2, n + 3]);
  drap.dispose();
  return g;
}

export class Drapeaux {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u: { uDeploie: { value: number } };

  constructor(lumiere: Lumiere, couleur: string) {
    this.u = { uDeploie: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { ...(lumiere as unknown as Record<string, THREE.IUniform>), ...this.u, uCouleur: { value: new THREE.Color(couleur) }, uNuit: communs.uNuit },
      vertexShader: /* glsl */ `varying vec2 vUv; varying float vPli; uniform float uT,uDeploie;
        void main(){ vUv=uv; vec3 p=position; float x=max(uv.x,0.); float ph=uT*4.2-x*5.5+instanceMatrix[3].x*3.; if(uv.x>=0.){ p.x*=uDeploie*(.94+.06*sin(ph)); p.y+=sin(ph)*.075*x-(1.-uDeploie)*.5*x; } vPli=cos(ph)*x;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vPli; uniform vec3 uCouleur; uniform float uNuit; ${GLSL_CIEL}
        void main(){ vec3 c=vec3(.42,.3,.16); float v=abs(vUv.y*2.-1.);
          if(vUv.x>=0.){ /* queue d'aronde, galon d'or */ float q=1.-.3*(1.-v); if(vUv.x>q) discard; c=mix(uCouleur*1.25,vec3(.7,.42,.1),max(smoothstep(.74,.8,v),smoothstep(.1,.05,q-vUv.x)))*(.82+.34*vPli); }
          c=mix(c*uTeinte*1.1,uAir,.05)*mix(vec3(1.),vec3(.62,.7,.92),uNuit*.7); gl_FragColor=vec4(c,1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(etendard(), m, COMBIEN);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    /* après toutes les peintures : la profondeur cache celles que masque une tour plus proche */
    this.mesh.renderOrder = 14;
  }

  /** `tours` : les ouvrages debout qui arborent leurs couleurs. */
  hisser(tours: readonly Ouvrage[]): void {
    const [base, x, z] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(0, Math.sin(PLONGEE), Math.cos(PLONGEE))];
    let n = 0;
    for (const o of tours)
      for (const [u, v, l] of POINTES[o.dessin] ?? []) {
        if (n >= COMBIEN) break;
        const t = o.large * l;
        base.makeBasis(x.set(t, 0, 0), HAUT.clone().multiplyScalar(t), z).setPosition(o.point(u, v).addScaledVector(z, o.large * 0.06));
        this.mesh.setMatrixAt(n++, base);
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Les étoffes se déroulent quand le château vient d'être achevé. */
  derouler(): void {
    this.u.uDeploie.value = 0;
  }

  animer(dt: number): void {
    this.u.uDeploie.value = Math.min(1, this.u.uDeploie.value + dt * 1.1);
  }

  liberer(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
