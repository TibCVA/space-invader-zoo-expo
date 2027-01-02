/**
 * Les lumières des gestes de la carte : porte qui s'ouvre, flaque de clarté sur le
 * seuil, rayon, onde, cercle de sort, coffre. Une dizaine de toiles recyclées, un seul
 * programme, aucune lampe : au repos, rien n'est dessiné.
 */
import * as THREE from 'three';
import type { FicheBatie } from '../rendu/batisse.js';
import { communs, GLSL_BRUIT, vue } from '../rendu/communs.js';
import { RELIEF } from '../rendu/modeles.js';

const GENRES = ['porte', 'coffre', 'nappe', 'onde', 'cercle', 'rayon'] as const;
export type Genre = (typeof GENRES)[number];
/** Porte peinte : gauche, bas, largeur, hauteur (parts de l'image) ; 0 lueur seule, 1 ou 2 vantaux, 3 herse. */
export type Porte = readonly [number, number, number, number, 0 | 1 | 2 | 3];

export interface Geste {
  /** le dessin sur lequel se joue la porte ou le couvercle ; sinon un point du sol */
  sur?: THREE.Mesh;
  en?: THREE.Vector3;
  couleur: number;
  duree: number;
  /** largeur, et hauteur du rayon ou longueur de la nappe */
  taille?: readonly [number, number];
  porte?: Porte;
}

const NOMBRE = 14;
const HAUT = new THREE.Vector3(0, 1, 0);

const SOMMET = /* glsl */ `
${RELIEF.sommetDecl} uniform float uGenre,uMarge,uAzimut,uBati; uniform vec4 uPorte; uniform vec2 uDim,uTaille; varying vec2 vP;
void main(){ vP=position.xy*uMarge; vec4 m; float avance=.45;
  if(uBati>.5){ m=modelMatrix*vec4(vP.x*uDim.x,(vP.y+.5)*uDim.y,0.,1.); avance=.1; }
  else if(uGenre<1.5){ vec2 q=uPorte.xy+uPorte.zw*(vP+.5); vec2 r=texture2D(uRelief,q).rg;
    vec3 l=vec3((q.x-.5)*uDim.x,.47*uDim.y,0.)+HAUT_T*(q.y-.5)*uDim.y+FACE_T*(r.r-.5)*.3*smoothstep(0.,.5,r.g); m=modelMatrix*vec4(l,1.); avance=.12; }
  else if(uGenre<4.5){ vec2 p=uGenre<2.5?vec2(vP.x*uTaille.x,(.5-vP.y)*uTaille.y):vP*uTaille.x; float c=cos(uAzimut),s=sin(uAzimut); m=modelMatrix*vec4(p.x*c+p.y*s,0.,p.y*c-p.x*s,1.); }
  else { m=modelMatrix*vec4(0.,0.,0.,1.); m.xyz+=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*vP.x*uTaille.x+vec3(0.,1.,0.)*(vP.y+.5)*uTaille.y; }
  /* un peu devant ce qu'elle éclaire, sans changer de place à l'écran */
  vec4 v=viewMatrix*m; gl_Position=projectionMatrix*v; vec4 d=projectionMatrix*vec4(v.xy,v.z+avance,1.); gl_Position.z=d.z/d.w*gl_Position.w; }`;

