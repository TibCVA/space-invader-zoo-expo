/**
 * Figurines : les créatures et les héros s'animent dans le shader de sommets.
 * Chaque morphologie décrit où sont les pattes, les bras, les ailes, la tête ;
 * la marche, l'assaut, le recul et la mort s'en déduisent. Aucun squelette à
 * charger, un coût processeur nul, et la même matière pour toutes les poses.
 */
import * as THREE from 'three';
import { charger, RELIEF, type Modele } from './modeles.js';
import { communs, habiller, vue } from './communs.js';

export type Allure = 'bipede' | 'robe' | 'quadrupede' | 'cavalier' | 'aile' | 'rapace' | 'serpent' | 'colosse';

export interface Morphologie {
  allure: Allure;
  /** hauteur dans le monde (case = 1) */
  hauteur: number;
  /** rotation du modèle pour que l'avant regarde +Z, en radians */
  avant?: number;
  vol?: number;
}

const DECL = /* glsl */ `
uniform float uH,uGraine,uPhase,uMarche,uAssaut,uTir,uCoup,uMort,uVivant,uVol; uniform vec3 uBoite; varying float vHaut;
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
void tourner(inout vec3 p,inout vec3 n,vec2 piv,float a,int axe){ mat2 m=rot(a);
  if(axe==0){ p.yz=m*(p.yz-piv)+piv; n.yz=m*n.yz; } else if(axe==1){ p.xz=m*(p.xz-piv)+piv; n.xz=m*n.xz; } else { p.xy=m*(p.xy-piv)+piv; n.xy=m*n.xy; } }
`;

