/** Un ouvrage de la cité : sa peinture en relief, posée au sol avec son ombre et ses fanions. */
import * as THREE from 'three';
import type { BuildingId } from '@auvergne/engine';
import { communs } from '../rendu/communs.js';
import { charger } from '../rendu/modeles.js';
import { HAUT, PLONGEE } from './camera.js';
import { GLSL_CIEL, type Lumiere } from './diorama.js';

/** pied du dessin, en part de la hauteur de l'image */
const PIED = 0.035;

interface Silhouette {
  /** opacité, 64 × 64, première ligne en haut */
  a: Uint8Array;
  haut: number;
  gauche: number;
  droite: number;
  /** proportions de l'image, plus grand côté à 1 */
  l: number;
  h: number;
  /** ombre de contact : elle épouse le bord avant du dessin, en pente ou non */
  ombre: THREE.DataTexture;
}
const silhouettes = new WeakMap<THREE.Texture, Silhouette>();
function silhouette(t: THREE.Texture): Silhouette {
  let s = silhouettes.get(t);
  if (s) return s;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(t.image as HTMLImageElement, 0, 0, 64, 64);
  const px = x.getImageData(0, 0, 64, 64).data;
  const a = new Uint8Array(4096);
  let [haut, gauche, droite] = [63, 63, 0];
  for (let i = 0; i < 4096; i++) {
    a[i] = px[i * 4 + 3]!;
    if (a[i]! < 120) continue;
    haut = Math.min(haut, i >> 6);
    gauche = Math.min(gauche, i & 63);
    droite = Math.max(droite, i & 63);
  }
  const im = t.image as HTMLImageElement;
  const cote = Math.max(im.width, im.height);
  s = { a, haut: haut / 64, gauche: gauche / 64, droite: (droite + 1) / 64, l: im.width / cote, h: im.height / cote, ombre: contact(a) };
  silhouettes.set(t, s);
  return s;
}

