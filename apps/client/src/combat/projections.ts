/** Ce que les coups projettent : blocs de pierre qui rebondissent, étincelles filantes, pluie d'orage. Deux appels de dessin. */
import * as THREE from 'three';
import { communs } from '../rendu/communs.js';
import type { NomQualite } from '../rendu/qualite.js';

const alea = (a: number, b: number): number => a + Math.random() * (b - a);

interface Bloc {
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Euler;
  w: THREE.Vector3;
  t: number;
  vie: number;
}

/** Des éclats de roche qui volent, retombent, rebondissent et roulent. */
export class Blocs {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly l: Bloc[];
  private i = 0;
  private vivants = 0;
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();

  constructor(
    private readonly sol: number,
    q: NomQualite,
  ) {
    const n = q === 'eco' ? 14 : q === 'moyen' ? 28 : 64;
    this.mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0).scale(1, 0.72, 0.86), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), n);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = q === 'haut' || q === 'ultra';
    this.mesh.receiveShadow = true;
    this.l = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, vie: 0 }));
    this.o.scale.setScalar(0);
    this.o.updateMatrix();
    this.l.forEach((_, i) => {
      this.mesh.setMatrixAt(i, this.o.matrix);
      this.mesh.setColorAt(i, this.c.set(0x8a8478));
    });
    this.mesh.visible = false;
  }

  lancer(p: THREE.Vector3, nombre: number, force: number, taille: number, couleur: number): void {
    const n = Math.max(2, Math.round(nombre * Math.min(1, this.l.length / 40)));
    for (let k = 0; k < n; k++) {
      const i = this.i++ % this.l.length;
      const b = this.l[i]!;
      const a = alea(0, 6.283);
      const f = force * alea(0.45, 1.1);
      b.p.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.08, 0.05, Math.sin(a) * 0.08));
      b.v.set(Math.cos(a) * f, alea(1.6, 3.4) * Math.sqrt(force), Math.sin(a) * f);
      b.r.set(alea(0, 6), alea(0, 6), 0);
      b.w.set(alea(-14, 14), alea(-9, 9), alea(-14, 14));
      b.t = taille * alea(0.45, 1.25);
      b.vie = alea(1.5, 2.6);
      this.mesh.setColorAt(i, this.c.set(couleur).multiplyScalar(alea(0.7, 1.2)));
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.vivants = 1;
  }

  animer(dt: number): void {
    if (!this.vivants) return;
    this.vivants = 0;
    this.l.forEach((b, i) => {
      if (b.vie <= 0) return;
      b.vie -= dt;
      this.vivants++;
      b.v.y -= 9.5 * dt;
      b.p.addScaledVector(b.v, dt);
      const bas = this.sol + b.t * 0.55;
      if (b.p.y < bas) {
        b.p.y = bas;
        b.v.set(b.v.x * 0.55, Math.abs(b.v.y) > 0.7 ? -b.v.y * 0.34 : 0, b.v.z * 0.55);
        b.w.multiplyScalar(0.5);
      }
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      this.o.position.copy(b.p);
      this.o.rotation.copy(b.r);
      this.o.scale.setScalar(b.vie <= 0 ? 0 : b.t * Math.min(1, b.vie * 3));
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.vivants > 0;
  }

  liberer(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/** Traits de lumière étirés dans le sens de leur course : gerbes d'étincelles, gouttes de pluie. Tout se joue dans le shader. */
export class Filantes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly n: number;
  private readonly a: THREE.InstancedBufferAttribute[];
  private i = 0;
  private fin = 0;
  private readonly c = new THREE.Color();

  constructor(sol: number, q: NomQualite) {
    this.n = q === 'eco' ? 90 : q === 'moyen' ? 200 : 420;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.instanceCount = this.n;
    this.a = (['depart', 'vit', 'vie', 'teinte'] as const).map((nom) => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nom, b);
      return b;
    });
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: communs.uT, sol: { value: sol + 0.01 } },
        vertexShader: /* glsl */ `attribute vec4 depart,vit,vie,teinte; uniform float uT,sol; varying vec4 vC; varying vec2 v;
          vec3 ou(float t){ vec3 p=depart.xyz+vit.xyz*(1.-exp(-t*1.6))/1.6; p.y+=.5*vit.w*t*t; p.y=max(p.y,sol); return p; }
          void main(){ float t=uT-vie.x,k=t/max(.001,vie.y); if(k<0.||k>1.||vie.y<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
            vec4 a=modelViewMatrix*vec4(ou(max(0.,t-vie.w)),1.),b=modelViewMatrix*vec4(ou(t),1.); vec3 s=b.xyz-a.xyz; vec3 n=normalize(cross(s+vec3(1e-5,0.,0.),b.xyz)); vec4 p=mix(a,b,position.x); p.xyz+=n*position.y*vie.z*(1.-k*.6); vC=vec4(teinte.rgb*teinte.a,1.-k*k); v=position.xy; gl_Position=projectionMatrix*p; }`,
        fragmentShader: /* glsl */ `varying vec4 vC; varying vec2 v; void main(){ float l=1.-abs(v.y); gl_FragColor=vec4(vC.rgb*l*l*v.x*v.x*vC.a*4.,1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  private un(p: THREE.Vector3, vx: number, vy: number, vz: number, g: number, duree: number, large: number, long: number, eclat: number): void {
    const i = this.i++ % this.n;
    const [d, v, l, t] = this.a as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    d.setXYZW(i, p.x, p.y, p.z, 0);
    v.setXYZW(i, vx, vy, vz, g);
    l.setXYZW(i, communs.uT.value, duree, large, long);
    t.setXYZW(i, this.c.r, this.c.g, this.c.b, eclat);
    this.fin = Math.max(this.fin, communs.uT.value + duree);
    for (const x of this.a) x.needsUpdate = true;
    this.mesh.visible = true;
  }

  gerbe(p: THREE.Vector3, nombre: number, force: number, couleur: number, haut = 0.55): void {
    const n = Math.round(nombre * Math.min(1, this.n / 300));
    for (let k = 0; k < n; k++) {
      const a = alea(0, 6.283);
      const s = alea(0.1, 1);
      const f = force * alea(0.5, 1.15);
      this.c.set(couleur).lerp(BLANC, Math.random() * 0.45);
      this.un(p, Math.cos(a) * s * f, (haut + (1 - s) * 0.8) * f, Math.sin(a) * s * f, -7, alea(0.35, 0.95), alea(0.008, 0.017), 0.055, 1);
    }
  }

  /** Une averse battante autour d'un point, tant que l'orage dure. */
  averse(centre: THREE.Vector3, nombre: number): void {
    const p = new THREE.Vector3();
    for (let k = 0; k < nombre * Math.min(1, this.n / 300); k++) {
      p.set(centre.x + alea(-5.5, 5.5), centre.y + alea(2.4, 4), centre.z + alea(-4, 3.4));
      this.c.set(0x8fa6cc);
      this.un(p, 1.4, -11, 0.3, -6, 0.42, 0.0045, 0.05, 0.13);
    }
  }

  animer(): void {
    if (this.mesh.visible && communs.uT.value > this.fin) this.mesh.visible = false;
  }

  liberer(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const BLANC = new THREE.Color(0xfff2d0);