/* p : position normalisée par la hauteur (y 0..1), avant = +Z ; vie : respiration de repos */
const CORPS: Record<Allure, string> = {
  bipede: `
    float jambe=smoothstep(.46,.30,p.y); float cote=p.x>0.?1.:-1.; float bras=smoothstep(.13,.20,abs(p.x))*smoothstep(.36,.5,p.y)*smoothstep(.86,.76,p.y);
    tourner(p,n,vec2(.47,0.),sin(uPhase+(cote>0.?0.:3.1416))*.62*uMarche*jambe,0);
    tourner(p,n,vec2(.78,0.),(sin(uPhase+(cote>0.?3.1416:0.))*.35*uMarche-uAssaut*1.15*step(0.,-cote*1.)-uTir*.25)*bras,0);
    float buste=smoothstep(.42,.62,p.y); tourner(p,n,vec2(0.),(uAssaut*.38+sin(uPhase)*.07*uMarche+vie*.018)*buste,1); tourner(p,n,vec2(.45,0.),(uAssaut*.24-uCoup*.32+uMarche*.07-uTir*.12)*buste,0);
    p.y+=abs(sin(uPhase))*.03*uMarche+vie*.006*buste; p.z+=uAssaut*.12;`,
  robe: `
    float bas=smoothstep(.5,.0,p.y); float cote=p.x>0.?1.:-1.; float bras=smoothstep(.12,.2,abs(p.x))*smoothstep(.36,.5,p.y)*smoothstep(.88,.76,p.y);
    p.x+=sin(uPhase*.5+p.y*5.)*.035*uMarche*bas; p.z+=(sin(uPhase+p.x*9.)*.05-.05)*uMarche*bas; p.xz*=1.+bas*vie*.02;
    tourner(p,n,vec2(.78,0.),-(uAssaut*1.05+uTir*.7)*step(0.,-cote)*bras,0); float buste=smoothstep(.4,.62,p.y); tourner(p,n,vec2(0.),(uAssaut*.4+vie*.02)*buste,1); tourner(p,n,vec2(.42,0.),(uAssaut*.2-uCoup*.3)*buste,0); p.y+=abs(sin(uPhase))*.014*uMarche; p.z+=uAssaut*.1;`,
  quadrupede: `
    float jambe=smoothstep(.50,.22,p.y); float cote=p.x>0.?0.:3.1416; float av=p.z>0.?0.:2.3; float piv=p.z>0.?uBoite.z*.27:-uBoite.z*.27;
    tourner(p,n,vec2(.5,piv),sin(uPhase+cote+av)*.55*uMarche*jambe,0); float tete=smoothstep(uBoite.z*.18,uBoite.z*.42,p.z)*smoothstep(.3,.55,p.y); tourner(p,n,vec2(.6,uBoite.z*.2),(vie*.05+uAssaut*.35-uCoup*.2+sin(uPhase)*.06*uMarche)*tete,0);
    float queue=smoothstep(-uBoite.z*.3,-uBoite.z*.5,p.z); p.x+=sin(uT*2.1+p.z*4.)*.05*queue; tourner(p,n,vec2(.35,-uBoite.z*.3),sin(uPhase*1.)*.05*uMarche-uAssaut*.24+uCoup*.12,0); p.y+=abs(sin(uPhase))*.05*uMarche+vie*.008; p.z+=uAssaut*.24;`,
  cavalier: `
    float jambe=smoothstep(.36,.16,p.y); float cote=p.x>0.?0.:3.1416; float av=p.z>0.?0.:2.3; float piv=p.z>0.?uBoite.z*.24:-uBoite.z*.24;
    tourner(p,n,vec2(.36,piv),sin(uPhase+cote+av)*.6*uMarche*jambe,0); float haut=smoothstep(.55,.72,p.y); tourner(p,n,vec2(.52,-.03),(uAssaut*.3-uCoup*.28+sin(uPhase+.6)*.05*uMarche+vie*.015)*haut,0);
    float tete=smoothstep(uBoite.z*.2,uBoite.z*.42,p.z)*smoothstep(.75,.6,p.y)*smoothstep(.25,.42,p.y); tourner(p,n,vec2(.45,uBoite.z*.2),(vie*.05+sin(uPhase)*.08*uMarche)*tete,0); float fan=smoothstep(.72,.95,p.y)*smoothstep(.05,-.3,p.z); p.x+=sin(uT*4.+p.z*12.)*.035*fan;
    tourner(p,n,vec2(.25,-uBoite.z*.25),(sin(uPhase)*.06*uMarche-uAssaut*.26),0); p.y+=abs(sin(uPhase))*.05*uMarche+vie*.005; p.z+=uAssaut*.3;`,
  aile: `
    float aile=smoothstep(.13,.42,abs(p.x))*smoothstep(.2,.42,p.y); float s=p.x>0.?1.:-1.; float bat=sin(uT*(3.2+uMarche*5.))*(.10+.55*uMarche+.4*uAssaut)*uVol; tourner(p,n,vec2(.1*s,.55),bat*aile*s,2);
    float queue=smoothstep(-uBoite.z*.2,-uBoite.z*.5,p.z); p.x+=sin(uT*1.7+p.z*4.)*.05*queue; float tete=smoothstep(uBoite.z*.1,uBoite.z*.38,p.z)*smoothstep(.4,.62,p.y); tourner(p,n,vec2(.6,uBoite.z*.12),(vie*.06+uAssaut*.45-uCoup*.25)*tete,0);
    float jambe=smoothstep(.36,.12,p.y); p.z-=jambe*.10*uMarche*uVol; p.y+=(.22+.05*sin(uT*3.2))*uMarche*uVol+vie*.01; tourner(p,n,vec2(.4,0.),uAssaut*.28-uCoup*.2+uMarche*.14*uVol,0); p.z+=uAssaut*.26;`,
  rapace: `
    float aile=smoothstep(.10,.30,abs(p.x))*smoothstep(.12,.4,p.y)*smoothstep(.92,.7,p.y); float s=p.x>0.?1.:-1.; float ouv=(uMarche+uAssaut*.8); tourner(p,n,vec2(.10*s,.62),(ouv*1.0+sin(uT*11.)*.62*ouv)*aile*s,2); p.x+=s*aile*ouv*.16;
    float tete=smoothstep(.66,.78,p.y); tourner(p,n,vec2(0.),sin(uT*.7)*.35*tete*(1.-ouv),1); p.y+=(.28+.05*sin(uT*5.))*uMarche+vie*.008; tourner(p,n,vec2(.4,0.),uAssaut*.5-uCoup*.25+uMarche*.45,0); p.z+=uAssaut*.24;`,
  serpent: `
    float h=smoothstep(.15,.9,p.y); p.x+=sin(uT*1.3+p.y*3.2)*.045*h+sin(uPhase*.8+p.z*5.)*.07*uMarche*(1.-h*.5); p.z+=sin(uT*.9+p.y*2.4)*.04*h; tourner(p,n,vec2(.2,0.),(uAssaut*.55-uCoup*.28)*h,0); p.y+=vie*.01; p.z+=uAssaut*.12;
    float aile=smoothstep(.18,.4,abs(p.x))*smoothstep(.3,.5,p.y); float s=p.x>0.?1.:-1.; tourner(p,n,vec2(.14*s,.5),sin(uT*2.1)*.09*aile*s,2);`,
  colosse: `
    float jambe=smoothstep(.44,.26,p.y); float cote=p.x>0.?1.:-1.; float bras=smoothstep(.17,.27,abs(p.x))*smoothstep(.18,.34,p.y)*smoothstep(.95,.82,p.y); tourner(p,n,vec2(.44,0.),sin(uPhase+(cote>0.?0.:3.1416))*.42*uMarche*jambe,0);
    tourner(p,n,vec2(.80,0.),(sin(uPhase+(cote>0.?3.1416:0.))*.3*uMarche-uAssaut*1.9*step(0.,cote)-uTir*2.2*step(0.,cote)+vie*.03)*bras,0); float buste=smoothstep(.36,.6,p.y); tourner(p,n,vec2(.4,0.),(uAssaut*.35-uCoup*.18)*buste,0); tourner(p,n,vec2(0.),(sin(uPhase)*.1*uMarche-uAssaut*.35)*buste,1);
    p.y+=abs(sin(uPhase))*.022*uMarche+vie*.01*buste; p.z+=uAssaut*.1;`,
};