/** Côté de l'ombre, en images : elle déborde d'un quart tout autour. */
const MARGE = 1.5;
function contact(a: Uint8Array): THREE.DataTexture {
  const N = 96;
  let v = new Float32Array(N * N);
  for (let c = 0; c < 64; c++) {
    let j = 63;
    while (j >= 0 && a[j * 64 + c]! < 120) j--;
    if (j < 42) continue; // plus haut que le tiers du bas : une branche ou un toit
    for (let k = j - 9; k <= j + 1; k++) v[(k + 16) * N + c + 16] = 1;
  }
  for (const r of [3, 3, 2])
    for (const pas of [1, N]) {
      const w = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) {
        let m = 0;
        for (let d = -r; d <= r; d++) m += v[i + d * pas] ?? 0;
        w[i] = m / (2 * r + 1);
      }
      v = w;
    }
  const px = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) px[(N - 1 - j) * N + i] = Math.min(255, v[j * N + i]! * 330);
  const t = new THREE.DataTexture(px, N, N, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const plan = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** Toits d'ardoise des ouvrages de défense : pointe, demi-largeur et bas de pente, en parts du dessin, y vers le bas. L'Ermitage les couvre de cuivre verdi. */
const TOITS: Record<string, [number, number, number, number][]> = {
  tours: [[0.187, 0.3, 0.15, 0.51], [0.748, 0.38, 0.145, 0.6]],
  'tour-3': [[0.49, 0.01, 0.42, 0.36], [0.79, 0.15, 0.12, 0.32]],
  'donjon-citadelle': [[0.52, 0.01, 0.5, 0.37]],
  'donjon-chateau': [[0.51, 0.14, 0.42, 0.48], [0.11, 0.58, 0.14, 0.76], [0.8, 0.7, 0.24, 1]],
};

export interface Pose {
  /** plus grand côté du dessin, dans le monde */
  large: number;
  lumiere: Lumiere;
  pied: THREE.Vector2;
  rang: number;
  opacite?: number;
  /** couleur du cuivre dont le clan couvre les toits d'ardoise */
  cuivre?: readonly [number, number, number];
  /** ce que la peinture gagne en clarté : les ouvrages communs, peints pour le plein jour, s'éteindraient dans une grotte */
  clair?: number;
}

export class Ouvrage {
  readonly groupe = new THREE.Group();
  naissance = 0;
  protected survol = 0;
  allume = false;
  protected readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  protected readonly u: Record<string, THREE.IUniform>;
  protected readonly forme: Silhouette;
  /** son ombre au sol ; celles de l'enceinte se fondent ensemble (`ombres.ts`) */
  readonly portee: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;

  /** largeur dans le monde */
  readonly large: number;

  protected constructor(
    /** une tour garde sa place quand la défense monte d'un cran : elle change de nom sans être rebâtie */
    public id: BuildingId,
    readonly dessin: string,
    geo: THREE.BufferGeometry,
    map: THREE.Texture,
    relief: THREE.Texture | undefined,
    { large, lumiere, pied, rang, opacite = 1, cuivre, clair = 1 }: Pose,
  ) {
    this.large = large;
    this.forme = silhouette(map);
    this.u = { ...(lumiere as unknown as Record<string, THREE.IUniform>), map: { value: map }, uRelief: { value: relief ?? null }, uBosse: { value: relief ? 0.24 : 0 }, uPied: { value: pied }, uSurvol: { value: 0 }, uBati: { value: 1 }, uOpacite: { value: opacite }, uNuit: communs.uNuit, uEau: { value: 0 }, uBande: { value: 0 }, uToits: { value: Array.from({ length: 3 }, (_, i) => new THREE.Vector4(...((cuivre ? TOITS[dessin]?.[i] : undefined) ?? [0, 0, 0, 0]))) }, uCuivre: { value: new THREE.Vector3(...(cuivre ?? [1, 1, 1])) }, /* les dessins des Fades arrivent sans ombre peinte : leur eau et leurs violets restent */ uNet: { value: /fades/.test(dessin) ? 1 : 0 }, uClair: { value: clair } };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: opacite >= 1,
      uniforms: this.u,
      vertexShader: /* glsl */ `varying vec2 vToile; varying float vFace; uniform sampler2D uRelief; uniform float uBosse; void main(){ vToile=uv; vFace=normal.x; vec2 r=texture2D(uRelief,uv).rg; vec3 p=position+vec3(0.,${Math.sin(PLONGEE).toFixed(4)},${Math.cos(PLONGEE).toFixed(4)})*(r.r-.5)*uBosse*smoothstep(0.,.5,r.g); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vToile; varying float vFace; uniform sampler2D map,uRelief; uniform vec2 uPied; uniform float uSurvol,uBati,uOpacite,uNuit,uEau,uBande,uNet,uClair; uniform vec3 uCuivre; uniform vec4 uToits[3]; ${GLSL_CIEL}
        void main(){ vec2 p=vToile; vec4 t=texture2D(map,p);
          /* bannières peintes : le rouge vif flotte */
          float dr=smoothstep(.12,.3,t.r-max(t.g,t.b)*1.7)*smoothstep(.45,.75,p.y); if(dr>.01) t=mix(t,texture2D(map,p+vec2(sin(uT*3.4+p.x*46.)*.0016,sin(uT*4.1+p.x*60.)*.0042)),dr);
          vec2 r=texture2D(uRelief,p).rg; float w=fwidth(t.a)*.7+.02; float a=smoothstep(.5-w,.5+w,t.a);
          float ras=1.-smoothstep(.03,.24,p.y); a*=mix(1.,smoothstep(.03,.34,r.g+(bruit(p*46.)-.5)*.16),ras*(1.-uBande)); a*=mix(1.,smoothstep(-.02,.03,p.y-bruit(vec2(p.x*31.+uPied.x*90.,p.y*9.))*.1),uBande);
          float front=uBati*1.12-.06; float g=p.y+(bruit(p*24.)-.5)*.09; bool bois=uBati<1.&&g>front;
          vec3 c=t.rgb/max(t.a,.75); a*=1.-smoothstep(.012,.05,c.b-1.25*max(c.r,c.g))*smoothstep(.55,.4,p.y)*(1.-uNet);
          /* l'ardoise tourne au cuivre du clan */
          for(int i=0;i<3;i++){ vec4 q=uToits[i]; if(q.z<=0.) break; float v=(1.-p.y-q.y)/(q.w-q.y); float k=smoothstep(-.03,.03,v)*smoothstep(1.,.92,v)*smoothstep(1.,.88,abs(p.x-q.x)/(q.z*(.16+.84*v))); float y=dot(c,vec3(.3,.59,.11)); c=mix(c,uCuivre*y*1.15,k*smoothstep(-.42,-.1,(c.b-c.r)/max(y,.06))); }
          /* le mur enjambe la rivière : des arches basses, l'eau sombre dessous */
          if(uEau>0.){ vec2 q=vec2((fract(p.x*2.)-.5)*1.5,p.y/.46); float d=length(q)-.62; if(d<0.){ gl_FragColor=vec4(vec3(.012,.02,.026),uBati*uOpacite*mix(.35,.86,smoothstep(.1,.42,p.y))); return; } c*=mix(.45,1.,smoothstep(0.,.1,d)); a=max(a,step(p.y,.2)*smoothstep(.3,.02,d)); }
          /* l'échafaudage se dresse d'abord, la pierre le rattrape */
          if(bois){ vec2 e=p*vec2(9.,8.)+.5; vec2 f=abs(fract(e)-.5); float d=min(min(f.x,f.y*.9),mod(floor(e.x)+floor(e.y),2.)<.5?abs(fract(e.x)-fract(e.y))*.75:1.); if(d>.075||a<.5||p.y>uBati*5.) discard;
            gl_FragColor=vec4(mix(vec3(.3,.19,.1),vec3(.62,.44,.25),smoothstep(.07,.0,d))*uTeinte*(1.+smoothstep(.16,0.,g-front)*2.2),uOpacite); return; }
          if(a<.02) discard; c*=mix(.5,1.,smoothstep(0.,.3,r.g)); 
          vec2 e=vec2(1./150.,0.); vec2 d=vec2(texture2D(uRelief,p+e.xy).r-texture2D(uRelief,p-e.xy).r,texture2D(uRelief,p+e.yx).r-texture2D(uRelief,p-e.yx).r); vec3 n=normalize(vec3(-clamp(d,-.2,.2)*3.4,1.));
          float jour=dot(n,uJour); float l=dot(c,vec3(.3,.59,.11));
          vec3 o=mix(vec3(l),c,.94)*uTeinte*uClair*(.8+.42*jour);
          o*=1.+.24*vFace*uJour.x; o*=ombreNuage(uPied); o*=mix(.66,1.,smoothstep(0.,.2,p.y));
          float ch=smoothstep(.45,.8,c.r)*smoothstep(.3,.5,c.r-c.b)*smoothstep(.31,.43,1.-c.g/max(c.r,.01)); float ve=smoothstep(.12,.4,min(c.g,c.b)-c.r); float vac=.85+.3*bruit(vec2(uT*4.+p.x*9.,p.y*9.+uPied.x*50.));
          o+=c*vec3(1.,.72,.42)*ch*vac*(.08+uFeux*1.9)+c*ve*(.15+uFeux*1.1)*(.8+.3*sin(uT*1.7+p.y*14.));
          o=mix(o,uAir,.05); o*=mix(vec3(1.),vec3(.62,.7,.92),uNuit*.7);
          float bo=1.-smoothstep(.02,.3,r.g); o=o*(1.+uSurvol*.28)+vec3(1.,.74,.3)*bo*uSurvol*.7;
          if(uBati<1.) o+=vec3(1.,.62,.2)*smoothstep(.07,0.,front-g)*2.6;
          if(uOpacite<1.) o=mix(o,vec3(1.,.82,.45),.22+bo*.6);
          gl_FragColor=vec4(o,a*uOpacite); }`,
    });
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.scale.setScalar(large);
    this.mesh.renderOrder = 10 + rang;
    this.groupe.add(this.mesh);
    if (opacite >= 1) this.groupe.add((this.portee = this.ombre(lumiere, rang)));
  }

  static async dresser(id: BuildingId, dessin: string, o: Pose): Promise<Ouvrage> {
    const m = await charger(dessin, { horsCarte: true });
    return new Ouvrage(id, dessin, m.geometrie, m.matiere.map!, m.relief, o);
  }

  /** Assise et ombre portée, à l'opposé du soleil. */
  protected ombre(lumiere: Lumiere, rang: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const f = this.forme;
    const m = new THREE.Mesh(
      plan,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uJour: lumiere.uJour, uForme: { value: f.ombre } } as unknown as Record<string, THREE.IUniform>,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p; }',
        /* un liseré serré sous les murs, et l'ombre plus douce que le soleil allonge */
        fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D uForme; uniform vec3 uJour; void main(){ float a=texture2D(uForme,vUv).r*.8; float b=0.; for(int i=1;i<5;i++) b=max(b,texture2D(uForme,vUv+vec2(uJour.x*.028,.006)*float(i)).r*(.56-.09*float(i))); gl_FragColor=vec4(vec3(.012,.014,.022),max(a,b)); }`,
      }),
    );
    m.rotation.x = -PLONGEE;
    m.scale.set(f.l * this.large * MARGE, f.h * this.large * MARGE, 1);
    /* la toile du bâtiment est centrée à 0,47 de sa hauteur ; l'ombre lui est coplanaire */
    m.position.set(0, f.h * 0.47 * this.large, 0).addScaledVector(HAUT, -0.5 * f.h * this.large * MARGE);
    m.renderOrder = 10 + rang - 0.0004;
    return m;
  }

  set bati(k: number) {
    this.u['uBati']!.value = k;
  }
  set opacite(k: number) {
    this.u['uOpacite']!.value = k;
  }

  /** Un point au pied de l'ouvrage, de -0,5 à 0,5 d'un bout à l'autre. */
  pied(k: number): THREE.Vector3 {
    return this.groupe.position.clone().setX(this.groupe.position.x + k * this.large);
  }

  /** Un point du dessin, dans le monde : `u, v` en parts de l'image, y vers le bas. */
  point(u: number, v: number): THREE.Vector3 {
    return this.mesh.localToWorld(new THREE.Vector3((u - 0.5) * this.forme.l, 0, 0)).addScaledVector(HAUT, (1 - PIED - v) * this.forme.h * this.large);
  }

  /** Sommet du dessin, dans le monde : là se pose l'étiquette. */
  sommet(marge = 0): THREE.Vector3 {
    return this.point((this.forme.gauche + this.forme.droite) / 2, this.forme.haut - marge);
  }

  /** Le rayon touche-t-il le dessin, et non le vide autour ? */
  touche(ray: THREE.Ray): boolean {
    const n = new THREE.Vector3(0, Math.sin(PLONGEE), Math.cos(PLONGEE));
    const o = this.groupe.position;
    const q = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), new THREE.Vector3());
    if (!q) return false;
    q.sub(o);
    const u = q.x / this.large / this.forme.l + 0.5;
    const v = q.dot(new THREE.Vector3(0, Math.cos(PLONGEE), -Math.sin(PLONGEE))) / this.large / this.forme.h + PIED;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    const [i, j] = [Math.floor(u * 64), Math.floor((1 - v) * 64)];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((this.forme.a[Math.min(63, Math.max(0, j + b)) * 64 + Math.min(63, Math.max(0, i + a))] ?? 0) > 110) return true;
    return false;
  }

  animer(dt: number): void {
    this.survol += ((this.allume ? 1 : 0) - this.survol) * Math.min(1, dt * 10);
    this.u['uSurvol']!.value = this.survol;
    if (this.naissance > 0) {
      this.naissance = Math.max(0, this.naissance - dt);
      this.bati = 1 - this.naissance / DUREE_CHANTIER;
    }
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.groupe.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      (m.material as THREE.Material).dispose();
      if (m !== this.mesh && m.geometry !== plan) m.geometry.dispose();
    });
  }
}

export const DUREE_CHANTIER = 1.5;