const TEINTE = /* glsl */ `
varying vec2 vP; uniform float uGenre,uK,uVantaux,uT,uNuit,uBati; uniform vec4 uPorte; uniform vec2 uDim,uTaille; uniform vec3 uCouleur; uniform sampler2D map; ${GLSL_BRUIT}
const float PI=3.14159;
float trait(float x,float w){ float f=fwidth(x); return smoothstep(w+f,w,abs(x)); }
/* au bord d'une toile, le lissage lit un cheveu au-dehors : tout ce qui se met en puissance est borné, sinon l'iPhone invente un éclair */
/* un vantail de planches ferré, pour les portes en volume */
vec3 vantail(vec2 q){ float n=q.x*4.; float j=smoothstep(.02,.1,min(fract(n),1.-fract(n))); vec3 b=vec3(.2,.095,.035)*(.75+.5*hachage(vec2(floor(n),3.)))*(.8+.35*bruit(vec2(q.x*30.,q.y*4.)))*mix(.35,1.,j); float f=min(abs(q.y-.24),abs(q.y-.7)); return mix(vec3(.03,.032,.038),b,smoothstep(.035,.05,f))*mix(1.,.4,uNuit); }
vec3 peint(vec2 q){ if(uBati>.5) return vantail(q); return texture2D(map,q).rgb*mix(1.,.45,uNuit); }
vec4 porte(){ float k=smoothstep(0.,.16,uK)*(1.-smoothstep(.76,1.,uK)); vec2 s=vP+.5; float feu=.9+.1*sin(uT*13.)*sin(uT*7.3);
  float d=length(max(abs(vP)-.5,0.)*uPorte.zw*uDim); vec3 c=uCouleur*(exp(-d*17.)*.8+exp(-d*5.5)*.26)*k*feu*smoothstep(uBati>.5?.5:uDim.x*.42,0.,d);
  if(uVantaux<.5) return vec4(c*.5+uCouleur*exp(-dot(vP,vP)*6.)*k*.7*feu,0.);
  float arche=smoothstep(.5,.44,abs(vP.x))*smoothstep(0.,.03,s.y)*smoothstep(0.,.05,1.-pow(abs(vP.x)*2.,4.)*.22-s.y); if(arche<=0.) return vec4(c,0.);
  vec3 fond=uCouleur*mix(2.1,.75,s.y)*feu; vec2 q; float la;
  if(uVantaux>2.5){ q=vec2(s.x,s.y-k*.8); la=step(0.,q.y); }
  else { float x=uVantaux<1.5?s.x:min(s.x,1.-s.x)*2.; float w=1.-k*.78; float f=x/w; la=step(x,w); float y=.5+(s.y-.5)*(1.+k*.3*f); la*=step(0.,y)*step(y,1.); q=vec2(uVantaux<1.5?f:s.x<.5?f*.5:1.-f*.5,y); }
  vec3 bois=peint(uPorte.xy+uPorte.zw*clamp(q,0.,1.))*(1.-k*.45); float a=arche*smoothstep(0.,.08,k);
  return vec4(mix(fond,bois,la)*a+c*(1.-a),a); }
float couture(float x){ return x<.34?mix(.56,.43,smoothstep(.14,.34,x)):mix(.43,.57,(x-.34)/.52); }
vec4 coffre(){ vec2 q=vP+.5; float k=smoothstep(0.,.22,uK); k+=sin(min(uK*7.,PI))*.22*step(uK,.45); float fin=1.-smoothstep(.8,1.,uK); float j=couture(q.x); float t=q.y-j; float jeu=k*.2;
  vec4 r=vec4(0.); vec4 bas=texture2D(map,q); bas.a*=step(q.y,j)*step(0.,q.x)*step(q.x,1.)*step(0.,q.y);
  vec2 h=vec2(q.x,j+(t-jeu)/(1.-k*.26)); vec4 haut=texture2D(map,h); haut.a*=step(jeu,t)*step(h.y,1.)*step(0.,q.x)*step(q.x,1.);
  float dans=smoothstep(.12,.2,q.x)*smoothstep(.88,.8,q.x)*step(-.015,t)*step(t,jeu+.02); float or=.7+.6*bruit(q*34.+uT*.6);
  float lum=mix(1.05,.5,uNuit); r=vec4(uCouleur*mix(1.7,.8,clamp(t/(jeu+.01),0.,1.))*or,1.)*dans; r=mix(r,vec4(bas.rgb*lum+uCouleur*.5*k*smoothstep(-.16,0.,t),1.),step(.42,bas.a)); r=mix(r,vec4(haut.rgb*lum*(1.-k*.25)+uCouleur*.55*k*smoothstep(jeu+.16,jeu,t),1.),step(.42,haut.a));
  /* la gerbe d'or qui sort de la fente */
  vec2 g=vec2(q.x-.5,max(t,0.)); float ang=atan(g.x,g.y+.12); float rais=.45+.55*bruit(vec2(ang*7.,uT*1.4)); vec3 gl=uCouleur*exp(-length(g*vec2(1.,.8))*4.4)*rais*k*1.5*step(-.02,t);
  return vec4((r.rgb+gl)*fin,r.a*fin); }
vec4 nappe(){ float k=smoothstep(.02,.2,uK)*(1.-smoothstep(.74,1.,uK)); float y=clamp(.5-vP.y,0.,1.); float x=abs(vP.x)*2.; float w=mix(.2,.98,pow(y,.8)); float i=smoothstep(w,w*.35,x)*pow(1.-y,1.35)*smoothstep(0.,.04,y);
  i*=.86+.14*bruit(vec2(atan(vP.x,y+.15)*14.,uT*1.5)); return vec4(uCouleur*i*k*1.05,0.); }
vec4 onde(){ vec2 p=vP*2.; float d=length(p); float a=atan(p.y,p.x); float R=1.-pow(1.-uK,2.6); d+=(bruit(vec2(a*3.,uK*4.))-.5)*.07*R; float e=1.-uK;
  float e1=(d-R*.9)/(.03+.05*R), e2=(d-R*.62)/.05; float i=exp(-e1*e1)*1.7+exp(-e2*e2)*.55+smoothstep(0.,R*.9,d)*step(d,R*.9)*.34; return vec4(uCouleur*i*e*sqrt(e),0.); }
vec4 cercle(){ vec2 p=vP*2.; float g=1.-pow(1.-clamp(uK/.28,0.,1.),3.); float d=length(p)/max(g,.02); float a=atan(p.y,p.x); float vie=smoothstep(0.,.06,uK)*(1.-smoothstep(.72,1.,uK)); float t=uT*.9; if(d>1.05) return vec4(0.);
  float i=trait(d-.96,.014)+trait(d-.76,.009)+trait(d-.3,.008)*.8;
  /* vingt signes entre les deux anneaux */
  float n=(a+t*.5)/(2.*PI)*20.; vec2 c=vec2(fract(n)-.5,(d-.86)/.17); float h=hachage(vec2(floor(mod(n,20.)),3.)); float sg=max(trait(c.x-(h-.5)*.36,.045)*step(abs(c.y),.34),trait(c.y-(h-.5)*.5,.05)*step(abs(c.x),.26)); sg=max(sg,trait(length(c-vec2(0.,(h-.5)*.3))-.17,.035)*step(.45,h)); i+=sg*step(abs(c.y),.45);
  /* l'étoile à six branches tourne à contresens */
  for(int j=0;j<2;j++){ float b=1e3; for(int m=0;m<3;m++){ float q=-t*.7+float(m)*2.0944+float(j)*1.0472; b=min(b,.38*g-dot(p,vec2(cos(q),sin(q)))); } i+=trait(b/g,.011)*.9*step(d,.78); }
  float eclair=exp(-pow((uK-.3)/.07,2.)); return vec4(uCouleur*(i*1.75*(1.+eclair*1.6)+exp(-d*d*3.4)*(.3+eclair*.9))*vie,0.); }
vec4 rayon(){ float x=vP.x*2.,y=clamp(vP.y+.5,0.,1.); float vie=smoothstep(0.,.14,uK)*(1.-smoothstep(.55,1.,uK)); float l=mix(1.,.45,uK); x/=l; float st=.55+.75*bruit(vec2(x*5.,y*2.6-uT*1.9)); float i=(exp(-x*x*9.)*.55*st+exp(-x*x*90.)*.8)*pow(1.-y,1.1);
  i+=exp(-(x*x*7.+(y-.07)*(y-.07)*260.))*.8; i*=smoothstep(0.,.05,y); return vec4(uCouleur*i*vie*smoothstep(1.,.8,abs(vP.x*2.)),0.); }
void main(){ gl_FragColor=uGenre<.5?porte():uGenre<1.5?coffre():uGenre<2.5?nappe():uGenre<3.5?onde():uGenre<4.5?cercle():rayon(); }`;