/**
 * Marionnettes : les peintures s'animent dans leur plan. `o` : point de la toile
 * (x −0,5..0,5, l'avant à droite ; y 0..1), `r` : sa position animée, `pr` : sa
 * profondeur, qui distingue la patte proche de la patte lointaine.
 */
const PANTIN_COMMUN = /* glsl */ `float pivoter=0.; float cape=smoothstep(-.06,-.34,o.x)*smoothstep(.1,.3,o.y); r+=vec2(sin(uT*2.6+o.y*8.),sin(uT*2.1+o.x*10.))*.011*cape*(1.+uMarche*1.8)*uVivant;`;
const PATTES = /* glsl */ `float jambe=smoothstep(.42,.08,o.y); float pas=(o.x>0.?0.:2.3); float s=mix(-1.,1.,smoothstep(.38,.62,pr)); r.x+=sin(uPhase+pas)*s*.085*jambe*uMarche; r.y+=max(0.,cos(uPhase+pas)*s)*.055*jambe*uMarche; r.y+=abs(sin(uPhase))*.045*uMarche;`;
const PANTINS: Record<Allure, string> = {
  bipede: `float jambe=smoothstep(.42,.06,o.y); float c=o.x>0.?0.:3.1416; r.x+=sin(uPhase+c)*.07*jambe*uMarche; r.y+=max(0.,cos(uPhase+c))*.06*jambe*uMarche+abs(sin(uPhase))*.03*uMarche;
    float buste=smoothstep(.3,.75,o.y); r.x+=(uMarche*.045+uAssaut*.15-uCoup*.13-uTir*.035+sin(uPhase)*.012*uMarche)*buste; r.y+=vie*.009*buste-abs(uAssaut)*.03*buste;
    float bras=smoothstep(.05,.24,o.x)*smoothstep(.28,.45,o.y)*smoothstep(.98,.8,o.y); r+=vec2(uAssaut*.12-uTir*.05,uAssaut*-.03+vie*.006)*bras; r.x+=uAssaut*.09;`,
  robe: `float bas=smoothstep(.45,.0,o.y); r.x+=(sin(uPhase*.6+o.y*7.)*.03*uMarche+sin(uT*1.5+o.x*9.)*.006)*bas; r.y+=abs(sin(uPhase))*.018*uMarche; float buste=smoothstep(.3,.75,o.y); r.x+=(uMarche*.05+uAssaut*.13-uCoup*.12)*buste; r.y+=vie*.01*buste;
    float bras=smoothstep(.05,.22,o.x)*smoothstep(.3,.5,o.y); r+=vec2(uAssaut*.1,uTir*.07+uAssaut*.02)*bras; r.x+=uAssaut*.07;`,
  quadrupede: PATTES + `pivoter=sin(uPhase+.8)*.045*uMarche-uAssaut*.2+uCoup*.12; float tete=smoothstep(.12,.36,o.x)*smoothstep(.3,.55,o.y); r+=vec2(uAssaut*.07,vie*.012-uAssaut*.05+sin(uPhase)*.012*uMarche)*tete; float queue=smoothstep(-.18,-.44,o.x); r.y+=sin(uT*2.3+o.x*9.)*.02*queue; r.y+=vie*.006*smoothstep(.2,.7,o.y); r.x+=uAssaut*.2;`,
  cavalier: PATTES + `pivoter=sin(uPhase+.8)*.05*uMarche-uAssaut*.17+uCoup*.1; float haut=smoothstep(.5,.78,o.y); r.x+=(uAssaut*.09-uCoup*.12+sin(uPhase+.5)*.014*uMarche)*haut; r.y+=vie*.007*haut; float lance=smoothstep(.16,.42,o.x)*haut; r+=vec2(uAssaut*.09,-uAssaut*.05)*lance; r.x+=uAssaut*.24;`,
  aile: `float al=smoothstep(.46,.8,o.y)*smoothstep(.16,-.14,o.x); float bat=sin(uT*(2.6+uMarche*5.4))*(.045+.24*uMarche+.2*uAssaut)*uVivant*max(uVol,.45); vec2 ep=o-vec2(.02,.5); r+=vec2(-ep.y,ep.x)*bat*al; r.y+=bat*.18*al; float queue=smoothstep(-.16,-.46,o.x)*smoothstep(.55,.3,o.y); r+=vec2(0.,sin(uT*1.9+o.x*8.)*.022)*queue;
    float tete=smoothstep(.08,.32,o.x)*smoothstep(.45,.68,o.y); r+=vec2(uAssaut*.1-uCoup*.05,vie*.012-uAssaut*.05)*tete; pivoter=-uAssaut*.24+uCoup*.12-.08*uMarche; r.y+=(.15+.045*sin(uT*4.))*uMarche*uVol+vie*.006; r.x+=uAssaut*.2;`,
  rapace: `float al=smoothstep(.42,.75,o.y)*smoothstep(.14,-.12,o.x); float bat=sin(uT*(3.+uMarche*7.))*(.05+.32*uMarche+.26*uAssaut)*uVivant; vec2 ep=o-vec2(.02,.46); r+=vec2(-ep.y,ep.x)*bat*al; r.y+=bat*.2*al; pivoter=-uAssaut*.35+uCoup*.15; r.y+=(.2+.05*sin(uT*5.))*uMarche+vie*.008; r.x+=uAssaut*.24;`,
  serpent: `float h=smoothstep(.15,.95,o.y); r.x+=sin(uT*1.4+o.y*5.)*.022*h*uVivant+sin(uPhase*.8+o.y*6.)*.05*uMarche; r.y+=sin(uT*1.1+o.x*6.)*.01*h; float gueule=h*smoothstep(-.1,.3,o.x); r+=vec2(uAssaut*.24-uCoup*.12,-uAssaut*.1+vie*.012)*gueule; r.x+=uAssaut*.1; pivoter=uCoup*.08;`,
  colosse: `float jambe=smoothstep(.42,.06,o.y); float c=o.x>0.?0.:3.1416; r.x+=sin(uPhase+c)*.055*jambe*uMarche; r.y+=max(0.,cos(uPhase+c))*.045*jambe*uMarche+abs(sin(uPhase))*.025*uMarche; pivoter=sin(uPhase)*.045*uMarche-uAssaut*.12+uCoup*.08; float bras=smoothstep(.1,.3,o.x)*smoothstep(.25,.5,o.y); r+=vec2(uAssaut*.12,-uAssaut*.16-uTir*.12+vie*.01)*bras; float buste=smoothstep(.3,.8,o.y); r.y+=vie*.012*buste; r.x+=uAssaut*(.08+.08*buste);`,
};

