/**
 * Le fracas : volées de flèches, boules de feu, foudre, explosions, entailles.
 *
 * Règle d'or : on voit d'où part le coup, où il va, et quand il arrive. Tout
 * trait est annoncé par une courbe de lumière, laisse une traînée et finit par
 * un impact. Les formes sont des toiles tournées vers l'œil, peintes au bruit
 * dans le shader : rien à télécharger, une poignée d'appels de dessin.
 */
import * as THREE from 'three';
import type { CameraStrategie } from '../carte/camera.js';
import { communs } from '../rendu/communs.js';
import type { Particules } from '../rendu/particules.js';
import type { NomQualite } from '../rendu/qualite.js';
import { Blocs, Filantes } from './projections.js';

export type SonCombat =
  | 'corde' | 'sifflement' | 'fleche' | 'lancer' | 'fracas' | 'lame' | 'griffe' | 'masse' | 'impact'
  | 'flamme' | 'explosion' | 'tonnerre' | 'vague' | 'givre' | 'ronces' | 'spectre' | 'soin' | 'faveur' | 'malefice'
  | 'mort' | 'clameur' | 'pas' | 'galop' | 'ailes'
  | 'treuil' | 'catapulte' | 'impact_mur' | 'breche' | 'porte_brisee'
  | 'foyer' | 'enclume' | 'souffle' | 'pluie' | 'cloche' | 'meute' | 'terre' | 'feuillage' | 'hulotte';

