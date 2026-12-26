/**
 * La lumière du pays : position du soleil, couleur du ciel, brume, nuit.
 * Une journée est un nombre de 0 (aube) à 1 (nuit), interpolé entre des clefs peintes à la main.
 */
import * as THREE from 'three';
import type { WeatherKind } from '@auvergne/engine';
import { communs } from './communs.js';

interface Clef {
  h: number;
  hauteur: number;
  azimut: number;
  soleil: number;
  force: number;
  zenith: number;
  horizon: number;
  sol: number;
  ambiante: number;
  brume: number;
  expo: number;
  nuit: number;
}

const CLEFS: Clef[] = [
  { h: 0, hauteur: 16, azimut: -70, soleil: 0xffb27a, force: 3.4, zenith: 0x5d84b8, horizon: 0xf6c9a0, sol: 0x5a5238, ambiante: 0.85, brume: 0xd9b9a0, expo: 1.45, nuit: 0.35 },
  { h: 0.18, hauteur: 34, azimut: -48, soleil: 0xffdcb0, force: 4.4, zenith: 0x4c83c8, horizon: 0xd6e2ec, sol: 0x5e5c3c, ambiante: 0.95, brume: 0xbfcfdc, expo: 1.42, nuit: 0 },
  { h: 0.45, hauteur: 54, azimut: -40, soleil: 0xfff0d8, force: 4.7, zenith: 0x3f7cc8, horizon: 0xcfe2f2, sol: 0x64623f, ambiante: 1, brume: 0xb9cfe2, expo: 1.36, nuit: 0 },
  { h: 0.72, hauteur: 30, azimut: 38, soleil: 0xffc98c, force: 4.4, zenith: 0x4a78b8, horizon: 0xf0d2a8, sol: 0x60543a, ambiante: 0.9, brume: 0xd8c4ac, expo: 1.42, nuit: 0.1 },
  { h: 0.86, hauteur: 13, azimut: 58, soleil: 0xff8d4a, force: 3.3, zenith: 0x3d4f8a, horizon: 0xf09a68, sol: 0x4a3c36, ambiante: 0.75, brume: 0xc08a7a, expo: 1.51, nuit: 0.65 },
  { h: 1, hauteur: 42, azimut: 62, soleil: 0x8fb0ea, force: 1.15, zenith: 0x0f1c3e, horizon: 0x2c4270, sol: 0x181c28, ambiante: 0.6, brume: 0x22335a, expo: 1.85, nuit: 1 },
];

const METEO: Record<WeatherKind, { soleil: number; gris: number; brume: number }> = {
  eclaircie: { soleil: 1, gris: 0, brume: 1 },
  vent: { soleil: 0.95, gris: 0.1, brume: 0.8 },
  pluie: { soleil: 0.42, gris: 0.7, brume: 1.7 },
  brume: { soleil: 0.55, gris: 0.55, brume: 3 },
  givre: { soleil: 0.85, gris: 0.35, brume: 1.3 },
};

export class Ambiance {
  readonly soleil = new THREE.DirectionalLight(0xffffff, 4);
  readonly ciel = new THREE.HemisphereLight(0xffffff, 0x444422, 1);
  readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  heure = 0.3;
  meteo: WeatherKind = 'eclaircie';
  exposition = 1;
  nuit = 0;
  /** distance couverte par les ombres */
  portee = 26;

  private readonly pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private clefEnv = '';
  private readonly sceneCiel = new THREE.Scene();
  private readonly dir = new THREE.Vector3();