interface Uniformes {
  uH: THREE.IUniform<number>;
  uGraine: THREE.IUniform<number>;
  uPhase: THREE.IUniform<number>;
  uMarche: THREE.IUniform<number>;
  uAssaut: THREE.IUniform<number>;
  uTir: THREE.IUniform<number>;
  uCoup: THREE.IUniform<number>;
  uMort: THREE.IUniform<number>;
  uVivant: THREE.IUniform<number>;
  uVol: THREE.IUniform<number>;
  uBoite: THREE.IUniform<THREE.Vector3>;
  uEclat: THREE.IUniform<THREE.Vector4>;
  uLisere: THREE.IUniform<THREE.Vector4>;
  uContour: THREE.IUniform<THREE.Vector4>;
  uLivree: THREE.IUniform<THREE.Vector4>;
  uPeint: THREE.IUniform<THREE.Vector4>;
  uRelief: THREE.IUniform<THREE.Texture | null>;
  uBosse: THREE.IUniform<number>;
}

/** Un trait clair contre la silhouette, un trait sombre autour : l'un tranche sur la forêt, l'autre sur la pierre. */
const CONTOUR = /* glsl */ `if(uContour.a>0.){ vec2 ex=dFdx(vMapUv)*uContour.a,ey=dFdy(vMapUv)*uContour.a; float pr=0.,lo=0.;
  for(int i=0;i<12;i++){ float t=float(i)*.5236; vec2 o=ex*cos(t)+ey*sin(t); pr=max(pr,texture2D(map,vMapUv+o).a); lo=max(lo,texture2D(map,vMapUv+o*1.8).a); }
  float d=smoothstep(.36,.6,diffuseColor.a); pr=smoothstep(.36,.6,pr); filet=pr*(1.-d); diffuseColor=vec4(diffuseColor.rgb*d,max(diffuseColor.a,max(pr,lo))); }`;

