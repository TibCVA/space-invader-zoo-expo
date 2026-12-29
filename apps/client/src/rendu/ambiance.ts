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
  /** vivacité des couleurs à cette heure */
  sature: number;
}

/** Ce qu'un pays change à la lumière de l'heure : des facteurs, 1 partout ne change rien. */
export interface LumierePays {
  soleil: [number, number, number];
  ciel: [number, number, number];
  ambiante: number;
  expo: number;
  sature: number;
  /** teinte des ombres et des lumières à l'étalonnage */
  ombres: [number, number, number];
  lumieres: [number, number, number];
}

const CLEFS: Clef[] = [
  { h: 0, hauteur: 15, azimut: -72, soleil: 0xffb988, force: 4.6, zenith: 0x4a6c9c, horizon: 0xe9c3a4, sol: 0x4a4436, ambiante: 0.62, brume: 0xd6b9a4, expo: 1.3, nuit: 0.3, sature: 0.98 },
  { h: 0.18, hauteur: 33, azimut: -52, soleil: 0xffe0b8, force: 5.8, zenith: 0x3f70b4, horizon: 0xc6d8e8, sol: 0x4c4a32, ambiante: 0.66, brume: 0xb4c8d8, expo: 1.14, nuit: 0, sature: 1.04 },
  { h: 0.45, hauteur: 50, azimut: -44, soleil: 0xfff1dc, force: 6, zenith: 0x3569b4, horizon: 0xbcd3e6, sol: 0x504e33, ambiante: 0.7, brume: 0xaac4da, expo: 1.08, nuit: 0, sature: 1.04 },
  { h: 0.72, hauteur: 28, azimut: 44, soleil: 0xffd6a6, force: 5.8, zenith: 0x436fae, horizon: 0xdccdb8, sol: 0x4a4636, ambiante: 0.72, brume: 0xc6bfb4, expo: 1.18, nuit: 0.08, sature: 1.02 },
  { h: 0.86, hauteur: 18, azimut: 60, soleil: 0xffcdae, force: 5, zenith: 0x5877b8, horizon: 0xccb4bc, sol: 0x474a56, ambiante: 1.15, brume: 0xa79eae, expo: 1.62, nuit: 0.55, sature: 0.95 },
  { h: 1, hauteur: 44, azimut: 50, soleil: 0xc3d4f2, force: 2.9, zenith: 0x263753, horizon: 0x5b7090, sol: 0x2c333d, ambiante: 1, brume: 0x51647f, expo: 1.95, nuit: 1, sature: 0.92 },
];

/**
 * Sous terre il n'est jamais d'heure : une clarté froide tombe des fissures de la voûte, les lanternes et la lave font
 * le reste. Il y fait sombre pour l'œil, jamais pour le joueur : tout s'y lit comme en plein jour.
 */
const ANTRE: Clef = { h: 0, hauteur: 56, azimut: -40, soleil: 0xd9e2f5, force: 2.5, zenith: 0x3c4f7a, horizon: 0x68779a, sol: 0x4a4038, ambiante: 0.92, brume: 0x26324a, expo: 1.32, nuit: 0.85, sature: 1.08 };

/** Aucun temps ne voile la carte : l'air du lointain (`brume`) reste à peu près celui d'un beau jour. */
const METEO: Record<WeatherKind, { soleil: number; gris: number; brume: number }> = {
  eclaircie: { soleil: 1, gris: 0, brume: 1 },
  vent: { soleil: 0.95, gris: 0.1, brume: 0.8 },
  pluie: { soleil: 0.58, gris: 0.5, brume: 1.05 },
  givre: { soleil: 0.85, gris: 0.35, brume: 1 },
};

/** Les passes de filtrage du ciel, telles que Three les enchaîne (version figée dans package.json). */
interface Filtre {
  _allocateTarget?: () => THREE.WebGLRenderTarget;
  _cubeMapGenerator?: { render?: (vers: THREE.WebGLRenderTarget, rang: number, m: THREE.ShaderMaterial) => void };
}

/** Un ciel vide n'éclaire rien, et toujours de la même façon : les cités peintes partagent le leur. */
let vide: THREE.WebGLRenderTarget | null = null;

export class Ambiance {
  readonly soleil = new THREE.DirectionalLight(0xffffff, 4);
  readonly ciel = new THREE.HemisphereLight(0xffffff, 0x444422, 1);
  readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  heure = 0.3;
  meteo: WeatherKind = 'eclaircie';
  exposition = 1;
  nuit = 0;
  sature = 1;
  /** distance couverte par les ombres */
  portee = 26;
  /** sous terre : ni heure, ni nuages, ni étoiles */
  antre = false;
  /** le pays que l'on regarde ; aucun : la lumière de l'heure, telle quelle */
  pays: LumierePays | null = null;
  /** le zénith, l'horizon et le soleil de l'heure, avant qu'un pays n'y touche : le ciel que les matières reflètent partout */
  private readonly cielNu = [new THREE.Color(), new THREE.Color(), new THREE.Color()] as const;