  constructor(
    rendu: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    tailleOmbre: number,
  ) {
    this.pmrem = new THREE.PMREMGenerator(rendu);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
        uniforms: { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sol: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, cs: { value: new THREE.Color() }, uT: communs.uT, nuit: { value: 0 }, gris: { value: 0 } },
        vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }`,
        fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 zen,hor,sol,sun,cs; uniform float uT,nuit,gris;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+17.; a*=.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=d.y; vec3 c=mix(hor,zen,pow(clamp(y,0.,1.),.55)); c=mix(c,mix(hor,sol,.12)*.92,smoothstep(0.,-.16,y));
          float s=max(dot(d,sun),0.); c+=cs*(pow(s,900.)*18.+pow(s,24.)*.35+pow(s,5.)*.14);
          if(y>.02){ vec2 p=d.xz/(y+.16)*1.3+uT*.006; float f=fbm(p); float k=smoothstep(.52-gris*.3,.86-gris*.3,f)*smoothstep(.02,.2,y); float e=fbm(p+sun.xz*.18); vec3 nu=mix(hor*1.15+cs*.12,zen*.6+hor*.25,smoothstep(.35,.8,e)); c=mix(c,nu,k*.85);
            vec2 g=d.xz/(1.+y)*90.; float et=step(.985,h(floor(g)))*smoothstep(.5,.05,length(fract(g)-.5)); c+=et*nuit*(1.-k)*.9; }
          gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -100;
    const s = this.soleil;
    s.castShadow = true;
    s.shadow.mapSize.set(tailleOmbre, tailleOmbre);
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.035;
    s.shadow.radius = 2.2;
    scene.add(s, s.target, this.ciel, this.dome);
  }

  /** Recalcule la lumière ; à appeler quand l'heure ou le temps changent. */
  appliquer(): void {
    const h = THREE.MathUtils.clamp(this.heure, 0, 1);
    let i = 0;
    while (i < CLEFS.length - 2 && h > CLEFS[i + 1]!.h) i++;
    const a = CLEFS[i]!;
    const b = CLEFS[i + 1]!;
    const t = THREE.MathUtils.smoothstep((h - a.h) / (b.h - a.h), 0, 1);
    const m = (x: number, y: number): number => x + (y - x) * t;
    const col = (x: number, y: number): THREE.Color => new THREE.Color(x).lerp(new THREE.Color(y), t);
    const w = METEO[this.meteo];
    const gris = (c: THREE.Color): THREE.Color => {
      const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      return c.lerp(new THREE.Color(l * 0.82, l * 0.86, l * 0.92), w.gris);
    };
    /* La nuit, le soleil devient la lune : on passe par une lumière nulle. */
    const lune = h > 0.86 ? Math.abs(t - 0.5) * 2 : 1;
    const H = (h > 0.86 && t < 0.5 ? a.hauteur : h > 0.86 ? b.hauteur : m(a.hauteur, b.hauteur)) * (Math.PI / 180);
    const A = m(a.azimut, b.azimut) * (Math.PI / 180);
    /* la lumière vient toujours du côté du spectateur, de biais : les façades restent lisibles */
    this.dir.set(Math.sin(A) * Math.cos(H), Math.sin(H), Math.cos(A) * Math.cos(H) * 0.62 + 0.12).normalize();
    this.soleil.color.copy(col(a.soleil, b.soleil));
    this.soleil.intensity = m(a.force, b.force) * w.soleil * lune;
    const zen = gris(col(a.zenith, b.zenith));
    const hor = gris(col(a.horizon, b.horizon));
    const sol = col(a.sol, b.sol);
    const amb = m(a.ambiante, b.ambiante);
    this.ciel.color.copy(zen).lerp(hor, 0.45);
    this.ciel.groundColor.copy(sol);
    this.ciel.intensity = 1.05 * amb;
    this.nuit = m(a.nuit, b.nuit);
    this.exposition = m(a.expo, b.expo);
    const u = this.dome.material.uniforms;
    u['zen']!.value.copy(zen);
    u['hor']!.value.copy(hor);
    u['sol']!.value.copy(sol);
    u['sun']!.value.copy(this.dir);
    u['cs']!.value.copy(this.soleil.color).multiplyScalar(this.soleil.intensity / 5);
    u['nuit']!.value = this.nuit;
    u['gris']!.value = w.gris;
    communs.uBrumeAir.value.copy(gris(col(a.brume, b.brume)));
    communs.uAirDensite.value = w.brume;
    communs.uSoleilDir.value.copy(this.dir);
    communs.uSoleilCol.value.copy(this.soleil.color).multiplyScalar(this.soleil.intensity);
    communs.uNuit.value = this.nuit;
    communs.uGivre.value = this.meteo === 'givre' ? 1 : 0;
    communs.uMouille.value = this.meteo === 'pluie' ? 1 : 0;
    communs.uVent.value = this.meteo === 'vent' ? 2.3 : 1;
    const clef = `${Math.round(h * 24)}${this.meteo}`;
    if (clef !== this.clefEnv) {
      this.clefEnv = clef;
      this.sceneCiel.add(this.dome);
      const avant = u['cs']!.value.clone();
      u['cs']!.value.multiplyScalar(0.25);
      const env = this.pmrem.fromScene(this.sceneCiel, 0.02, 0.1, 200);
      u['cs']!.value.copy(avant);
      this.scene.add(this.dome);
      this.scene.environment = env.texture;
      this.scene.environmentIntensity = 0.8;
      this.env?.dispose();
      this.env = env;
    }
  }

  /** Cale la carte d'ombres sur la zone regardée, au texel près pour éviter tout scintillement. */
  suivre(centre: THREE.Vector3): void {
    const c = this.soleil.shadow.camera;
    const p = this.portee;
    if (c.right !== p) {
      c.left = -p;
      c.right = p;
      c.top = p;
      c.bottom = -p;
      c.near = 1;
      c.far = 160;
      c.updateProjectionMatrix();
    }
    const pas = (2 * p) / this.soleil.shadow.mapSize.x;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.dir);
    const inv = q.clone().invert();
    const l = centre.clone().applyQuaternion(inv);
    l.x = Math.round(l.x / pas) * pas;
    l.y = Math.round(l.y / pas) * pas;
    l.applyQuaternion(q);
    this.soleil.target.position.copy(l);
    this.soleil.position.copy(l).addScaledVector(this.dir, 80);
    this.soleil.target.updateMatrixWorld();
  }

  liberer(): void {
    this.env?.dispose();
    this.pmrem.dispose();
    this.soleil.shadow.map?.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}