export type Geste = 'assaut' | 'tir' | 'coup' | 'mort' | 'sort' | 'joie';

const temps = communs.uT;

/** La toile d'une créature, telle qu'une figurine la demande. */
export const peinture = (nom: string, horsCarte = false): Promise<Modele> => charger(nom, { neige: false, horsCarte });

export class Figurine {
  readonly groupe = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly u: Uniformes;
  readonly hauteur: number;
  readonly rayon: number;
  marche = false;
  private geste: { g: Geste; t: number; duree: number; impact: number; surImpact: (() => void) | null; fin: () => void } | null = null;
  private readonly graine: number;
  private vitesse = 9;
  private readonly peint: boolean;
  private readonly k: number;

  private constructor(m: Modele, private readonly morpho: Morphologie, horsCarte: boolean) {
    const t = m.boite.getSize(new THREE.Vector3());
    const k = morpho.hauteur / t.y;
    this.k = k;
    this.peint = m.peint;
    this.hauteur = morpho.hauteur;
    this.rayon = (Math.max(t.x, t.z) * k) / 2;
    this.graine = Math.random() * 20;
    this.u = {
      uH: { value: t.y },
      uGraine: { value: this.graine },
      uPhase: { value: this.graine },
      uMarche: { value: 0 },
      uAssaut: { value: 0 },
      uTir: { value: 0 },
      uCoup: { value: 0 },
      uMort: { value: 0 },
      uVivant: { value: 1 },
      uVol: { value: morpho.vol ?? 1 },
      uBoite: { value: t.clone().divideScalar(t.y) },
      uEclat: { value: new THREE.Vector4(1, 1, 1, 0) },
      uLisere: { value: new THREE.Vector4(1, 0.8, 0.3, 0) },
      uContour: { value: new THREE.Vector4(0, 0, 0, 0) },
      uLivree: { value: new THREE.Vector4(1, 1, 1, 0) },
      uPeint: { value: new THREE.Vector4(1, 1, 1, 0) },
      uRelief: { value: m.relief ?? null },
      uBosse: { value: 0.2 },
    };
    const mat = m.matiere.clone();
    const sommet = m.peint
      ? /* glsl */ `{ float vie=sin(uT*1.9+uGraine); vec2 o=vec2(uv.x-.5,uv.y); vec2 r=o; float pr=texture2D(uRelief,uv).r; ${PANTIN_COMMUN} ${PANTINS[morpho.allure]} { vec2 c=vec2(0.,.12); float a=pivoter; r=mat2(cos(a),sin(a),-sin(a),cos(a))*(r-c)+c; } vec2 dl=r-o; transformed+=vec3(dl.x,0.,0.)+HAUT_T*dl.y; vHaut=uv.y; } ${RELIEF.sommet}`
      : /* glsl */ `{ float H=uH; vec3 p=position/H; vec3 n=objectNormal; vHaut=p.y; float vie=sin(uT*1.9+uGraine)*uVivant; ${CORPS[morpho.allure]} transformed=p*H; }`;
    const habit = {
      horsCarte,
      neige: false as const,
      uniforms: this.u as unknown as Record<string, THREE.IUniform>,
      sommetDecl: m.peint ? `${DECL}${RELIEF.sommetDecl}` : DECL,
      sommet,
      ...(m.peint ? { fragNormale: RELIEF.fragNormale } : {}),
      fragDecl: (m.peint ? RELIEF.fragDecl : '') + 'uniform float uMort; uniform vec4 uEclat,uLisere,uContour,uLivree,uPeint; varying float vHaut; float bordMort,filet=0.;',
      fragCouleur: /* glsl */ `${m.peint ? CONTOUR : ''} bordMort=0.; if(uMort>.001){ float g=bruits(vMonde.xz*7.+vMonde.y*5.)*.75+vHaut*.25; float s=uMort*1.15-.06; if(g<s) discard; bordMort=smoothstep(s+.10,s,g); } ${m.peint ? '{ float mn=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)); float mx=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)); float pou=smoothstep(.08,.24,mn)*(1.-smoothstep(.14,.36,mx-mn))*smoothstep(.27,.13,vToile.y); if(pou>.2) discard; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.095,.055),pou*.9); }' : ''} if(uLivree.a>.001){ vec3 q=diffuseColor.rgb; float rouge=smoothstep(1.9,3.2,q.r/(max(q.g,q.b)+.004)); float vert=smoothstep(1.02,1.2,q.g/(max(q.r,q.b*1.15)+.002)); float et=max(rouge,vert); float l=dot(q,vec3(.5,.42,.08)); diffuseColor.rgb=mix(q*1.18,uLivree.rgb*(.12+l*4.6),et*uLivree.a); } diffuseColor.rgb=mix(pow(diffuseColor.rgb,vec3(.9))*1.08,uEclat.rgb,uEclat.a*.75);`,
      /* chez une peinture, `fr` vaut 1 sur toute partie fine : la lumière de bord s'y mêle à la couleur, sinon les jambes s'effacent */
      fragEmission: /* glsl */ `totalEmissiveRadiance+=vec3(1.,.45,.12)*bordMort*3.5+uEclat.rgb*uEclat.a*.5; { vec3 vv=normalize(cameraPosition-vMonde); float fr=${m.peint ? 'pow(1.-texture2D(uRelief,vToile).g,1.6)' : 'pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.4)'}; ${m.peint
        ? 'totalEmissiveRadiance+=uContour.rgb*filet; float al=diffuseColor.a; float bo=1.-smoothstep(.42,.42+clamp(fwidth(al)*1.3,.12,.4),al); totalEmissiveRadiance+=uLisere.rgb*uLisere.a*(bo*1.5+fr*diffuseColor.rgb*.4);'
        : 'totalEmissiveRadiance+=uLisere.rgb*fr*uLisere.a*1.6;'} totalEmissiveRadiance+=uSoleilCol*fr*${m.peint ? 'diffuseColor.rgb*.22' : '.05'}; }`,
      fragFin: 'outgoingLight=mix(outgoingLight,diffuseColor.rgb*uPeint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+uEclat.rgb*uEclat.a*.5,uPeint.a);',
    };
    if (!m.peint) mat.metalness = 0.35;
    habiller(mat, habit);
    this.mesh = new THREE.Mesh(m.geometrie, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = !m.peint;
    this.mesh.scale.setScalar(k);
    this.mesh.rotation.y = morpho.avant ?? 0;
    /* l'ombre suit la pose : matière de profondeur avec la même déformation */
    if (!m.peint) {
      const p = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      const u = this.u;
      p.customProgramCacheKey = () => `ombre-${morpho.allure}`;
      p.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u, { uT: temps });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT;\n${DECL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 objectNormal=vec3(0.,1.,0.); ${sommet} }`);
      };
      this.mesh.customDepthMaterial = p;
    }
    this.groupe.add(this.mesh);
  }

  static async creer(nom: string, morpho: Morphologie, horsCarte = false): Promise<Figurine> {
    return new Figurine(await peinture(nom, horsCarte), morpho, horsCarte);
  }

  /** Joue un geste ; la promesse se résout à sa fin, `surImpact` au moment du contact. */
  jouer(g: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    const [duree, impact] = g === 'assaut' ? [0.72, 0.42] : g === 'tir' ? [0.85, 0.5] : g === 'coup' ? [0.45, 0] : g === 'mort' ? [1.5, 0.2] : g === 'sort' ? [1, 0.5] : [1.2, 0.5];
    return new Promise((fin) => {
      this.geste?.surImpact?.();
      this.geste?.fin();
      this.geste = { g, t: 0, duree: duree / vitesse, impact, surImpact: surImpact ?? null, fin };
    });
  }

  /** Tourne la figurine ; un dessin peint, lui, reste face au spectateur et se retourne. */
  orienter(cap: number): void {
    if (!this.peint) this.groupe.rotation.y = cap;
    else {
      const s = Math.sin(cap - vue.azimut);
      if (Math.abs(s) > 0.2) this.mesh.scale.x = this.k * (s > 0 ? 1 : -1);
    }
  }

  /** Regard au repos, quand le cap ne dit ni droite ni gauche. */
  regarder(aDroite: boolean): void {
    if (this.peint) this.mesh.scale.x = this.k * (aDroite ? 1 : -1);
  }

  allonger(v: number): void {
    this.vitesse = v;
  }

  eclat(couleur: THREE.ColorRepresentation, force: number): void {
    const c = new THREE.Color(couleur);
    this.u.uEclat.value.set(c.r, c.g, c.b, force);
  }

  lisere(couleur: THREE.ColorRepresentation, force: number): void {
    const c = new THREE.Color(couleur);
    this.u.uLisere.value.set(c.r, c.g, c.b, force);
  }

  /** Un filet net tout autour de la silhouette, `epais` en points d'image : il la détache de n'importe quel fond. */
  contour(couleur: THREE.ColorRepresentation, force: number, epais: number): void {
    const c = new THREE.Color(couleur).multiplyScalar(force);
    this.u.uContour.value.set(c.r, c.g, c.b, epais);
  }

  /** Étoffes peintes aux couleurs d'une bannière. */
  livree(couleur: THREE.ColorRepresentation): void {
    const c = new THREE.Color(couleur);
    this.u.uLivree.value.set(c.r, c.g, c.b, 1);
  }

  /** Dans un décor peint : la couleur du peintre, sans soleil ni reflets. */
  peindre(teinte: THREE.Color): void {
    this.u.uPeint.value.set(teinte.r, teinte.g, teinte.b, 1);
  }

  animer(dt: number): void {
    if (this.peint) this.groupe.rotation.set(-vue.dresse, vue.azimut, 0, 'YXZ');
    const u = this.u;
    const amortir = (x: THREE.IUniform<number>, cible: number, v: number): void => {
      x.value += (cible - x.value) * Math.min(1, dt * v);
    };
    amortir(u.uMarche, this.marche ? 1 : 0, 9);
    if (u.uMarche.value > 0.01) u.uPhase.value += dt * this.vitesse;
    u.uEclat.value.w = Math.max(0, u.uEclat.value.w - dt * 3.2);
    const g = this.geste;
    if (!g) return;
    g.t += dt / g.duree;
    const t = Math.min(1, g.t);
    /* élan, frappe, retour */
    const frappe = t < 0.28 ? -0.35 * Math.sin((t / 0.28) * Math.PI * 0.5) : t < 0.46 ? -0.35 + 1.35 * ((t - 0.28) / 0.18) : 1 - THREE.MathUtils.smoothstep(t, 0.5, 1);
    if (g.g === 'assaut') u.uAssaut.value = frappe;
    else if (g.g === 'tir' || g.g === 'sort') u.uTir.value = t < 0.5 ? Math.sin(t * Math.PI) : 1 - THREE.MathUtils.smoothstep(t, 0.5, 0.95);
    else if (g.g === 'coup') u.uCoup.value = Math.sin(Math.min(1, t * 1.15) * Math.PI) * (1 - t * 0.4);
    else if (g.g === 'joie') u.uMarche.value = Math.max(u.uMarche.value, Math.sin(t * Math.PI) * 0.7);
    else if (g.g === 'mort') {
      const c = Math.min(1, t / 0.45);
      this.mesh.rotation.z = (c * c * Math.PI) / 2.15;
      u.uVivant.value = 0;
      u.uMort.value = Math.max(0, (t - 0.4) / 0.6);
    }
    if (g.surImpact && t >= g.impact) {
      g.surImpact();
      g.surImpact = null;
    }
    if (g.t >= 1) {
      this.geste = null;
      if (g.g !== 'mort') u.uAssaut.value = u.uTir.value = u.uCoup.value = 0;
      else this.groupe.visible = false;
      g.fin();
    }
  }

  liberer(): void {
    this.groupe.removeFromParent();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.geste?.fin();
    this.geste = null;
  }
}