interface Toile {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  t: number;
  duree: number;
}

export class Effets {
  private readonly geo = new THREE.PlaneGeometry(1, 1, 14, 14);
  private readonly toiles: Toile[] = [];
  private readonly suite: { dans: number; faire: () => void }[] = [];

  constructor(private readonly scene: THREE.Scene) {
    const vide = new THREE.Texture();
    for (let i = 0; i < NOMBRE; i++) {
      const u = { uT: communs.uT, uBruit: communs.uBruit, uNuit: communs.uNuit, uGenre: { value: 3 }, uK: { value: 0 }, uMarge: { value: 1 }, uAzimut: { value: 0 }, uBati: { value: 0 }, uVantaux: { value: 0 }, uPorte: { value: new THREE.Vector4(0, 0, 1, 1) }, uDim: { value: new THREE.Vector2(1, 1) }, uTaille: { value: new THREE.Vector2(0, 0) }, uCouleur: { value: new THREE.Color() }, map: { value: vide }, uRelief: { value: vide } };
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: SOMMET, fragmentShader: TEINTE });
      const mesh = new THREE.Mesh(this.geo, m);
      mesh.frustumCulled = false;
      /* la première, nulle en taille, vit le temps d'être dessinée : le programme se compile sous l'écran de chargement */
      mesh.visible = i === 0;
      scene.add(mesh);
      this.toiles.push({ mesh, t: 0, duree: i === 0 ? 0.5 : 0 });
    }
  }

  /** Quelque chose se joue encore : un clic peut presser. */
  get actifs(): boolean {
    return this.suite.length > 0 || this.toiles.some((q) => q.mesh.visible);
  }

  jouer(genre: Genre, g: Geste): void {
    /* toutes prises : la plus avancée laisse sa place */
    const q = this.toiles.find((x) => !x.mesh.visible) ?? this.toiles.reduce((a, b) => (b.t > a.t ? b : a));
    const u = q.mesh.material.uniforms;
    const p = g.porte;
    q.t = 0;
    q.duree = g.duree;
    u['uGenre']!.value = GENRES.indexOf(genre);
    u['uK']!.value = 0;
    /* la lueur déborde largement d'une petite porte ; le couvercle, un peu du coffre */
    u['uMarge']!.value = genre === 'porte' ? 1 + 0.9 / Math.max(0.05, Math.min(p?.[2] ?? 1, p?.[3] ?? 1)) : genre === 'coffre' ? 1.7 : 1;
    (u['uCouleur']!.value as THREE.Color).set(g.couleur);
    (u['uTaille']!.value as THREE.Vector2).set(g.taille?.[0] ?? 1, g.taille?.[1] ?? 1);
    (u['uPorte']!.value as THREE.Vector4).set(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 1, p?.[3] ?? 1);
    u['uVantaux']!.value = p?.[4] ?? 0;
    const batie = (g.sur?.userData['bati'] as FicheBatie | undefined)?.portes?.[0];
    q.mesh.userData['peint'] = Boolean(g.sur) && !batie;
    u['uBati']!.value = batie ? 1 : 0;
    if (g.sur && batie) {
      /* la porte du modèle : on se cale juste devant ses planches */
      const k = g.sur.scale.x;
      const [x, y, z, l, h, cap] = batie;
      u['uVantaux']!.value = l > h * 0.72 ? 2 : 1;
      u['uMarge']!.value = 1 + 0.55 / Math.max(0.05, Math.min(l, h) * k);
      (u['uPorte']!.value as THREE.Vector4).set(0, 0, 1, 1);
      (u['uDim']!.value as THREE.Vector2).set(l * k, h * k);
      q.mesh.position.set(x, y, z + 0.02).multiplyScalar(k).applyAxisAngle(HAUT, g.sur.rotation.y).add(g.sur.position);
      q.mesh.rotation.set(0, g.sur.rotation.y + cap, 0);
      q.mesh.scale.setScalar(1);
      g.sur.parent?.add(q.mesh);
    } else if (g.sur) {
      const t = (g.sur.material as THREE.MeshStandardMaterial).map!;
      const im = t.image as HTMLImageElement;
      const c = Math.max(im.width, im.height);
      u['map']!.value = t;
      u['uRelief']!.value = g.sur.userData['relief'];
      (u['uDim']!.value as THREE.Vector2).set(im.width / c, im.height / c);
      q.mesh.position.copy(g.sur.position);
      q.mesh.rotation.copy(g.sur.rotation);
      q.mesh.scale.copy(g.sur.scale);
      g.sur.parent?.add(q.mesh);
    } else {
      q.mesh.position.copy(g.en!);
      q.mesh.rotation.set(0, 0, 0);
      q.mesh.scale.setScalar(1);
      this.scene.add(q.mesh);
    }
    q.mesh.renderOrder = genre === 'porte' || genre === 'coffre' ? 6 : 6.5;
    q.mesh.visible = true;
  }

  /** Un temps plus tard, au même tempo que le reste : un clic qui presse presse aussi cela. */
  puis(dans: number, faire: () => void): void {
    this.suite.push({ dans, faire });
  }

  animer(dt: number): void {
    for (let i = this.suite.length - 1; i >= 0; i--) {
      const s = this.suite[i]!;
      if ((s.dans -= dt) > 0) continue;
      this.suite.splice(i, 1);
      s.faire();
    }
    for (const q of this.toiles) {
      if (!q.mesh.visible) continue;
      q.t += dt / q.duree;
      const u = q.mesh.material.uniforms;
      u['uK']!.value = Math.min(1, q.t);
      u['uAzimut']!.value = vue.azimut;
      if (q.t < 1) continue;
      q.mesh.visible = false;
      this.scene.add(q.mesh);
    }
  }

  liberer(): void {
    this.suite.length = 0;
    this.geo.dispose();
    for (const q of this.toiles) q.mesh.material.dispose();
  }
}