  private readonly pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private clefEnv = '';
  private clefVoulue = '';
  /** ce qu'il reste à filtrer du nouveau ciel, une part par image */
  private passes: (() => void)[] = [];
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
        uniforms: { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sol: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, cs: { value: new THREE.Color() }, uT: communs.uT, nuit: { value: 0 }, gris: { value: 0 }, voute: { value: 0 } },
        vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }`,
        fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 zen,hor,sol,sun,cs; uniform float uT,nuit,gris,voute;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+17.; a*=.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=d.y; vec3 c=mix(hor,zen,pow(clamp(y,0.,1.),.55)); c=mix(c,mix(hor,sol,.12)*.92,smoothstep(0.,-.16,y));
          float s=max(dot(d,sun),0.); c+=cs*(pow(s,900.)*18.+pow(s,24.)*.35+pow(s,5.)*.14);
          if(y>.02){ vec2 p=d.xz/(y+.16)*1.3+uT*.006; float f=fbm(p); float k=smoothstep(.52-gris*.3,.86-gris*.3,f)*smoothstep(.02,.2,y); float e=fbm(p+sun.xz*.18); vec3 nu=mix(hor*1.15+cs*.12,zen*.6+hor*.25,smoothstep(.35,.8,e)); c=mix(c,nu,k*.85);
            /* des étoiles de un à trois pixels, toutes différentes : plus grosses, elles flottent comme des boules */
            vec2 g=d.xz/(1.+y)*150.,i=floor(g); float r=.1+.16*h(i+3.); float et=step(.982,h(i))*smoothstep(r,r*.3,length(fract(g)-.3-.4*vec2(h(i+7.),h(i+11.)))); c+=et*nuit*(1.-k)*(.35+r*3.); }
          /* sous terre, une voûte de pierre et ce qui en pend */
          if(voute>.5){ float az=atan(d.x,-d.z); vec2 p=d.xz/(abs(y)+.3); c=mix(hor*.5,zen*.16,smoothstep(0.,.75,y))*(.45+1.1*fbm(p*4.+fbm(p*9.)*1.6));
            for(int k=0;k<3;k++){ float q=float(k),a=az*(5.+q*4.)+q*2.7,i=floor(a),l=h(vec2(i,q)),f=abs(fract(a)-.5)*2.; float bout=.62-q*.1-l*l*.42+f*f*(.2+l*.3)+f*.05; float m=smoothstep(-.006,.006,y-bout); c=mix(c,hor*(.42-.13*q)*(.5+.7*n(vec2(a*7.,y*16.)))*(1.15-f*.7),m); } }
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

  /** Recalcule la lumière ; à appeler quand l'heure ou le temps changent. `net` : tout de suite, reflets compris. */
  appliquer(net = false): void {
    const h = THREE.MathUtils.clamp(this.heure, 0, 1);
    let i = 0;
    while (i < CLEFS.length - 2 && h > CLEFS[i + 1]!.h) i++;
    const { antre } = this;
    const a = antre ? ANTRE : CLEFS[i]!;
    const b = antre ? ANTRE : CLEFS[i + 1]!;
    const t = antre ? 0 : THREE.MathUtils.smoothstep((h - a.h) / (b.h - a.h), 0, 1);
    const m = (x: number, y: number): number => x + (y - x) * t;
    const col = (x: number, y: number): THREE.Color => new THREE.Color(x).lerp(new THREE.Color(y), t);
    /* une partie commencée avant le retrait de la brume s'ouvre par temps clair */
    const w = METEO[this.meteo] ?? METEO.eclaircie;
    const gris = (c: THREE.Color): THREE.Color => {
      const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      return c.lerp(new THREE.Color(l * 0.82, l * 0.86, l * 0.92), w.gris);
    };
    /* La nuit, le soleil devient la lune : la lumière baisse un peu, sans jamais s'éteindre. */
    const lune = h > 0.86 && !antre ? 0.62 + Math.abs(t - 0.5) * 0.76 : 1;
    const H = m(a.hauteur, b.hauteur) * (Math.PI / 180);
    const A = m(a.azimut, b.azimut) * (Math.PI / 180);
    /* la lumière vient toujours du côté du spectateur, de biais : les façades restent lisibles */
    this.dir.set(Math.sin(A) * Math.cos(H), Math.sin(H), Math.cos(A) * Math.cos(H) * 0.62 + 0.12).normalize();
    this.soleil.color.copy(col(a.soleil, b.soleil));
    this.soleil.intensity = m(a.force, b.force) * w.soleil * lune;
    const zen = gris(col(a.zenith, b.zenith));
    const hor = gris(col(a.horizon, b.horizon));
    const sol = col(a.sol, b.sol);
    const amb = m(a.ambiante, b.ambiante);
    this.cielNu[0].copy(zen);
    this.cielNu[1].copy(hor);
    this.cielNu[2].copy(this.soleil.color).multiplyScalar(this.soleil.intensity / 20);
    const { pays } = this;
    if (pays) {
      const [r, v, bl] = pays.soleil;
      this.soleil.color.setRGB(this.soleil.color.r * r, this.soleil.color.g * v, this.soleil.color.b * bl);
      for (const c of [zen, hor]) c.setRGB(c.r * pays.ciel[0], c.g * pays.ciel[1], c.b * pays.ciel[2]);
    }
    this.ciel.color.copy(zen).lerp(hor, 0.45);
    this.ciel.groundColor.copy(sol);
    this.ciel.intensity = 1.05 * amb * (pays?.ambiante ?? 1);
    this.nuit = m(a.nuit, b.nuit);
    this.exposition = m(a.expo, b.expo) * (pays?.expo ?? 1);
    this.sature = m(a.sature, b.sature) * (1 - w.gris * 0.12) * (pays?.sature ?? 1);
    const u = this.dome.material.uniforms;
    u['zen']!.value.copy(zen);
    u['hor']!.value.copy(hor);
    u['sol']!.value.copy(sol);
    u['sun']!.value.copy(this.dir);
    u['cs']!.value.copy(this.soleil.color).multiplyScalar(this.soleil.intensity / 5);
    u['nuit']!.value = antre ? 0 : this.nuit;
    u['voute']!.value = antre ? 1 : 0;
    /* la voûte n'a pas de nuages */
    u['gris']!.value = antre ? -2 : w.gris;
    communs.uBrumeAir.value.copy(gris(col(a.brume, b.brume)));
    communs.uAirDensite.value = w.brume;
    communs.uSoleilDir.value.copy(this.dir);
    communs.uSoleilCol.value.copy(this.soleil.color).multiplyScalar(this.soleil.intensity);
    communs.uNuit.value = this.nuit;
    communs.uNuages.value = antre ? 0 : 0.5 * (1 - w.gris) * (1 - this.nuit * 0.5);
    communs.uGivre.value = this.meteo === 'givre' ? 1 : 0;
    communs.uMouille.value = this.meteo === 'pluie' ? 1 : 0;
    communs.uVent.value = antre ? 0.35 : this.meteo === 'vent' ? 2.3 : 1;
    this.clefVoulue = antre ? 'antre' : `${Math.round(h * 24)}${this.meteo}`;
    if (net || !this.scene.environment) while (this.tisser());
  }

  /** Une part du ciel à filtrer, s'il en reste : à appeler à chaque image tant que l'heure peut changer. */
  tisser(): boolean {
    const passe = this.passes.shift();
    if (passe) passe();
    else if (this.clefVoulue !== this.clefEnv) {
      this.clefEnv = this.clefVoulue;
      this.refleter();
    } else return false;
    return true;
  }

  /**
   * Le ciel tel que les matières le reflètent. Le premier est filtré d'un bloc ; les suivants, qui
   * viennent en pleine marche, se tissent dans le même tableau en quelques images : aucune ne trébuche.
   */
  private refleter(): void {
    if (!this.dome.visible) {
      vide ??= this.pmrem.fromScene(new THREE.Scene(), 0.02, 0.1, 200);
      this.scene.environment = vide.texture;
      this.scene.environmentIntensity = 0.8;
      return;
    }
    const teintes = (['zen', 'hor', 'cs'] as const).map((k) => this.dome.material.uniforms[k]!);
    const avant = teintes.map((u) => u.value as THREE.Color);
    teintes.forEach((u, i) => (u.value = this.cielNu[i]));
    this.sceneCiel.add(this.dome);
    const filtre = this.pmrem as unknown as Filtre;
    const cube = filtre._cubeMapGenerator;
    const { env } = this;
    const passes: (() => void)[] = [];
    if (env && cube?.render) {
      filtre._allocateTarget = () => env;
      const peindre = cube.render;
      cube.render = (vers, rang, m) => {
        const valeurs = Object.entries(m.uniforms).map(([k, u]) => [k, u.value] as const);
        passes.push(() => {
          for (const [k, v] of valeurs) m.uniforms[k]!.value = v;
          peindre.call(cube, vers, rang, m);
        });
      };
      try {
        this.pmrem.fromScene(this.sceneCiel, 0.02, 0.1, 200);
      } finally {
        delete filtre._allocateTarget;
        delete cube.render;
      }
      /* l'adoucissement passe par le premier étage du tableau : il ne se montre pas en cours de route */
      this.passes = [() => passes.slice(0, 3).forEach((f) => f()), ...passes.slice(3)];
    } else {
      this.env = this.pmrem.fromScene(this.sceneCiel, 0.02, 0.1, 200);
      env?.dispose();
    }
    teintes.forEach((u, i) => (u.value = avant[i]));
    this.scene.add(this.dome);
    this.scene.environment = this.env!.texture;
    this.scene.environmentIntensity = 0.8;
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