/** Ce que les effets empruntent à la scène. */
export interface Theatre {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  cam: CameraStrategie;
  particules: Particules;
  sol: number;
  qualite: NomQualite;
  tween(duree: number, f: (k: number) => void, doux?: boolean): Promise<void>;
  attendre(s: number): Promise<void>;
  /** `ou` : d'où vient le bruit, pour qu'on l'entende du bon côté */
  son(s: SonCombat, volume?: number, ou?: THREE.Vector3): void;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const alea = (a: number, b: number): number => a + Math.random() * (b - a);

/** Palettes : cœur, corps, fumée. Au-delà de 1, le halo s'en empare. */
export const FEU = [0xffc44a, 0xff5a10, 0x2a211d] as const;
export const VENIN = [0xcdff52, 0x3fb81a, 0x1d2618] as const;
export const SPECTRE = [0xf4f0ff, 0x8a6cff, 0x211c30] as const;
export type Palette = readonly [number, number, number];

const BRUIT = /* glsl */ `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float bv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return bv(p)*.53+bv(p*2.1+3.7)*.29+bv(p*4.3+9.1)*.18; }`;

/** Toile face à l'œil : `uTour` la fait tourner dans l'image, `uAvance` la rapproche pour ne pas trancher dans le sol. */
const FACE = /* glsl */ `uniform float uTour,uAvance; uniform vec2 uCadre; varying vec2 v; void main(){ v=uv*2.-1.; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); float a=cos(uTour),b=sin(uTour); c.xy+=mat2(a,b,-b,a)*(position.xy*uCadre); c.xyz*=1.-uAvance/max(.1,length(c.xyz)); gl_Position=projectionMatrix*c; }`;
const SOL = /* glsl */ `varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const TETE = `varying vec2 v; uniform float k,g,uT; uniform vec3 c1,c2,c3; ${BRUIT}`;

const PEINTURES = {
  /** Boule de feu qui enfle, se déchire et tourne en fumée. */
  explosion: [FACE, /* glsl */ `void main(){ float d=length(v); vec2 q=v*(2.6-k*1.1)+g; float n=fb(q+vec2(fb(q*1.7+k*1.5),fb(q*1.7+7.-k*1.2))*1.5+vec2(0.,-k*1.2)); n=clamp((n-.5)*1.7+.5,0.,1.); float r=mix(.18,.98,1.-pow(1.-k,3.4)); float corps=smoothstep(r,r*.45,d*(1.25-n*.75))*smoothstep(1.,.72,d); float ch=clamp(corps*(1.55-k*1.9)+(n-.5)*1.3*(1.-k*.4),0.,1.);
    vec3 f=mix(c3*.35,c2,smoothstep(.05,.45,ch)); f=mix(f,c1,smoothstep(.5,.95,ch)); float feu=smoothstep(.12,.5,ch)*(1.-smoothstep(.45,.85,k)); float a=corps*(1.-smoothstep(.5,1.,k+(.5-n)*.3)); vec3 col=mix(c3*(.5+n*.9)*(1.-.35*v.y),f*(.5+ch*ch*.95),feu); gl_FragColor=vec4(col*a,a*(1.-feu*.12)); }`],
  /** Éclat blanc et ses rayons. */
  eclat: [FACE, /* glsl */ `void main(){ float d=length(v),t=atan(v.y,v.x); float b=bv(vec2(t*3.+g,g))*.6+bv(vec2(t*8.+g,g+4.))*.4; float r=.12+.95*b*b*b*1.9; float x=pow(max(0.,1.-d/r),1.5)*(1.-k)*(1.-k); float c=pow(max(0.,1.-d*3.),2.)*(1.-k); gl_FragColor=vec4((c2*x*1.6+c1*(x*x+c)*1.3)*smoothstep(1.,.8,d),x*.15); }`],
  /** Entaille : un croissant qui se dessine puis s'efface. `g` choisit une lame ou trois griffes. */
  entaille: [FACE, /* glsl */ `float arc(vec2 p,float e){ p.y+=.62; float d=length(p)-1.12; float t=atan(p.x,p.y); float tete=mix(-1.15,1.25,min(1.,k*2.6)); float l=smoothstep(-1.1,-.1,t)*smoothstep(1.15,.35,t); float o=step(t,tete)*smoothstep(tete-1.7,tete,t); return pow(max(0.,1.-abs(d+.03*l)/(e*l+.002)),1.6)*o; }
    void main(){ float a=g<1.?arc(v,.13):arc(v+vec2(0.,.26),.06)+arc(v,.075)+arc(v-vec2(0.,.26),.06); a*=1.-smoothstep(.45,1.,k); gl_FragColor=vec4(mix(c2,c1,min(1.,a*1.3))*a*2.4,a*.35); }`],
  /** Estoc : un trait de lumière qui traverse. */
  estoc: [FACE, /* glsl */ `void main(){ float t=v.x*.5+.5; float f=smoothstep(k*2.2-.9,k*2.2-.1,t)*step(t,k*2.6); float l=pow(max(0.,1.-abs(v.y)/(.55*t*(1.-t)*4.+.01)),2.4)*f*(1.-smoothstep(.5,1.,k)); gl_FragColor=vec4(mix(c2,c1,l)*l*2.6,l*.2); }`],
  /** Langue de feu dressée. */
  flamme: [FACE, /* glsl */ `void main(){ vec2 p=v; p.y=p.y*.5+.5; float n=fb(vec2(p.x*2.4+g,p.y*2.6-uT*2.6-g)); float vie=smoothstep(0.,.16,k)*(1.-smoothstep(.62,1.,k)); float l=(1.-p.y)*.85*vie+.02; float x=abs(p.x+(n-.5)*.7*p.y); float ch=smoothstep(l,l*.15,x)*smoothstep(1.02,.35,p.y+(n-.5)*.9+(1.-vie)*.9); vec3 f=mix(c2*.55,c2,smoothstep(.1,.5,ch)); f=mix(f,c1,smoothstep(.55,1.,ch)); gl_FragColor=vec4(f*ch*1.35,ch*.6); }`],
  /** Boule en vol : un cœur vif, une peau qui bout. */
  boule: [FACE, /* glsl */ `void main(){ float d=length(v); float n=fb(v*2.1+vec2(uT*3.1,g-uT*2.3)); float a=smoothstep(.95,.25,d*(1.35-n*.6)); vec3 f=mix(c2,c1,smoothstep(.35,.9,a*(.6+n*.7))); gl_FragColor=vec4(f*a*(.9+a*a*.9)+c2*pow(max(0.,1.-d),2.)*.5,a*.75); }`],
  /** Colonne de lumière, d'eau ou de brume, plus dense au pied. */
  colonne: [FACE, /* glsl */ `void main(){ float y=v.y*.5+.5; float n=fb(vec2(v.x*3.+g,y*3.2-uT*1.9)); float vie=smoothstep(0.,.18,k)*(1.-smoothstep(.55,1.,k)); float l=pow(max(0.,1.-abs(v.x)),1.7)*smoothstep(1.,.1,y)*smoothstep(0.,.05,y); float s=pow(max(0.,1.-abs(v.x)*2.4),3.)*smoothstep(1.,.2,y); gl_FragColor=vec4((c2*l*(.3+n*1.1)+c1*s*.7)*vie*1.05,0.); }`],
  /** Onde de choc au sol. */
  onde: [SOL, /* glsl */ `void main(){ float d=length(v); float r=(1.-pow(1.-k,2.6))*.95; float n=.7+.6*bv(vec2(atan(v.y,v.x)*5.,g)); float a=smoothstep(r-.3*n,r,d)*smoothstep(r+.04,r,d)*(1.-k)*(1.-k); gl_FragColor=vec4(c2*a*1.7,a*.2); }`],
  /** Cercle d'incantation : deux anneaux et des signes qui tournent. */
  cercle: [SOL, /* glsl */ `void main(){ float d=length(v),t=atan(v.y,v.x)/6.2832; float vie=smoothstep(0.,.2,k)*(1.-smoothstep(.65,1.,k)); float an=smoothstep(.03,0.,abs(d-.93))+smoothstep(.02,0.,abs(d-.66)); float c=fract(t*12.+k*.7); float s=step(.72,d)*step(d,.87)*step(.25,c)*step(c,.8)*step(.38,h2(vec2(floor(t*12.+k*.7),floor((d-.72)*20.)))); float f=pow(max(0.,1.-abs(d-.93)*3.4),3.)*.35; gl_FragColor=vec4(mix(c2,c1,an*.5)*(an+s*.8+f)*vie*1.05,0.); }`],
  /** Trois brins qui montent en vrille autour d'un corps : eau, cendre ou brume selon la palette. */
  vrille: [FACE, /* glsl */ `void main(){ float y=v.y*.5+.5; float vie=smoothstep(0.,.12,k)*(1.-smoothstep(.62,1.,k)); float a=0.,cl=0.; for(int i=0;i<3;i++){ float t=y*5.6-k*10.+float(i)*2.094+g; float z=cos(t)*.5+.5; float e=.045+.1*z; float b=pow(max(0.,1.-abs(v.x-sin(t)*(.8-.35*y))/e),1.5)*(.25+.75*z); a+=b; cl+=b*b*z; }
    float m=smoothstep(0.,.08,y)*smoothstep(k*2.1,k*2.1-.4,y)*smoothstep(1.,.55,y)*(.65+.5*bv(vec2(v.x*5.,y*9.-uT*5.))); a*=m*vie; gl_FragColor=vec4((c2*a*1.25+c1*cl*m*vie*.9),min(1.,a)*.4); }`],
  /** Un nuage grand comme la troupe, et l'averse qui en tombe. */
  averse: [FACE, /* glsl */ `void main(){ float y=v.y*.5+.5; float vie=smoothstep(0.,.14,k)*(1.-smoothstep(.74,1.,k)); float n=fb(vec2(v.x*2.2+g,v.y*3.4+uT*.25)); float bx=1.-pow(abs(v.x),2.6); float nu=smoothstep(.0,.35,bx-(1.-n)*.75)*smoothstep(.66,.8,y+(n-.5)*.16)*smoothstep(1.,.88,y+(1.-bx)*.1);
    vec2 q=vec2(v.x*15.+v.y*1.1,y*1.7+uT*3.1); float co=h2(vec2(floor(q.x),g)); float s=pow(max(0.,1.-abs(fract(q.x)-.5)*3.2),1.5)*smoothstep(.55,1.,fract(q.y+co*9.))*step(.22,co)*smoothstep(0.,.06,y)*smoothstep(.8,.68,y)*smoothstep(1.,.75,abs(v.x));
    vec3 c=mix(c2,c1,.6)*s*1.15+mix(c3*1.2,vec3(.78,.84,.9),smoothstep(.3,.75,n+(y-.82)*1.6))*nu*.85; gl_FragColor=vec4(c*vie,(nu*.85+s*.3)*vie); }`],
  /** Des rais de lumière qui descendent en éventail. */
  rayons: [FACE, /* glsl */ `void main(){ float y=v.y*.5+.5; float vie=smoothstep(0.,.25,k)*(1.-smoothstep(.6,1.,k)); float t=v.x/(.38+.62*(1.-y)); float n=bv(vec2(t*5.+g,uT*.35))*.6+bv(vec2(t*13.+g,uT*.5+4.))*.4; float a=smoothstep(.28,.85,n)*smoothstep(1.,.35,abs(t))*smoothstep(0.,.12,y)*smoothstep(1.,.7,y); float c=pow(max(0.,1.-abs(t)*2.2),2.)*.35; gl_FragColor=vec4((c2*a*.5+c1*(a*a*.3+c*smoothstep(0.,.1,y)*smoothstep(1.,.75,y)*.35))*vie,0.); }`],
  /** Une bulle : presque rien au milieu, un bord qui chatoie, un reflet qui la parcourt. */
  bulle: [FACE, /* glsl */ `void main(){ float d=length(v); float vie=smoothstep(0.,.2,k)*(1.-smoothstep(.72,1.,k)); float n=fb(v*2.6+vec2(g,-uT*.4)); float b=pow(smoothstep(.5,.96,d),2.4)*smoothstep(1.,.955,d); float r=pow(max(0.,1.-abs(v.y*.8+v.x*.35+1.5-k*3.)*2.6),2.)*smoothstep(.97,.8,d); float l=pow(max(0.,1.-length(v-vec2(-.42,.5))*3.2),2.); gl_FragColor=vec4((c2*b*(.2+n*.6)+c1*(b*b*n*.35+r*.16+l*.3))*vie,b*.1*vie); }`],
  /** Un oiseau de lumière, ailes ouvertes, qui plane en battant à peine. */
  oiseau: [FACE, /* glsl */ `void main(){ float x=abs(v.x); float bat=.34+.3*sin(uT*7.+g); float l=.1+x*bat*1.5-x*x*(.55+bat*.5); float ep=.2*(1.-x)*smoothstep(1.,.82,x)+.012; float pl=.82+.18*step(.5,fract(x*9.)); float a=smoothstep(ep,ep*.35,abs(v.y-l+ep*.6))*step(x,.99)*pl; float co=smoothstep(1.,.7,length(vec2(v.x*5.2,(v.y+.02)*2.7))); float te=smoothstep(1.,.75,length(vec2(v.x*6.,(v.y-.33)*6.))); float y=smoothstep(1.,.4,length(vec2((x-.055)*30.,(v.y-.35)*30.))); float vie=smoothstep(0.,.18,k)*(1.-smoothstep(.75,1.,k)); float t=max(a,max(co,te)); vec3 c=mix(c2,c1,.5+.4*co)*t*1.5; c=mix(c,vec3(.05,.05,.12),y); gl_FragColor=vec4(c*vie,t*.8*vie); }`],
  /** Brûlure, cratère ou flaque : la trace qui reste. */
  trace: [SOL, /* glsl */ `void main(){ float d=length(v)*(1.2-fb(v*3.+g)*.5); float a=smoothstep(.9,.3,d)*(1.-smoothstep(.6,1.,k)); float br=pow(1.-abs(fb(v*5.5+g*1.7)*2.-1.),9.)*smoothstep(.8,.15,d)*(1.-smoothstep(0.,.5,k))*(.7+.3*sin(uT*6.+d*20.)); gl_FragColor=vec4(c3*.12*a+mix(c2,c1,br)*br*1.1,a*.6); }`],
} as const;
type Peinture = keyof typeof PEINTURES;

const PLAN = new THREE.PlaneGeometry(2, 2);
const PLAN_SOL = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

function toile(p: Peinture): THREE.ShaderMaterial {
  const [vertexShader, corps] = PEINTURES[p];
  const auSol = vertexShader === SOL;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    ...(auSol ? { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 } : {}),
    uniforms: { uT: communs.uT, k: { value: 0 }, g: { value: 0 }, uTour: { value: 0 }, uAvance: { value: 0 }, uCadre: { value: new THREE.Vector2(1, 1) }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() } },
    vertexShader,
    fragmentShader: `${TETE} ${corps}`,
  });
}

/* ───────────────── Rubans : traînées, courbes de visée, foudre ───────────────── */

const RUBAN = {
  vertexShader: /* glsl */ `attribute vec3 avant; attribute float cote; attribute vec2 le; uniform float uLarge; varying float x; varying vec2 vL; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vec3 t=(modelViewMatrix*vec4(avant,0.)).xyz; vec3 n=normalize(cross(t,p.xyz)+1e-6); p.xyz+=n*cote*uLarge*le.y; x=cote; vL=le; gl_Position=projectionMatrix*p; }`,
  /** `mode` : 0 traînée, 1 visée en pointillé, 2 foudre */
  fragmentShader: /* glsl */ `varying float x; varying vec2 vL; uniform float mode,k,uT; uniform vec3 c1,c2; void main(){ float b=abs(x); vec3 c; float a;
    if(mode<.5){ a=pow(1.-b,1.4)*vL.x*vL.x*k; c=mix(c2,c1,vL.x*vL.x)*a*1.35; }
    else if(mode<1.5){ float t=vL.x; a=smoothstep(1.,.35,b)*smoothstep(.42,.52,abs(fract(t*16.-uT*2.4)-.5)*2.)*smoothstep(k*1.25-.02,k*1.25-.12,t)*smoothstep(0.,.06,t); c=c2*a*1.35; }
    else { float tete=step(vL.x,k); float v=pow(1.-b,2.); a=tete*(exp(-b*b*70.)*3.6+v*.75); c=(c1*exp(-b*b*70.)*5.5+c2*v*1.9)*tete*uT; }
    gl_FragColor=vec4(c,mode<.5?a*.4:0.); }`,
};

class Ruban {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(
    readonly n: number,
    mode: 0 | 1 | 2,
    large: number,
    c1: THREE.ColorRepresentation,
    c2: THREE.ColorRepresentation,
  ) {
    const g = new THREE.BufferGeometry();
    for (const [nom, k] of [['position', 3], ['avant', 3], ['cote', 1], ['le', 2]] as const) g.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(n * 2 * k), k));
    const i: number[] = [];
    for (let j = 0; j < n - 1; j++) i.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
    g.setIndex(i);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...RUBAN, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { mode: { value: mode }, k: { value: 1 }, uT: mode === 2 ? { value: 1 } : communs.uT, uLarge: { value: large }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }
  /** Pose toute la ligne. `le` : avancement et largeur relative de chaque point. */
  tracer(pts: readonly THREE.Vector3[], le: (i: number) => [number, number]): void {
    const a = this.mesh.geometry.attributes as Record<'position' | 'avant' | 'cote' | 'le', THREE.BufferAttribute>;
    for (let i = 0; i < this.n; i++) {
      const p = pts[Math.min(i, pts.length - 1)]!;
      const q = pts[Math.min(i + 1, pts.length - 1)]!;
      const r = pts[Math.max(0, Math.min(i, pts.length - 1) - 1)]!;
      const [l, e] = le(i);
      for (const s of [0, 1]) {
        const j = i * 2 + s;
        a.position.setXYZ(j, p.x, p.y, p.z);
        a.avant.setXYZ(j, q.x - r.x, q.y - r.y, q.z - r.z);
        a.cote.setX(j, s * 2 - 1);
        a.le.setXY(j, l, e);
      }
    }
    for (const x of Object.values(a)) x.needsUpdate = true;
  }
  regler(nom: 'k' | 'uT' | 'uLarge', v: number): void {
    this.mesh.material.uniforms[nom]!.value = v;
  }
  liberer(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Une flèche : hampe, fer, empennage, la pointe vers +z. */
function geoFleche(carreau: boolean): THREE.BufferGeometry {
  const L = carreau ? 0.26 : 0.36;
  const peindre = (g: THREE.BufferGeometry, c: number): THREE.BufferGeometry => {
    const h = new THREE.Color(c);
    const n = g.attributes['position']!.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [h.r, h.g, h.b]).flat()), 3));
    g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };
  const pieces = [
    peindre(new THREE.CylinderGeometry(0.009, 0.009, L, 5).rotateX(Math.PI / 2), 0x8a6238),
    peindre(new THREE.ConeGeometry(0.022, 0.07, 4).rotateX(Math.PI / 2).translate(0, 0, L / 2 + 0.03), 0xd9dde2),
    ...[0, Math.PI / 2].map((a) => peindre(new THREE.BoxGeometry(0.052, 0.003, 0.085).rotateZ(a).translate(0, 0, -L / 2 + 0.05), carreau ? 0xb03a26 : 0xe9e2cc)),
  ];
  const total = pieces.reduce((s, g) => s + g.attributes['position']!.count, 0);
  const fus = new THREE.BufferGeometry();
  for (const nom of ['position', 'normal', 'color']) {
    const t = new Float32Array(total * 3);
    let o = 0;
    for (const g of pieces) {
      t.set(g.attributes[nom]!.array as Float32Array, o);
      o += g.attributes[nom]!.array.length;
    }
    fus.setAttribute(nom, new THREE.BufferAttribute(t, 3));
  }
  for (const g of pieces) g.dispose();
  return fus;
}

/** Point d'une cloche entre deux points. */
function cloche(de: THREE.Vector3, vers: THREE.Vector3, haut: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  out.lerpVectors(de, vers, t);
  out.y += 4 * haut * t * (1 - t);
  return out;
}

/* ───────────────── Le metteur en scène ───────────────── */

export class Effets {
  private readonly groupe = new THREE.Group();
  private readonly libres = new Map<Peinture, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]>();
  /** les feux du champ : plusieurs explosions éclairent le sol en même temps */
  private readonly feux: { l: THREE.PointLight; force: number; chute: number }[];
  private readonly blocs: Blocs;
  private readonly filantes: Filantes;
  private readonly fleches: THREE.InstancedMesh[];
  private rangFleche = 0;
  /** éblouissement ajouté à l'exposition, amorti à chaque image */
  eblouir = 0;
  /** assombrissement voulu (0 à 1) : la nuit tombe avant l'orage */
  nuit = 0;
  /** lueur de l'éclair dans le ciel (0 à 1), amortie à chaque image */
  orage = 0;

  constructor(private readonly t: Theatre) {
    this.feux = Array.from({ length: t.qualite === 'eco' ? 1 : t.qualite === 'moyen' ? 2 : 3 }, () => ({ l: new THREE.PointLight(0xffffff, 0, 7, 1.6), force: 0, chute: 7 }));
    this.blocs = new Blocs(t.sol, t.qualite);
    this.filantes = new Filantes(t.sol, t.qualite);
    this.groupe.add(...this.feux.map((f) => f.l), this.blocs.mesh, this.filantes.mesh);
    this.fleches = [false, true].map((c) => {
      const m = new THREE.InstancedMesh(geoFleche(c), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x4a3a20, emissiveIntensity: 0.5 }), 40);
      m.frustumCulled = false;
      m.castShadow = true;
      for (let i = 0; i < 40; i++) m.setMatrixAt(i, RIEN);
      this.groupe.add(m);
      return m;
    });
    t.scene.add(this.groupe);
    this.garnir();
  }

  /** Tout ce qu'un sort peut montrer : posé dans la scène le temps d'une répétition, pour que le premier n'accroche pas. */
  readonly coulisses = new THREE.Group();
  private garnir(): void {
    for (const p of Object.keys(PEINTURES) as Peinture[]) {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(PEINTURES[p][0] === SOL ? PLAN_SOL : PLAN, toile(p));
      this.coulisses.add(m);
      this.libres.set(p, [m]);
    }
    this.coulisses.add(this.essai.mesh, new THREE.Mesh(this.fleches[0]!.geometry, this.fleches[0]!.material));
  }
  private readonly essai = new Ruban(2, 0, 0.01, 0, 0);

  animer(dt: number, dtJeu = dt): void {
    for (const f of this.feux) {
      f.force *= Math.exp(-dt * f.chute);
      /* un feu vacille ; un coup sec, non */
      f.l.intensity = f.force < 0.02 ? 0 : f.force * (f.chute < 5 ? 0.86 + 0.14 * Math.sin(communs.uT.value * 41 + f.l.position.x * 9) : 1);
    }
    this.eblouir *= Math.exp(-dt * 9);
    this.orage *= Math.exp(-dt * 7);
    this.blocs.animer(dtJeu);
    this.filantes.animer();
    if (this.nuit) this.filantes.averse(this.t.cam.cible, 9);
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.blocs.liberer();
    this.filantes.liberer();
    this.essai.liberer();
    for (const l of this.libres.values()) for (const m of l) m.material.dispose();
    for (const m of this.fleches) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }

  /* ── Briques ── */

  /** Allume un feu : le même s'il est tout près, sinon le plus faible. `chute` : 7 pour un éclat, 3 pour un brasier. */
  eclairer(p: THREE.Vector3, couleur: number, force: number, chute = 7): void {
    const f = this.feux.find((x) => x.force > 0.3 && x.l.position.distanceToSquared(p) < 1) ?? this.feux.reduce((a, b) => (b.force < a.force ? b : a));
    if (f.force > force * 1.5) return;
    f.l.color.set(couleur);
    /* au-dessus et devant : collée au corps, la lampe le blanchirait */
    f.l.position.copy(p).add(V(0, 0.8, 0.45));
    f.force = Math.max(f.force, force);
    f.chute = chute;
  }

  /** Une toile, de sa naissance à sa disparition. */
  private peindre(p: Peinture, en: THREE.Vector3, o: { r: number; ry?: number; duree: number; c: Palette; tour?: number; avance?: number; graine?: number; suit?: (m: THREE.Mesh, k: number) => void }): Promise<void> {
    const l = this.libres.get(p) ?? [];
    this.libres.set(p, l);
    const auSol = PEINTURES[p][0] === SOL;
    const m = l.pop() ?? new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(auSol ? PLAN_SOL : PLAN, toile(p));
    const u = m.material.uniforms;
    m.position.copy(en);
    if (auSol) {
      m.position.y = this.t.sol + 0.016;
      m.scale.set(o.r, 1, o.r);
      m.renderOrder = p === 'trace' ? 2 : 6;
    } else {
      u['uCadre']!.value.set(o.r, o.ry ?? o.r);
      u['uAvance']!.value = o.avance ?? 0;
      u['uTour']!.value = o.tour ?? 0;
      m.renderOrder = 9;
    }
    m.frustumCulled = false;
    u['g']!.value = o.graine ?? Math.random() * 50;
    ['c1', 'c2', 'c3'].forEach((n, i) => u[n]!.value.set(o.c[i as 0]));
    u['k']!.value = 0;
    this.groupe.add(m);
    return this.t.tween(o.duree, (k) => {
      u['k']!.value = k;
      o.suit?.(m, k);
    }, false).then(() => {
      m.removeFromParent();
      l.push(m);
    });
  }

  onde(p: THREE.Vector3, r: number, c: Palette, duree = 0.6): void {
    void this.peindre('onde', p, { r, duree, c });
  }
  cercle(p: THREE.Vector3, r: number, c: Palette, duree = 1.1): void {
    void this.peindre('cercle', p, { r, duree, c });
  }
  trace(p: THREE.Vector3, r: number, c: Palette, duree = 7): void {
    void this.peindre('trace', p, { r, duree, c });
  }
  colonne(p: THREE.Vector3, r: number, haut: number, c: Palette, duree = 1.1): void {
    void this.peindre('colonne', p.clone().setY(this.t.sol + haut / 2), { r, ry: haut / 2, duree, c, avance: 0.15 });
  }
  flash(p: THREE.Vector3, r: number, c: Palette, duree = 0.24): void {
    void this.peindre('eclat', p, { r, duree, c, avance: 0.4 });
  }

  /** Flammes dressées sur une zone, qui montent et retombent. */
  brasier(p: THREE.Vector3, r: number, n: number, c: Palette, duree = 1.1): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random();
      const d = r * Math.sqrt(Math.random());
      const h = alea(0.3, 0.55);
      const q = V(p.x + Math.cos(a) * d, this.t.sol + h * 0.92, p.z + Math.sin(a) * d * 0.8);
      void this.t.attendre(Math.random() * 0.16).then(() => this.peindre('flamme', q, { r: h * 0.55, ry: h, duree: duree * alea(0.75, 1.1), c }));
    }
  }

  /** BOUM. */
  exploser(p: THREE.Vector3, r: number, c: Palette = FEU, son: SonCombat | null = 'explosion'): void {
    const { particules, cam } = this.t;
    if (son) this.t.son(son, Math.min(1, 0.55 + r * 0.45), p);
    this.flash(p, r * 1.9, c, 0.2);
    void this.peindre('explosion', p, { r: r * 1.35, duree: 0.95, c, avance: r * 0.7 });
    void this.t.attendre(0.05).then(() => this.peindre('explosion', p.clone().add(V(alea(-0.3, 0.3) * r, r * 0.35, 0)), { r: r * 0.85, duree: 1.1, c, avance: r * 0.8 }));
    void this.t.attendre(0.1).then(() => this.peindre('explosion', p.clone().add(V(alea(-0.4, 0.4) * r, r * 0.05, r * 0.2)), { r: r * 0.7, duree: 0.8, c, avance: r * 0.9 }));
    this.onde(p, r * 2.2, c, 0.62);
    this.trace(p, r * 1.05, c);
    this.eclairer(p, c[1], 9 + r * 15, 3.4);
    this.eblouir = Math.max(this.eblouir, 0.16 * r);
    cam.secouer(0.05 + r * 0.06);
    this.filantes.gerbe(p, 16 + 44 * r, 4.6 * Math.sqrt(r), c[1]);
    this.blocs.lancer(p.clone().setY(this.t.sol + 0.06), 6 + 15 * r, 1.6 * Math.sqrt(r), 0.028 + r * 0.016, 0x4a4038);
    this.souffleAuSol(p, r, 0x9a8a70);
    particules.emettre({ grain: 'etincelle', en: p, nombre: 46 * r + 14, couleur: c[1], couleur2: c[0], rayon: 0.1, vitesse: 3.4 * Math.sqrt(r), vers: V(0, 1.1, 0), gravite: -6, duree: 0.8, taille: 0.07 });
    particules.emettre({ grain: 'debris', en: p, nombre: 18 * r + 6, couleur: 0x8a6f52, couleur2: 0x4a3a2a, rayon: 0.15, vitesse: 2.4, vers: V(0, 1.8, 0), gravite: -7, duree: 1, taille: 0.06 });
    particules.emettre({ grain: 'magie', en: p, nombre: 14 * r + 5, couleur: c[1], couleur2: c[0], rayon: r * 0.5, vitesse: 0.4, vers: V(0, 0.7, 0), gravite: 0.4, duree: 1.7, taille: 0.05, etale: 0.3 });
    particules.emettre({ grain: 'fumee', en: p, nombre: 10 * r + 5, couleur: c[2], couleur2: 0x6a625c, rayon: r * 0.35, vitesse: 0.5, vers: V(0, 0.75, 0), duree: 2.1, taille: 0.55 * r + 0.15, etale: 0.18 });
    /* le panache monte et s'attarde une fois le feu passé */
    particules.emettre({ grain: 'fumee', en: p.clone().add(V(0, r * 0.3, 0)), nombre: 7 * r + 2, couleur: 0x2c2826, couleur2: 0x5a534c, rayon: r * 0.18, vitesse: 0.14, vers: V(0.25, 1.5, -0.1), duree: 2.8, taille: 0.5 * r + 0.18, etale: 0.8 });
  }

  /** La poussière chassée en couronne, au ras du sol. */
  private souffleAuSol(p: THREE.Vector3, r: number, couleur: number): void {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const d = V(Math.cos(a), 0.12, Math.sin(a) * 0.9);
      this.t.particules.emettre({ grain: 'poussiere', en: V(p.x + d.x * r * 0.3, this.t.sol + 0.06, p.z + d.z * r * 0.3), nombre: 2, couleur, couleur2: 0x6f6452, rayon: 0.05, vitesse: 0.25, vers: d.multiplyScalar(2.6 * r + 0.7), duree: 1.15, taille: 0.26 * r + 0.1 });
    }
  }

  /** Éclatement de pierre et de terre, sans feu. */
  fracasser(p: THREE.Vector3, r: number, son: SonCombat = 'fracas'): void {
    const { particules, cam } = this.t;
    const c: Palette = [0xfff4dc, 0xd8c39a, 0x3a3228];
    this.t.son(son, Math.min(1, 0.6 + r * 0.4), p);
    this.flash(p, r * 0.8, c, 0.13);
    this.onde(p, r * 2, c, 0.5);
    this.trace(p, r * 0.8, [0, 0, 0x2a2118], 5);
    this.eclairer(p, 0xffd9a0, 5);
    cam.secouer(0.05 + r * 0.06);
    this.filantes.gerbe(p, 8 + 14 * r, 3.2, 0xffc070);
    this.blocs.lancer(p.clone().setY(Math.max(this.t.sol + 0.06, p.y - 0.1)), 8 + 20 * r, 1.5, 0.028 + r * 0.02, 0x8f897c);
    this.souffleAuSol(p, r * 0.8, 0xb7a88c);
    particules.emettre({ grain: 'debris', en: p, nombre: 30 * r + 8, couleur: 0xc4bdae, couleur2: 0x8a7f6e, rayon: 0.14, vitesse: 2.3, vers: V(0, 1.7, 0), gravite: -8, duree: 0.95, taille: 0.07 });
    particules.emettre({ grain: 'poussiere', en: p, nombre: 18 * r + 8, couleur: 0xb7a88c, couleur2: 0x8a7c66, rayon: 0.18, vitesse: 1.5, vers: V(0, 0.4, 0), duree: 1.5, taille: 0.5 * r + 0.15 });
    particules.emettre({ grain: 'etincelle', en: p, nombre: 12, couleur: 0xffd28a, couleur2: 0xffffff, rayon: 0.08, vitesse: 2, gravite: -5, duree: 0.4, taille: 0.05 });
  }

  /** Angle, à l'écran, de la direction qui va d'un point du champ à l'autre. */
  private penche(de: THREE.Vector3, vers: THREE.Vector3): number {
    const a = de.clone().project(this.t.camera);
    const b = vers.clone().project(this.t.camera);
    return Math.atan2(b.y - a.y, (b.x - a.x) * this.t.camera.aspect);
  }

  /** Coup de lame ou de griffe, tourné dans le sens de l'attaque. */
  entailler(de: THREE.Vector3, en: THREE.Vector3, r: number, c: Palette, griffes = false): void {
    const a = this.penche(de, en);
    void this.peindre('entaille', en, { r, duree: griffes ? 0.42 : 0.36, c, tour: a - Math.PI / 2 + alea(-0.5, 0.5), avance: 0.35, graine: griffes ? 2 : 0 });
  }
  transpercer(de: THREE.Vector3, en: THREE.Vector3, r: number, c: Palette): void {
    void this.peindre('estoc', en, { r, ry: r * 0.22, duree: 0.34, c, tour: this.penche(de, en), avance: 0.35 });
  }

  /* ── Traits ── */

  /** La courbe de lumière qui dit : « de là, jusque-là ». */
  viser(de: THREE.Vector3, vers: THREE.Vector3, haut: number, couleur: number, duree: number): void {
    const r = new Ruban(28, 1, 0.028, couleur, couleur);
    const pts = Array.from({ length: 28 }, (_, i) => cloche(de, vers, haut, i / 27, new THREE.Vector3()));
    r.tracer(pts, (i) => [i / 27, 1]);
    this.groupe.add(r.mesh);
    void this.t.tween(0.26, (k) => r.regler('k', k), false).then(() => this.t.tween(duree, (k) => (r.mesh.material.uniforms['c2']!.value as THREE.Color).set(couleur).multiplyScalar(1 - k), false)).then(() => r.liberer());
  }

  /** Fait voler `chaque(point, sens)` le long d'une cloche, une traînée derrière. */
  private voler(de: THREE.Vector3, vers: THREE.Vector3, haut: number, duree: number, ruban: { large: number; c: Palette; long: number } | null, chaque: (p: THREE.Vector3, sens: THREE.Vector3, k: number) => void): Promise<void> {
    const n = 14;
    const r = ruban ? new Ruban(n, 0, ruban.large, ruban.c[0], ruban.c[1]) : null;
    if (r) this.groupe.add(r.mesh);
    const pts = Array.from({ length: n }, () => new THREE.Vector3());
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const poser = (k: number): void => {
      if (!r) return;
      const queue = Math.max(0, k - ruban!.long);
      pts.forEach((q, i) => cloche(de, vers, haut, queue + ((Math.min(1, k) - queue) * i) / (n - 1), q));
      r.tracer(pts, (i) => [i / (n - 1), i / (n - 1)]);
    };
    return this.t.tween(duree, (k) => {
      cloche(de, vers, haut, k, p);
      cloche(de, vers, haut, Math.min(1.02, k + 0.02), s).sub(p).normalize();
      poser(k);
      chaque(p, s, k);
    }, false).then(() => {
      if (r) void this.t.tween(0.22, (k) => r.regler('k', 1 - k), false).then(() => r.liberer());
    });
  }

  /**
   * Volée de flèches. Rend la main quand la première touche ; les autres
   * suivent, et restent un moment fichées autour de la cible.
   */
  async volee(de: THREE.Vector3, cible: THREE.Vector3, h: number, nombre: number, o: { carreau: boolean; couleur: number }): Promise<void> {
    const pied = V(cible.x, this.t.sol, cible.z);
    const d = de.distanceTo(pied);
    const haut = o.carreau ? 0.05 * d + 0.06 : 0.16 * d + 0.1;
    const duree = 0.42 + d * (o.carreau ? 0.085 : 0.105);
    const mire = pied.clone().setY(this.t.sol + h * 0.5);
    this.viser(de, mire, haut, o.couleur, duree);
    await this.t.attendre(0.26);
    this.t.son('corde', 1, de);
    this.t.son('sifflement', 0.7, de);
    this.t.particules.emettre({ grain: 'poussiere', en: de, nombre: 5, couleur: 0xe8dcc0, rayon: 0.05, vitesse: 0.5, duree: 0.4, taille: 0.14 });
    const mesh = this.fleches[o.carreau ? 1 : 0]!;
    const c: Palette = [0xfff4d0, o.couleur, 0];
    const ici = new THREE.Object3D();
    const vols = Array.from({ length: nombre }, async (_, i) => {
      const rang = this.rangFleche++ % 40;
      const a = alea(0, 6.283);
      const ec = i === 0 ? 0 : 0.08 + 0.2 * Math.sqrt(Math.random());
      const fiche = i % 3 === 2;
      const but = fiche ? V(pied.x + Math.cos(a) * (ec + 0.1), this.t.sol + 0.05, pied.z + Math.sin(a) * (ec + 0.1)) : V(pied.x + Math.cos(a) * ec * 0.5, this.t.sol + h * alea(0.3, 0.72), pied.z + Math.sin(a) * ec * 0.4);
      const depart = de.clone().add(V(alea(-0.12, 0.12), alea(-0.06, 0.08), alea(-0.14, 0.14)));
      await this.t.attendre(i * 0.055 + Math.random() * 0.03);
      await this.voler(depart, but, haut * alea(0.85, 1.2), duree, { large: 0.055, c, long: 0.26 }, (p, s) => {
        ici.position.copy(p);
        ici.lookAt(p.x + s.x, p.y + s.y, p.z + s.z);
        ici.scale.setScalar(1.35);
        ici.updateMatrix();
        mesh.setMatrixAt(rang, ici.matrix);
        mesh.instanceMatrix.needsUpdate = true;
      });
      if (i % 2 === 0) this.t.son('fleche', 0.75, but);
      this.t.particules.emettre({ grain: fiche ? 'poussiere' : 'etincelle', en: but, nombre: fiche ? 5 : 6, couleur: fiche ? 0xa89878 : 0xffe0a0, couleur2: 0xffffff, rayon: 0.03, vitesse: fiche ? 0.5 : 1.3, gravite: fiche ? 0 : -4, duree: 0.4, taille: fiche ? 0.16 : 0.05 });
      /* fichée au sol, elle attend un peu ; dans la troupe, elle disparaît avec elle */
      void this.t.attendre(fiche ? 2.4 : 0.5).then(() => {
        mesh.setMatrixAt(rang, RIEN);
        mesh.instanceMatrix.needsUpdate = true;
      });
    });
    await vols[0];
  }

  /** Souffle de feu, de venin ou de brume : un cône qui jaillit de la gueule. */
  async souffler(de: THREE.Vector3, vers: THREE.Vector3, c: Palette): Promise<void> {
    const s = vers.clone().sub(de);
    const vif = new THREE.Color(c[1]).multiplyScalar(0.3);
    const clair = new THREE.Color(c[0]).multiplyScalar(0.3);
    this.t.son('flamme', 1, de);
    let t = 0;
    await this.t.tween(0.5, (k) => {
      this.eclairer(de.clone().addScaledVector(s, k), c[1], 13);
      if (++t % 2) return;
      this.t.particules.emettre({ grain: 'magie', en: de, nombre: 12, couleur: vif, couleur2: clair, rayon: 0.04, vitesse: 0.5, vers: s.clone().multiplyScalar(2.6), gravite: 0.3, duree: 0.5, taille: 0.26 });
      this.t.particules.emettre({ grain: 'fumee', en: de, nombre: 2, couleur: c[2], couleur2: c[1], rayon: 0.05, vitesse: 0.4, vers: s.clone().multiplyScalar(2.2), duree: 0.8, taille: 0.3 });
    }, false);
  }

  /** Le Marteau rouge : une masse de forge, chauffée à blanc, tombe du ciel. */
  async marteau(vers: THREE.Vector3): Promise<void> {
    const chaud = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.15, 0.2) });
    const bois = new THREE.MeshStandardMaterial({ color: 0x3a2618, emissive: 0x5a1c06, emissiveIntensity: 1 });
    const g = new THREE.Group();
    const tete = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.36), chaud);
    const manche = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 8).translate(0, 0.85, 0), bois);
    g.add(tete, manche);
    this.groupe.add(g);
    this.cercle(vers, 0.8, FEU, 1.1);
    const y = this.t.sol + 0.18;
    await this.t.tween(0.5, (k) => {
      g.position.set(vers.x, y + 1.5, vers.z);
      g.scale.setScalar(k);
      g.rotation.z = -0.5 * k;
    });
    this.t.son('lancer', 1, vers);
    await this.t.tween(0.2, (k) => {
      g.position.y = y + 1.5 * (1 - k * k * k);
      g.rotation.z = -0.5 + 0.5 * k;
      this.eclairer(g.position, FEU[1], 16);
      this.t.particules.emettre({ grain: 'magie', en: g.position, nombre: 5, couleur: FEU[1], couleur2: FEU[0], rayon: 0.25, vitesse: 0.3, duree: 0.5, taille: 0.16 });
    }, false);
    this.fracasser(vers, 0.9);
    void this.t.attendre(0.35).then(() => this.t.tween(0.35, (k) => g.scale.setScalar(1 - k))).then(() => {
      g.removeFromParent();
      for (const m of [tete, manche]) m.geometry.dispose();
      chaud.dispose();
      bois.dispose();
    });
  }

  /** Un bloc de roche, lourd, qui tourne et laisse sa poussière. */
  async rocher(de: THREE.Vector3, vers: THREE.Vector3, r = 0.13): Promise<void> {
    const d = de.distanceTo(vers);
    const haut = 0.2 * d + 0.45;
    const duree = 0.6 + d * 0.1;
    this.viser(de, vers, haut, 0xffc27a, duree);
    await this.t.attendre(0.22);
    this.t.son('lancer', 1, de);
    await this.pierre(de, vers, r, haut, duree);
    this.fracasser(vers.clone().setY(this.t.sol + 0.15), 0.6);
  }

  /** La pierre en l'air, et sa traînée. */
  async pierre(de: THREE.Vector3, vers: THREE.Vector3, r: number, haut: number, duree: number): Promise<void> {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const q = g.attributes['position']!;
    for (let i = 0; i < q.count; i++) {
      const f = 0.8 + 0.35 * Math.abs(Math.sin(q.getX(i) * 53 + q.getY(i) * 31 + q.getZ(i) * 17));
      q.setXYZ(i, q.getX(i) * f, q.getY(i) * f, q.getZ(i) * f);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8d887c, roughness: 0.95, flatShading: true }));
    m.castShadow = true;
    this.groupe.add(m);
    await this.voler(de, vers, haut, duree, { large: 0.09, c: [0xd8cbb0, 0x8f8068, 0], long: 0.22 }, (p) => {
      m.position.copy(p);
      m.rotation.x += 0.16;
      m.rotation.z += 0.09;
      if (Math.random() < 0.6) this.t.particules.emettre({ grain: 'poussiere', en: p, nombre: 1, couleur: 0xb9ab92, rayon: 0.04, vitesse: 0.08, duree: 0.8, taille: 0.22 });
    });
    m.removeFromParent();
    g.dispose();
    m.material.dispose();
  }

  /** La pierre tombe court : la terre vole, rien ne casse. */
  labourer(p: THREE.Vector3): void {
    const { particules, cam } = this.t;
    this.t.son('masse', 0.8, p);
    this.trace(p, 0.45, [0, 0, 0x2a2118], 9);
    cam.secouer(0.05);
    this.souffleAuSol(p, 0.45, 0x8d7a58);
    this.blocs.lancer(p.clone().setY(this.t.sol + 0.05), 12, 1.5, 0.05, 0x5a4630);
    particules.emettre({ grain: 'debris', en: p, nombre: 34, couleur: 0x6b5236, couleur2: 0x4d6a2c, rayon: 0.12, vitesse: 1.6, vers: V(0, 2.4, 0), gravite: -7, duree: 1.1, taille: 0.06 });
    particules.emettre({ grain: 'poussiere', en: p, nombre: 12, couleur: 0x9a8560, rayon: 0.2, vitesse: 0.5, vers: V(0, 0.9, 0), duree: 1.4, taille: 0.45 });
  }

  /** Boule de feu (ou de venin, ou de brume) : charge, vol, explosion. */
  async boule(de: THREE.Vector3, vers: THREE.Vector3, r: number, c: Palette = FEU, o: { son?: SonCombat; haut?: number; charge?: number } = {}): Promise<void> {
    const d = de.distanceTo(vers);
    const haut = o.haut ?? 0.1 * d + 0.12;
    const duree = 0.45 + d * 0.105;
    const g = Math.random() * 50;
    if (o.charge !== 0) {
      this.viser(de, vers, haut, c[1], duree);
      /* l'énergie se ramasse dans la main avant de partir */
      this.t.particules.emettre({ grain: 'magie', en: de, nombre: 18, couleur: c[1], couleur2: c[0], rayon: 0.32, vitesse: 0.1, duree: 0.4, taille: 0.09 });
      await this.peindre('boule', de, { r: r * 1.3, duree: o.charge ?? 0.34, c, graine: g, avance: 0.1, suit: (m, k) => (m as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms['uCadre']!.value.setScalar(r * (0.2 + k * 1.1)) });
    }
    this.t.son(o.son ?? 'flamme', 1, de);
    let boule: THREE.Mesh | null = null;
    void this.peindre('boule', de, { r: r * 1.3, duree, c, graine: g, avance: 0.1, suit: (m) => (boule = m) });
    let t = 0;
    await this.voler(de, vers, haut, duree, { large: r * 0.55, c, long: 0.3 }, (p) => {
      boule?.position.copy(p);
      this.eclairer(p, c[1], 11);
      if (++t % 2) return;
      this.t.particules.emettre({ grain: 'magie', en: p, nombre: 3, couleur: c[1], couleur2: c[0], rayon: r * 0.5, vitesse: 0.3, gravite: 0.5, duree: 0.65, taille: 0.13 });
      this.t.particules.emettre({ grain: 'fumee', en: p, nombre: 1, couleur: c[2], couleur2: 0x5a524c, rayon: r * 0.4, vitesse: 0.12, vers: V(0, 0.2, 0), duree: 1, taille: 0.3 });
    });
  }

  /** Une gerbe d'étincelles jetée à la figure : une poignée de traits vifs, qui crépitent en arrivant. */
  async etinceler(de: THREE.Vector3, vers: THREE.Vector3, c: Palette): Promise<void> {
    const d = de.distanceTo(vers);
    const n = this.t.qualite === 'eco' ? 5 : 9;
    this.t.particules.emettre({ grain: 'etincelle', en: de, nombre: 22, couleur: c[1], couleur2: c[0], rayon: 0.12, vitesse: 0.9, vers: V(0, 0.5, 0), gravite: -4, duree: 0.5, taille: 0.055 });
    const vols = Array.from({ length: n }, async (_, i) => {
      await this.t.attendre(i * 0.035);
      const but = vers.clone().add(V(alea(-0.16, 0.16), alea(-0.2, 0.2), alea(-0.1, 0.1)));
      await this.voler(de, but, d * alea(0.04, 0.24) + 0.1, 0.24 + d * alea(0.05, 0.075), { large: 0.05, c, long: 0.3 }, (p, _s, k) => {
        if (i === 0) this.eclairer(p, c[1], 6);
        if (k > 0.2 && Math.random() < 0.3) this.t.particules.emettre({ grain: 'etincelle', en: p, nombre: 1, couleur: c[1], couleur2: c[0], rayon: 0.02, vitesse: 0.3, gravite: -3, duree: 0.45, taille: 0.045 });
      });
      this.filantes.gerbe(but, 7, 2.2, c[1]);
      if (i % 3 === 0) this.flash(but, 0.24, c, 0.14);
    });
    await vols[0];
    this.eclairer(vers, c[1], 8, 4);
    void Promise.all(vols);
  }

  /** Lance de métal en fusion qui traverse le champ ; `passe` est appelé à chaque point franchi. */
  async lance(de: THREE.Vector3, vers: THREE.Vector3, jalons: readonly { k: number; passe: () => void }[]): Promise<void> {
    const d = de.distanceTo(vers);
    this.viser(de, vers, 0.02, FEU[1], 0.5);
    this.t.particules.emettre({ grain: 'magie', en: de, nombre: 26, couleur: FEU[1], couleur2: FEU[0], rayon: 0.35, vitesse: 0.1, duree: 0.45, taille: 0.1 });
    await this.t.attendre(0.36);
    this.t.son('flamme', 1, de);
    const reste = [...jalons].sort((a, b) => a.k - b.k);
    await this.voler(de, vers, 0.02, 0.4 + d * 0.09, { large: 0.13, c: FEU, long: 0.45 }, (p, s, k) => {
      this.eclairer(p, FEU[1], 17);
      this.t.particules.emettre({ grain: 'etincelle', en: p, nombre: 5, couleur: FEU[1], couleur2: FEU[0], rayon: 0.05, vitesse: 1.4, vers: s.clone().multiplyScalar(-1), gravite: -4, duree: 0.5, taille: 0.06 });
      while (reste[0] && reste[0].k <= k) reste.shift()!.passe();
    });
    for (const j of reste) j.passe();
  }

  /* ── Foudre ── */

  /** Ligne brisée entre deux points, plus agitée au milieu. */
  private briser(de: THREE.Vector3, vers: THREE.Vector3, n: number, force: number): THREE.Vector3[] {
    const pts = [de.clone(), vers.clone()];
    let a = force;
    while (pts.length < n) {
      for (let i = pts.length - 1; i > 0; i--) pts.splice(i, 0, pts[i]!.clone().lerp(pts[i - 1]!, alea(0.4, 0.6)).add(V(alea(-a, a), alea(-a, a) * 0.6, alea(-a, a))));
      a *= 0.52;
    }
    return pts;
  }

  /**
   * L'éclair : il descend en se cherchant, on voit son chemin, puis il frappe
   * d'un coup et tremble deux fois. `de` est la main ou le nuage d'où il part.
   */
  async foudre(de: THREE.Vector3, vers: THREE.Vector3, c: Palette = SPECTRE): Promise<void> {
    const d = de.distanceTo(vers);
    const N = 33;
    const branches = [
      { r: new Ruban(N, 2, 0.1, 0xffffff, c[1]), o: 0, g: 1 },
      ...Array.from({ length: this.t.qualite === 'eco' ? 3 : 6 }, () => ({ r: new Ruban(9, 2, 0.045, 0xffffff, c[1]), o: alea(0.15, 0.85), g: 0.5 })),
      /* le courant court au sol autour du point frappé */
      ...Array.from({ length: this.t.qualite === 'eco' ? 2 : 5 }, () => ({ r: new Ruban(9, 2, 0.035, 0xffffff, c[1]), o: 1, g: 0.62 })),
    ];
    const tracer = (): void => {
      const tronc = this.briser(de, vers, N, 0.1 * d);
      branches.forEach(({ r, o }, i) => {
        if (i === 0) return r.tracer(tronc, (j) => [j / (N - 1), 1]);
        if (o === 1) {
          const a = (i / 5) * 6.283 + alea(-0.5, 0.5);
          const l = alea(0.45, 0.95);
          const pts = this.briser(vers, V(vers.x + Math.cos(a) * l, this.t.sol + 0.03, vers.z + Math.sin(a) * l * 0.8), 9, 0.1);
          for (const q of pts) q.y = Math.max(this.t.sol + 0.03, Math.min(q.y, this.t.sol + 0.12));
          return r.tracer(pts, (j) => [0.999, 1 - j / 9]);
        }
        const p = tronc[Math.floor(o * (N - 1))]!;
        const bout = p.clone().add(vers.clone().sub(de).multiplyScalar(alea(0.12, 0.26))).add(V(alea(-0.5, 0.5), alea(-0.25, 0.1), alea(-0.4, 0.4)));
        bout.y = Math.max(this.t.sol + 0.03, bout.y);
        r.tracer(this.briser(p, bout, 9, 0.07), (j) => [o + (j / 8) * 0.12, 1 - j / 9]);
      });
    };
    tracer();
    for (const b of branches) this.groupe.add(b.r.mesh);
    const regler = (k: number, eclat: number): void => {
      for (const b of branches) {
        b.r.regler('k', k);
        b.r.regler('uT', eclat * b.g);
      }
    };
    /* le traceur : faible, mais il montre le trajet */
    await this.t.tween(0.16 + d * 0.022, (k) => regler(k, 0.3), false);
    /* le coup */
    this.t.son('tonnerre', 1, vers);
    tracer();
    regler(1, 1.5);
    this.eblouir = Math.max(this.eblouir, 0.3);
    this.orage = 1;
    this.eclairer(vers, 0xa9c2ff, 46, 5.5);
    this.filantes.gerbe(vers, 40, 4.4, 0x9fb8ff);
    this.blocs.lancer(vers, 9, 1.5, 0.05, 0x4a4650);
    this.souffleAuSol(vers, 0.6, 0x8a8790);
    this.t.cam.secouer(0.1);
    this.flash(vers, 1, c, 0.3);
    this.onde(vers, 1.15, c, 0.5);
    this.trace(vers, 0.5, [c[0], c[1], 0x17141c], 6);
    this.t.particules.emettre({ grain: 'etincelle', en: vers, nombre: 44, couleur: c[1], couleur2: 0xffffff, rayon: 0.08, vitesse: 3, vers: V(0, 1, 0), gravite: -7, duree: 0.6, taille: 0.06 });
    this.t.particules.emettre({ grain: 'fumee', en: vers, nombre: 9, couleur: 0x4a4652, rayon: 0.18, vitesse: 0.4, vers: V(0, 0.6, 0), duree: 1.7, taille: 0.5, etale: 0.2 });
    void (async () => {
      await this.t.tween(0.13, (k) => regler(1, 1.5 - k * 1.2), false);
      tracer();
      this.orage = Math.max(this.orage, 0.8);
      await this.t.tween(0.11, (k) => regler(1, 1 - k * 0.7), false);
      tracer();
      await this.t.tween(0.26, (k) => regler(1, 0.75 * (1 - k)), false);
      for (const b of branches) b.r.liberer();
    })();
    await this.t.attendre(0.05);
  }

  /** Un feu follet part de la main du héros et va se poser sur la cible. */
  async filer(de: THREE.Vector3, vers: THREE.Vector3, c: Palette): Promise<void> {
    const d = de.distanceTo(vers);
    let t = 0;
    await this.voler(de, vers, 0.14 * d + 0.25, 0.3 + d * 0.07, { large: 0.07, c, long: 0.35 }, (p) => {
      if (++t % 2) return;
      this.t.particules.emettre({ grain: 'magie', en: p, nombre: 2, couleur: c[1], couleur2: c[0], rayon: 0.04, vitesse: 0.12, vers: V(0, -0.2, 0), duree: 0.7, taille: 0.09 });
    });
  }

  /* ── Ronces, eau, brume ── */

  /** Des ronces crèvent le sol, serrent, puis se rétractent. */
  ronces(p: THREE.Vector3, h: number, duree = 1.7): void {
    this.t.son('ronces', 1, p);
    const retirer = this.enlacer(p, h);
    void this.t.attendre(duree - 0.35).then(retirer);
  }

  /** Les mêmes, qui restent tant qu'on ne les retire pas. */
  enlacer(p: THREE.Vector3, h: number): () => void {
    this.trace(p, 0.42, [0, 0, 0x241a10], 4);
    this.t.cam.secouer(0.035);
    this.t.particules.emettre({ grain: 'feuille', en: V(p.x, this.t.sol + 0.05, p.z), nombre: 26, couleur: 0x5a4630, couleur2: 0x54802c, rayon: 0.2, vitesse: 1.3, vers: V(0, 1.6, 0), gravite: -6, duree: 0.9, taille: 0.07 });
    this.t.particules.emettre({ grain: 'poussiere', en: V(p.x, this.t.sol + 0.05, p.z), nombre: 14, couleur: 0x8d7a5c, rayon: 0.25, vitesse: 0.6, duree: 1.1, taille: 0.3 });
    const mat = new THREE.MeshStandardMaterial({ color: 0x4b3a22, roughness: 0.9, emissive: 0x28400f, emissiveIntensity: 0.6 });
    const g = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + Math.random() * 0.5;
      const pts = Array.from({ length: 6 }, (_, j) => {
        const t = j / 5;
        const b = a + t * 2.4;
        const r = 0.3 * (1 - t * 0.55);
        return V(Math.cos(b) * r, -0.05 + t * h * alea(0.75, 0.95), Math.sin(b) * r);
      });
      const tige = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.02, 5);
      geos.push(tige);
      g.add(new THREE.Mesh(tige, mat));
      for (let j = 1; j < 6; j++) {
        const e = new THREE.ConeGeometry(0.013, 0.07, 4);
        geos.push(e);
        const m = new THREE.Mesh(e, mat);
        m.position.copy(pts[j]!);
        m.rotation.set(alea(0, 6), alea(0, 6), alea(0, 6));
        g.add(m);
      }
    }
    g.position.set(p.x, this.t.sol, p.z);
    this.groupe.add(g);
    void this.t.tween(0.24, (k) => g.scale.set(1.3 - k * 0.3, Math.max(0.01, k), 1.3 - k * 0.3));
    return () => void this.t.tween(0.35, (k) => g.scale.set(1, Math.max(0.01, 1 - k), 1)).then(() => {
      g.removeFromParent();
      for (const x of geos) x.dispose();
      mat.dispose();
    });
  }

  /** L'eau jaillit au pied, monte en colonne et retombe en gouttes. */
  source(p: THREE.Vector3, h: number): void {
    const c: Palette = [0xf2fdff, 0x3fb4ff, 0x20405a];
    this.cercle(p, 0.62, c, 1.3);
    this.colonne(p, 0.34, h * 1.9, c, 1.2);
    this.onde(p, 0.95, c, 0.7);
    this.eclairer(p, c[1], 5);
    const pied = V(p.x, this.t.sol + 0.05, p.z);
    this.t.particules.emettre({ grain: 'etincelle', en: pied, nombre: 34, couleur: 0x8fdcff, couleur2: 0xffffff, rayon: 0.14, vitesse: 0.7, vers: V(0, 2.4, 0), gravite: -4.4, duree: 1.05, taille: 0.06, etale: 0.35 });
    this.t.particules.emettre({ grain: 'magie', en: pied, nombre: 18, couleur: 0x9fe8ff, couleur2: 0xeaffd8, rayon: 0.3, vitesse: 0.1, vers: V(0, 0.75, 0), duree: 1.3, taille: 0.1, etale: 0.5 });
  }

  /** Bénédiction : un cercle s'écrit, la lumière monte. */
  benir(p: THREE.Vector3, h: number, c: Palette): void {
    this.cercle(p, 0.6, c, 1.2);
    this.colonne(p, 0.36, h * 1.7, c, 1);
    this.eclairer(p, c[1], 3.5);
    this.t.particules.emettre({ grain: 'magie', en: V(p.x, this.t.sol + 0.08, p.z), nombre: 24, couleur: c[1], couleur2: c[0], rayon: 0.26, vitesse: 0.1, vers: V(0, 0.95, 0), duree: 1.1, taille: 0.1, etale: 0.4 });
  }

  /** Maléfice : la brume s'enroule et serre. */
  maudire(p: THREE.Vector3, h: number, c: Palette): void {
    this.cercle(p, 0.55, c, 1.1);
    const en = V(p.x, this.t.sol + h * 0.35, p.z);
    this.eclairer(p, c[1], 3);
    this.t.particules.emettre({ grain: 'fumee', en, nombre: 22, couleur: c[2], couleur2: new THREE.Color(c[1]).lerp(new THREE.Color(0x9a9aa6), 0.7), rayon: 0.32, vitesse: 0.22, vers: V(0, 0.2, 0), duree: 1.7, taille: 0.42, etale: 0.3 });
    this.t.particules.emettre({ grain: 'magie', en, nombre: 12, couleur: c[1], couleur2: c[0], rayon: 0.4, vitesse: 0.15, vers: V(0, -0.35, 0), duree: 0.9, taille: 0.08, etale: 0.3 });
  }

  /* ── Les gestes des sorts (voir sorts.ts) ── */

  /** Des brins montent en vrille autour du corps. */
  vrille(p: THREE.Vector3, haut: number, c: Palette, duree = 1.3, r = 0.42): void {
    void this.peindre('vrille', p.clone().setY(this.t.sol + haut / 2), { r, ry: haut / 2, duree, c, avance: 0.2 });
    this.t.particules.emettre({ grain: 'magie', en: V(p.x, this.t.sol + 0.1, p.z), nombre: 14, couleur: c[1], couleur2: c[0], rayon: 0.3, vitesse: 0.25, vers: V(0, 1.1, 0), duree: 1, taille: 0.075, etale: 0.5 });
  }

  /** Un nuage se forme au-dessus d'elle, et il pleut là, nulle part ailleurs. */
  averse(p: THREE.Vector3, h: number, c: Palette, duree = 1.9): void {
    const haut = h + 0.75;
    void this.peindre('averse', p.clone().setY(this.t.sol + haut / 2), { r: 0.52, ry: haut / 2, duree, c, avance: 0.25 });
    this.t.particules.emettre({ grain: 'etincelle', en: V(p.x, this.t.sol + 0.03, p.z), nombre: 26, couleur: 0x8fd0f0, couleur2: 0xffffff, rayon: 0.32, vitesse: 0.25, vers: V(0, 0.75, 0), gravite: -4.5, duree: 0.34, taille: 0.035, etale: duree * 0.75 });
  }

  /** La lumière descend du ciel sur elle. */
  rayons(p: THREE.Vector3, haut: number, c: Palette, duree = 1.6): void {
    void this.peindre('rayons', p.clone().setY(this.t.sol + haut / 2), { r: 0.75, ry: haut / 2, duree, c, avance: 0.1 });
    this.cercle(p, 0.55, c, duree);
    this.eclairer(p, c[1], 4, 2.4);
  }

  /** Une protection se referme : on la voit un instant tout entière. */
  bulle(p: THREE.Vector3, h: number, c: Palette, duree = 1.4): void {
    const r = Math.max(0.36, h * 0.62);
    void this.peindre('bulle', p.clone().setY(this.t.sol + h * 0.5), { r, duree, c, avance: 0.45 });
  }

  /** Une fumée épaisse à hauteur d'yeux. */
  voiler(p: THREE.Vector3, y: number, couleur: number, couleur2: number, nombre: number): void {
    this.t.particules.emettre({ grain: 'fumee', en: V(p.x, this.t.sol + y, p.z + 0.08), nombre, couleur, couleur2, rayon: 0.24, vitesse: 0.3, vers: V(0, 0.1, 0), duree: 1.5, taille: 0.34, etale: 0.4 });
  }

  /** La rosée : des perles qui descendent lentement et s'éteignent en touchant. */
  perler(p: THREE.Vector3, h: number, c: Palette): void {
    this.t.particules.emettre({ grain: 'eclat', en: V(p.x, this.t.sol + h * 1.15, p.z), nombre: 26, couleur: c[1], couleur2: c[0], rayon: 0.32, vitesse: 0.08, vers: V(0, -h * 0.55, 0), duree: 1.5, taille: 0.13, etale: 0.6 });
    this.t.particules.emettre({ grain: 'fumee', en: V(p.x, this.t.sol + h * 0.4, p.z), nombre: 7, couleur: 0xcfeee6, couleur2: c[1], rayon: 0.25, vitesse: 0.1, duree: 1.2, taille: 0.4 });
    this.eclairer(p, c[1], 2.4, 3);
  }

  /** Ce qui tombe sans bruit : pétales, plumes. */
  neiger(p: THREE.Vector3, h: number, couleur: number, couleur2: number): void {
    this.t.particules.emettre({ grain: 'feuille', en: V(p.x, this.t.sol + h + 0.35, p.z), nombre: 16, couleur, couleur2, rayon: 0.34, vitesse: 0.12, vers: V(0, -0.55, 0), duree: 1.9, taille: 0.075, etale: 0.7 });
    this.t.particules.emettre({ grain: 'magie', en: V(p.x, this.t.sol + h * 0.6, p.z), nombre: 12, couleur: couleur2, couleur2: couleur, rayon: 0.32, vitesse: 0.08, vers: V(0, 0.25, 0), duree: 1.4, taille: 0.08, etale: 0.5 });
  }

  /** Les feuilles tourbillonnent autour d'elle. */
  effeuiller(p: THREE.Vector3, h: number): void {
    for (const [i, a] of [0, 2.1, 4.2].entries()) {
      const d = V(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
      this.t.particules.emettre({ grain: 'feuille', en: V(p.x + d.x, this.t.sol + 0.15 + (h * i) / 3, p.z + d.z), nombre: 9, couleur: 0x5f9a2c, couleur2: 0xb8c84a, rayon: 0.12, vitesse: 0.3, vers: V(-d.z * 1.5, 0.55, d.x * 1.5), duree: 1.5, taille: 0.085, etale: 0.35 });
    }
  }

  /** La nappe de brume qui rampe à hauteur de genou. */
  napper(p: THREE.Vector3, c: Palette): void {
    const en = V(p.x, this.t.sol + 0.12, p.z);
    for (const s of [-1, 1]) this.t.particules.emettre({ grain: 'fumee', en, nombre: 11, couleur: c[2], couleur2: c[1], rayon: 0.42, vitesse: 0.12, vers: V(0.4 * s, 0.03, 0), duree: 2.4, taille: 0.62, etale: 0.4 });
    this.t.particules.emettre({ grain: 'magie', en, nombre: 8, couleur: c[1], couleur2: c[0], rayon: 0.4, vitesse: 0.06, vers: V(0, 0.12, 0), duree: 1.6, taille: 0.06, etale: 0.5 });
  }

  /** L'eau gicle autour des pieds. */
  eclabousser(p: THREE.Vector3, c: Palette): void {
    this.onde(p, 0.75, c, 0.6);
    this.t.particules.emettre({ grain: 'etincelle', en: V(p.x, this.t.sol + 0.05, p.z), nombre: 24, couleur: c[1], couleur2: c[0], rayon: 0.2, vitesse: 0.9, vers: V(0, 1.5, 0), gravite: -5.5, duree: 0.6, taille: 0.055 });
  }

  /** Les armes rougissent, crachent des étincelles et reprennent leur gris. */
  tremper(p: THREE.Vector3, h: number): void {
    const en = V(p.x, this.t.sol + h * 0.62, p.z + 0.05);
    this.eclairer(en, FEU[1], 7, 3.5);
    for (const s of [0, 0.22]) void this.t.attendre(s).then(() => {
      this.filantes.gerbe(en, 16, 2.4, FEU[1]);
      this.flash(en, 0.3, FEU, 0.16);
    });
    this.t.particules.emettre({ grain: 'etincelle', en, nombre: 18, couleur: FEU[1], couleur2: FEU[0], rayon: 0.18, vitesse: 1, vers: V(0, 0.8, 0), gravite: -4, duree: 0.7, taille: 0.05 });
    this.t.particules.emettre({ grain: 'fumee', en, nombre: 8, couleur: 0xb8b2aa, couleur2: 0x7d7770, rayon: 0.16, vitesse: 0.2, vers: V(0, 0.7, 0), duree: 1.3, taille: 0.3, etale: 0.45 });
  }

  /** Des plaques d'écorce viennent se poser sur elle. */
  ecorcer(p: THREE.Vector3, h: number): void {
    this.cercle(p, 0.52, [0xffe6b0, 0xa8783a, 0], 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      this.t.particules.emettre({ grain: 'debris', en: V(p.x + x * 0.62, this.t.sol + h * alea(0.15, 0.85), p.z + z * 0.62), nombre: 7, couleur: 0x9a7040, couleur2: 0x5d4426, rayon: 0.07, vitesse: 0.06, vers: V(-x * 0.62, 0.12, -z * 0.62), duree: 0.9, taille: 0.042, etale: 0.35 });
    }
    this.t.particules.emettre({ grain: 'poussiere', en: V(p.x, this.t.sol + 0.1, p.z), nombre: 9, couleur: 0x9a8058, rayon: 0.3, vitesse: 0.25, vers: V(0, 0.35, 0), duree: 1.1, taille: 0.3 });
  }

  /** Un flot court au ras du sol, de l'un à l'autre. */
  async courir(de: THREE.Vector3, l: readonly THREE.Vector3[], c: Palette): Promise<void> {
    let ici = V(de.x, this.t.sol + 0.12, de.z);
    for (const p of l) {
      const vers = V(p.x, this.t.sol + 0.12, p.z);
      const d = ici.distanceTo(vers);
      await Promise.all([-0.09, 0, 0.09].map((e) => this.voler(ici.clone().setZ(ici.z + e), vers.clone().setZ(vers.z + e), 0.04 + Math.abs(e) * 0.5, 0.1 + d * 0.055, { large: 0.075, c, long: 0.7 }, (q) => {
        if (e === 0) this.t.particules.emettre({ grain: 'etincelle', en: q, nombre: 2, couleur: c[1], couleur2: c[0], rayon: 0.08, vitesse: 0.5, vers: V(0, 0.8, 0), gravite: -4, duree: 0.45, taille: 0.045 });
      })));
      ici = vers;
    }
  }

  /** De la fontaine partent autant d'arcs que de troupes. */
  async jaillir(de: THREE.Vector3, l: readonly THREE.Vector3[], c: Palette): Promise<void> {
    const h = de.clone().setY(this.t.sol + 1.5);
    await this.t.attendre(0.35);
    await Promise.all(l.map((p, i) => this.t.attendre(i * 0.05).then(() => this.voler(h, V(p.x, this.t.sol + 0.5, p.z), 0.7, 0.55, { large: 0.09, c, long: 0.5 }, () => undefined))));
  }

  /** La chouette passe au-dessus des siens, sans un bruit. */
  async planer(de: THREE.Vector3, au: THREE.Vector3, c: Palette): Promise<void> {
    const [a, b] = [V(de.x, this.t.sol + 1.7, de.z), V(au.x + (au.x - de.x) * 0.25, this.t.sol + 1.45, au.z)];
    let t = 0;
    const vol = this.peindre('oiseau', a, { r: 0.95, ry: 0.95, duree: 1.15, c, avance: 0.3, suit: (m, k) => {
      const x = k * k * (3 - 2 * k);
      m.position.lerpVectors(a, b, x);
      m.position.y -= Math.sin(x * Math.PI) * 0.45;
      if (++t % 3 === 0) this.t.particules.emettre({ grain: 'feuille', en: m.position, nombre: 1, couleur: 0xf4f0e4, couleur2: 0xb8b4c8, rayon: 0.25, vitesse: 0.08, vers: V(0, -0.4, 0), duree: 1.6, taille: 0.07 });
    } });
    await this.t.attendre(0.75);
    void vol;
  }

  /** Deux ombres se croisent et repartent avec le corps de l'autre. */
  async croiser(l: readonly THREE.Vector3[], c: Palette): Promise<void> {
    const [a, b] = l;
    if (!a || !b) return;
    for (const p of [a, b]) this.trace(p, 0.5, [0, 0, 0x0c0a14], 2.4);
    const [x, y] = [a, b].map((p) => V(p.x, this.t.sol + 0.35, p.z)) as [THREE.Vector3, THREE.Vector3];
    const d = 0.35 + x.distanceTo(y) * 0.07;
    const fil = (de: THREE.Vector3, vers: THREE.Vector3, haut: number): Promise<void> => this.voler(de, vers, haut, d, { large: 0.16, c, long: 0.55 }, (p) => {
      this.t.particules.emettre({ grain: 'fumee', en: p, nombre: 1, couleur: 0x181424, couleur2: 0x3a3060, rayon: 0.08, vitesse: 0.1, duree: 0.9, taille: 0.42 });
    });
    await Promise.all([fil(x, y, 0.9), fil(y, x, 0.25)]);
  }

  /** Ce qui dure : une bulle qui reste autour d'elle, jusqu'à ce qu'on la retire. */
  garder(groupe: THREE.Object3D, h: number, c: Palette): () => void {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(PLAN, toile('bulle'));
    const u = m.material.uniforms;
    m.frustumCulled = false;
    m.renderOrder = 9;
    m.position.y = h * 0.5;
    u['uCadre']!.value.setScalar(Math.max(0.36, h * 0.62));
    u['uAvance']!.value = 0.45;
    u['g']!.value = Math.random() * 50;
    /* bien plus pâle que la même au moment du sort : elle est là tout le combat */
    ['c1', 'c2', 'c3'].forEach((n, i) => u[n]!.value.set(c[i as 0]).multiplyScalar(0.6));
    groupe.add(m);
    void this.t.tween(0.4, (k) => (u['k']!.value = k * 0.3), false);
    return () => void this.t.tween(0.4, (k) => (u['k']!.value = 0.72 + k * 0.28), false).then(() => {
      m.removeFromParent();
      m.material.dispose();
    });
  }
}

const RIEN = new THREE.Matrix4().makeScale(0, 0, 0);
