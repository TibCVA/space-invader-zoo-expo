/**
 * Figurines : les créatures et les héros s'animent dans le shader de sommets.
 * Chaque morphologie décrit où sont les pattes, les bras, les ailes, la tête ;
 * la marche, l'assaut, le recul et la mort s'en déduisent. Aucun squelette à
 * charger, un coût processeur nul, et la même matière pour toutes les poses.
 */
import * as THREE from 'three';
import { charger, PENTE, RELIEF, type Modele } from './modeles.js';
import { ANATOMIES, type Anatomie } from './anatomie.js';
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

/** Demi-course du pied, en part de la longueur du membre. */
export const FOULEE = 0.34;
/**
 * Marionnettes : les peintures s'animent dans leur plan. `o` : point de la toile
 * (x −0,5..0,5, l'avant à droite ; y 0..1), `r` : sa position animée. Chaque membre
 * relevé dans anatomie.ts tourne autour de sa hanche : le pied recule tant qu'il porte,
 * se lève pour revenir, et la patte entière le suit sans se déchirer.
 */
const PAS = /* glsl */ `uniform vec4 uMembre[4]; uniform vec2 uPied[4];
vec2 enjambee(vec2 o){ vec2 d=vec2(0.); float w=1e-4;
  for(int i=0;i<4;i++){ float l=uPied[i].x; if(l<=0.) break; vec2 h=uMembre[i].xy,a=uMembre[i].zw-h; float t=dot(o-h,a)/dot(a,a); float k=smoothstep(l*1.7,l*.75,length(o-h-a*clamp(t,0.,1.)))*smoothstep(.05,.95,t);
    float f=uPhase+uPied[i].y; d+=k*k*length(a)*vec2(sin(f)*${FOULEE.toFixed(2)},max(0.,cos(f))*.24); w+=k; }
  return d/w; }
`;
const PANTIN_COMMUN = /* glsl */ `float pivoter=0.; float corps=smoothstep(.06,.4,o.y); float cape=smoothstep(-.06,-.34,o.x)*smoothstep(.12,.34,o.y); r+=vec2(sin(uT*2.6+o.y*8.),sin(uT*2.1+o.x*10.))*.010*cape*(1.+uMarche*1.8)*uVivant; if(uMarche>.001) r+=enjambee(o)*uMarche*(1.-uLeger);`;
const PANTINS: Record<Allure, string> = {
  bipede: `r.y+=abs(sin(uPhase))*.028*uMarche*corps;
    float buste=smoothstep(.3,.75,o.y); r.x+=(uMarche*.045+uAssaut*.15-uCoup*.13-uTir*.035+sin(uPhase)*.012*uMarche)*buste; r.y+=vie*.009*buste-abs(uAssaut)*.03*buste;
    float bras=smoothstep(.05,.24,o.x)*smoothstep(.28,.45,o.y)*smoothstep(.98,.8,o.y); r+=vec2(uAssaut*.12-uTir*.05,uAssaut*-.03+vie*.006)*bras; r.x+=uAssaut*.09;`,
  robe: `float bas=smoothstep(.45,.0,o.y); r.x+=(sin(uPhase*.6+o.y*7.)*.03*uMarche+sin(uT*1.5+o.x*9.)*.006)*bas; r.y+=abs(sin(uPhase))*.02*uMarche*corps; float buste=smoothstep(.3,.75,o.y); r.x+=(uMarche*.05+uAssaut*.13-uCoup*.12)*buste; r.y+=vie*.01*buste;
    float bras=smoothstep(.05,.22,o.x)*smoothstep(.3,.5,o.y); r+=vec2(uAssaut*.1,uTir*.07+uAssaut*.02)*bras; r.x+=uAssaut*.07;`,
  quadrupede: `r.y+=abs(sin(uPhase))*.035*uMarche*corps; pivoter=sin(uPhase+.8)*.035*uMarche-uAssaut*.2+uCoup*.12; float tete=smoothstep(.12,.36,o.x)*smoothstep(.3,.55,o.y); r+=vec2(uAssaut*.07,vie*.012-uAssaut*.05+sin(uPhase)*.012*uMarche)*tete; float queue=smoothstep(-.18,-.44,o.x); r.y+=sin(uT*2.3+o.x*9.)*.02*queue; r.y+=vie*.006*smoothstep(.2,.7,o.y); r.x+=uAssaut*.2;`,
  cavalier: `r.y+=abs(sin(uPhase))*.03*uMarche*corps; pivoter=sin(uPhase+.8)*.035*uMarche-uAssaut*.17+uCoup*.1; float haut=smoothstep(.5,.78,o.y); r.x+=(uAssaut*.09-uCoup*.12+sin(uPhase+.5)*.014*uMarche)*haut; r.y+=vie*.007*haut; float lance=smoothstep(.16,.42,o.x)*haut; r+=vec2(uAssaut*.09,-uAssaut*.05)*lance; r.x+=uAssaut*.24;`,
  aile: `float al=smoothstep(.46,.8,o.y)*smoothstep(.16,-.14,o.x); float bat=sin(uT*(2.6+uMarche*5.4))*(.045+.24*uMarche+.2*uAssaut)*uVivant*max(uVol,.45); vec2 ep=o-vec2(.02,.5); r+=vec2(-ep.y,ep.x)*bat*al; r.y+=bat*.18*al; float queue=smoothstep(-.16,-.46,o.x)*smoothstep(.55,.3,o.y); r+=vec2(0.,sin(uT*1.9+o.x*8.)*.022)*queue;
    float tete=smoothstep(.08,.32,o.x)*smoothstep(.45,.68,o.y); r+=vec2(uAssaut*.1-uCoup*.05,vie*.012-uAssaut*.05)*tete; pivoter=-uAssaut*.24+uCoup*.12-.08*uMarche; r.y+=(.15+.045*sin(uT*4.))*uMarche*uVol+vie*.006; r.x+=uAssaut*.2;`,
  rapace: `float al=smoothstep(.42,.75,o.y)*smoothstep(.14,-.12,o.x); float bat=sin(uT*(3.+uMarche*7.))*(.05+.32*uMarche+.26*uAssaut)*uVivant; vec2 ep=o-vec2(.02,.46); r+=vec2(-ep.y,ep.x)*bat*al; r.y+=bat*.2*al; pivoter=-uAssaut*.35+uCoup*.15; r.y+=(.2+.05*sin(uT*5.))*uMarche+vie*.008; r.x+=uAssaut*.24;`,
  serpent: `float h=smoothstep(.15,.95,o.y); r.x+=sin(uT*1.4+o.y*5.)*.022*h*uVivant+sin(uPhase*.8+o.y*6.)*.05*uMarche; r.y+=sin(uT*1.1+o.x*6.)*.01*h; float gueule=h*smoothstep(-.1,.3,o.x); r+=vec2(uAssaut*.24-uCoup*.12,-uAssaut*.1+vie*.012)*gueule; r.x+=uAssaut*.1; pivoter=uCoup*.08;`,
  colosse: `r.y+=abs(sin(uPhase))*.022*uMarche*corps; pivoter=sin(uPhase)*.045*uMarche-uAssaut*.12+uCoup*.08; float bras=smoothstep(.1,.3,o.x)*smoothstep(.25,.5,o.y); r+=vec2(uAssaut*.12,-uAssaut*.16-uTir*.12+vie*.01)*bras; float buste=smoothstep(.3,.8,o.y); r.y+=vie*.012*buste; r.x+=uAssaut*(.08+.08*buste);`,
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
  uContour: THREE.IUniform<THREE.Vector4>;
  uLivree: THREE.IUniform<THREE.Vector4>;
  uPeint: THREE.IUniform<THREE.Vector4>;
  uRelief: THREE.IUniform<THREE.Texture | null>;
  uBosse: THREE.IUniform<number>;
  uMembre: THREE.IUniform<THREE.Vector4[]>;
  uPied: THREE.IUniform<THREE.Vector2[]>;
  uLeger: THREE.IUniform<number>;
  uTon: THREE.IUniform<number>;
  uPropre: THREE.IUniform<number>;
  uPixel: THREE.IUniform<number>;
  /** ce qu'on en voit : une attitude paraît par-dessus la précédente */
  uFondu: THREE.IUniform<number>;
  /** 0 : la toile ne bouge plus du tout */
  uSouple: THREE.IUniform<number>;
  /** de combien le haut du corps se penche, le temps de passer d'une pose à l'autre */
  uPenche: THREE.IUniform<number>;
}

/** Les poses qui s'ajoutent au dessin d'une créature. S'il frappe déjà, on lui donne une garde ; sinon, une frappe. */
export type Attitude = 'garde' | 'frappe' | 'chute';

/** Une des toiles de la figure, et ses mesures ramenées à celle du dessin de repos. */
interface Toile {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly u: Uniformes;
  readonly pochoir: Uint8Array | null;
  /** son agrandissement, et le sommet de son dessin */
  readonly e: number;
  readonly haut: number;
  /** le haut du corps : où il est, et à quelle hauteur sur sa toile */
  readonly tete: readonly [number, number];
  /** [x, y, demi-largeur] */
  readonly pieds: readonly (readonly [number, number, number])[];
}

/** Au grand jour le soleil délave la peinture : on la rend un peu plus dense que ce qui l'entoure, noirs compris. */
const DENSITE = 'mix(.74,.86,uNuit)';

/** Clarté minimale d'une peinture : le jour la porte, la nuit la garde lisible, un peu bleutée. */
export const CLARTE = 'mix(vec3(.1,.095,.09),vec3(.07,.082,.11),uNuit)';

/** Points d'image par point d'écran : les traits gardent leur épaisseur quelle que soit la finesse du rendu. */
export const PIXEL = { value: 1 };

/**
 * Le tour de la figure se lit dans le champ de contour (alpha du relief), qui dit à combien de points d'écran on est d'elle :
 * un trait d'encre fin, puis au besoin un halo de couleur qui s'éteint en douceur. `part` : ce qui revient à la peinture, à
 * l'encre et au halo. Chacun se fond dans le suivant et dans le décor, d'où un bord lisse sans rien demander à l'anticrénelage.
 */
export const CONTOUR = /* glsl */ `{ float loin=.044/max(length(dFdx(vMapUv)),length(dFdy(vMapUv))); float d=(1.-texture2D(uRelief,vMapUv).a)*loin; float peau=smoothstep(.14,.8,diffuseColor.a);
  float e=min(.7*uPixel,loin*.3); float encre=(1.-smoothstep(e-.6,e+.6,d))*.8; float h=clamp((d-e)/max(min(uContour.a*uPixel,loin*.96-e),.01),0.,1.); float halo=uContour.a>0.?(1.-h)*(1.-h)*(1.+2.*h)*.9:0.;
  part=vec3(peau,(1.-peau)*encre,(1.-peau)*(1.-encre)*halo); diffuseColor.a=part.x+part.y+part.z; part/=max(diffuseColor.a,1e-3); }`;

/**
 * La peinture relue un cran plus fine que ne le voudrait sa taille à l'écran, puis un rien de contraste : elle reste nette et franche de loin.
 * Le liseré d'or des tableaux, fait pour un fond noir, s'éteint au bord : au grand jour il cernait d'orange les deux camps. Les rouges restent.
 * Les flammes et les souffles bleus, eux, y blanchiraient : on leur rend leur bleu.
 */
const NETTETE = /* glsl */ `{ vec4 net=texture2D(map,vMapUv,-.25); vec3 q=diffuse*net.rgb; float l=lumT(q);
  float dore=smoothstep(.34,.12,texture2D(uRelief,vMapUv).g)*smoothstep(.03,.16,q.r-q.b)*smoothstep(.04,.16,l)*smoothstep(.2,.4,q.g/(q.r+.002)); q=mix(q,l*vec3(.62,.55,.46),dore*.72); q*=mix(vec3(1.),vec3(.34,.74,1.05),smoothstep(.1,.35,q.b-q.r)); l=lumT(q);
  q=mix(vec3(l),q,.94)*(.88+.2*smoothstep(0.,.3,l)); diffuseColor=vec4(max(q,0.),opacity*net.a); }`;

/** Étoffes aux couleurs du clan : le masque dit où, la peinture garde ses plis ; les ors restent d'or. */
const LIVREE = /* glsl */ `if(uLivree.a>.001){ vec3 q=diffuseColor.rgb; float gr=q.g/(q.r+.002); float ors=smoothstep(.13,.3,gr)*smoothstep(1.02,.8,gr)*smoothstep(.012,.05,q.r-q.b); float et=texture2D(uRelief,vMapUv).b*(1.-ors*.92)*uLivree.a;
  float pli=dot(q,vec3(.55,.4,.05))/uTon; vec3 teint=uLivree.rgb*(.1+.92*pow(pli,.85))+vec3(.09)*max(0.,pli-1.35); diffuseColor.rgb=mix(q,teint,et); } diffuseColor.rgb*=1.-.3*smoothstep(.45,1.,lumT(diffuseColor.rgb));`;

export type Geste = 'assaut' | 'tir' | 'coup' | 'mort' | 'sort' | 'joie' | 'releve';
export const DUREES: Record<Geste, readonly [duree: number, impact: number]> = { assaut: [0.72, 0.42], tir: [0.85, 0.5], coup: [0.45, 0], mort: [1.5, 0.2], sort: [1, 0.5], joie: [1.2, 0.5], releve: [0.9, 0.5] };
/** La toile penche : son bas avance vers le spectateur, sa hauteur s'en trouve un peu réduite. */
const [CP, SP] = [Math.cos(PENTE), Math.sin(PENTE)];
/** La marge sous les pieds, sur chaque toile (tools/figures.py). */
const MARGE = 0.046;
/** Ces pieds, dans le plan incliné de la toile : tout grandit et se tasse à partir d'eux. */
const [PIED_Y, PIED_Z] = [MARGE * CP, 0.171 - MARGE * SP];
/** Un corps à terre : couché vers le sol, assombri. */
const [COUCHE, OMBRE] = [0.5, 0.62];
const { smoothstep } = THREE.MathUtils;

const temps = communs.uT;
const TEINTE = new THREE.Color();
const [RAYON, INVERSE, POINT] = [new THREE.Ray(), new THREE.Matrix4(), new THREE.Vector3()];

/** Le contour de chaque dessin en petit, pour savoir si le doigt est dessus. */
export const POCHOIR = 48;
const pochoirs = new Map<string, Uint8Array | null>();
export function pochoirDe(nom: string, image: unknown): Uint8Array | null {
  let p = pochoirs.get(nom);
  if (p === undefined) {
    const c = document.createElement('canvas');
    c.width = c.height = POCHOIR;
    const x = c.getContext('2d', { willReadFrequently: true });
    x?.drawImage(image as CanvasImageSource, 0, 0, POCHOIR, POCHOIR);
    const d = x?.getImageData(0, 0, POCHOIR, POCHOIR).data;
    p = d ? pleins(Uint8Array.from({ length: POCHOIR * POCHOIR }, (_, i) => (d[i * 4 + 3]! > 90 ? 1 : 0)), POCHOIR) : null;
    pochoirs.set(nom, p);
  }
  return p;
}

/** Entre les jambes, sous le ventre : au milieu du dessin, tout ce qui est sous le corps compte pour lui. */
export function pleins(p: Uint8Array, cote: number): Uint8Array {
  for (let x = Math.floor(cote * 0.33); x < cote * 0.67; x++)
    for (let y = 1; y < cote * 0.94; y++) if (p[(y - 1) * cote + x]) p[y * cote + x] = 1;
  return p;
}

/** Où est le haut du corps sur sa toile, et à combien au-dessus des pieds ; une aile levée n'est pas une tête, le corps entier compte alors. */
function teteDe(p: Uint8Array | null, ailee: boolean): readonly [number, number] {
  const haut = p ? Math.floor(p.indexOf(1) / POCHOIR) : -1;
  if (haut < 0) return [0, 0.8];
  const bas = haut + Math.ceil((POCHOIR * (1 - MARGE) - haut) * (ailee ? 1 : 0.16));
  let [n, x] = [0, 0];
  for (let i = haut * POCHOIR; i < bas * POCHOIR; i++) if (p![i]) [n, x] = [n + 1, x + (i % POCHOIR) + 0.5];
  return [x / n / POCHOIR - 0.5, 1 - (haut + bas) / 2 / POCHOIR - MARGE];
}

/** Hausse ou tasse une toile, les pieds en place. */
function etirer({ mesh, e }: Toile, k: number): void {
  const s = e * k;
  mesh.scale.y = mesh.scale.z = s;
  mesh.position.y = (1 - s) * PIED_Y;
  mesh.position.z = (1 - s) * PIED_Z;
}

const SANS: Anatomie = { haut: 1, membres: [] };
const membresDe = (a: Anatomie): Pick<Uniformes, 'uMembre' | 'uPied'> => ({
  uMembre: { value: Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(a.membres[i]?.slice(0, 4) ?? [0, 0, 0, 0]))) },
  uPied: { value: Array.from({ length: 4 }, (_, i) => new THREE.Vector2(a.membres[i]?.[4] ?? 0, (a.membres[i]?.[5] ?? 0) * Math.PI * 2)) },
});

/** La cadence du pas pour une vitesse au sol. */
export function course(a: Anatomie, hauteur: number, v: number): number {
  const m = a.membres[0];
  const pas = m ? 2 * FOULEE * Math.hypot(m[2] - m[0], m[3] - m[1]) * hauteur : 0.2;
  /* à la course, on quitte la terre entre deux appuis : une foulée porte presque deux fois plus loin que le pas */
  return THREE.MathUtils.clamp((Math.PI * v) / (pas * 1.8), 5, 19);
}

/** Ce que la carte et le champ demandent à un héros, qu'il soit peint ou en volume. */
export interface Personnage {
  readonly groupe: THREE.Group;
  readonly hauteur: number;
  readonly sens: number;
  marche: boolean;
  pente: number;
  orienter(cap: number): void;
  galoper(v: number): void;
  contour(couleur: THREE.ColorRepresentation, epais: number, force?: number): void;
  livree(couleur: THREE.ColorRepresentation): void;
  pieds(site: number): readonly (readonly [number, number, number, number])[];
  /** de combien son corps est tourné, s'il a une forme : son ombre le suit */
  readonly tournure?: number;
  /** où est sa selle à cet instant, autour de ses pieds : on y plante son étendard */
  readonly selle?: THREE.Vector3;
  jouer(g: Geste, surImpact?: () => void, vitesse?: number): Promise<void>;
  animer(dt: number): void;
  liberer(): void;
}

/** Ce que la bataille, la carte et la cité demandent à une troupe, peinte ou en volume. */
export interface Troupe extends Personnage {
  /** faite de dessins : ses attitudes peintes lui servent */
  readonly peinte: boolean;
  readonly rayon: number;
  readonly cime: number;
  readonly devant: number;
  /** jusqu'où porte son coup dans cette direction, si son corps a une forme */
  portee?(vers: THREE.Vector3): number;
  /** la hauteur du sol autour de lui, pour que chaque pied s'y pose */
  terrain?: ((x: number, z: number) => number) | null;
  /** son corps restera à terre ; il y est */
  readonly tombera: boolean;
  gisant: boolean;
  apprendre(quoi: Attitude, m: Modele): void;
  gesir(): void;
  paraitre(k: number): void;
  regarder(aDroite: boolean): void;
  touche(rayon: THREE.Ray): number | null;
  eclat(couleur: THREE.ColorRepresentation, force: number): void;
  peindre(teinte: THREE.Color): void;
}

/** La toile d'une créature, telle qu'une figurine la demande. */
export const peinture = (nom: string, horsCarte = false): Promise<Modele> => charger(nom, { neige: false, horsCarte });

export class Figurine implements Troupe {
  readonly peinte = true;
  readonly groupe = new THREE.Group();
  /** porte la taille et le sens de toutes les toiles */
  private readonly corps = new THREE.Group();
  readonly u: Uniformes;
  private readonly dessin: Toile;
  private readonly toiles: Partial<Record<Attitude, Toile>> = {};
  /** la toile qu'on voit, et celle qui s'efface sous elle */
  private vue: Toile;
  private quitte: Toile | null = null;
  private fondu = { k: 1, duree: 1 };
  private presence = 1;
  /** à terre dans sa pose de chute, jusqu'à ce qu'on le relève */
  gisant = false;
  readonly hauteur: number;
  readonly rayon: number;
  marche = false;
  /** la pente du terrain sous ses pattes, en radians : une bête et sa monture s'y couchent */
  pente = 0;
  private geste: { g: Geste; t: number; duree: number; impact: number; chute: Toile | undefined; surImpact: (() => void) | null; fin: () => void } | null = null;
  private readonly graine: number;
  private vitesse = 9;
  private readonly peint: boolean;
  private readonly k: number;
  private readonly anatomie: Anatomie;

  private constructor(private readonly nom: string, m: Modele, private readonly morpho: Morphologie, private readonly horsCarte: boolean) {
    const t = m.boite.getSize(new THREE.Vector3());
    const k = morpho.hauteur / t.y;
    this.k = k;
    this.anatomie = ANATOMIES[nom] ?? SANS;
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
      uContour: { value: new THREE.Vector4(0, 0, 0, 0) },
      uLivree: { value: new THREE.Vector4(1, 1, 1, 0) },
      uPeint: { value: new THREE.Vector4(1, 1, 1, 0) },
      uRelief: { value: m.relief ?? null },
      /* à peine bombée : vue de haut, une bosse franche ferait onduler les membres fins ; le modelé vient de la lumière */
      uBosse: { value: 0.05 },
      ...membresDe(this.anatomie),
      uLeger: { value: (morpho.allure === 'aile' || morpho.allure === 'rapace' || morpho.allure === 'serpent') ? (morpho.vol ?? 1) : 0 },
      uTon: { value: this.anatomie.ton ?? 0.1 },
      uPropre: { value: this.anatomie.lueur ? 1 : 0 },
      uPixel: PIXEL,
      uFondu: { value: 1 },
      uSouple: { value: 1 },
      uPenche: { value: 0 },
    };
    this.dessin = this.vue = this.tendre(nom, m, this.u, this.anatomie);
    this.corps.scale.setScalar(k);
    this.groupe.add(this.corps);
  }

  /** Tend une toile : sa matière, sa forme, son contour en petit, ses pieds. */
  private tendre(nom: string, m: Modele, u: Uniformes, a: Anatomie): Toile {
    const { morpho, horsCarte } = this;
    const mat = m.matiere.clone();
    const sommet = m.peint
      ? /* glsl */ `{ float vie=sin(uT*1.9+uGraine); vec2 o=vec2(uv.x-.5,uv.y); vec2 r=o; ${PANTIN_COMMUN} ${PANTINS[morpho.allure]} { vec2 c=vec2(0.,.12); float a=pivoter; r=mat2(cos(a),sin(a),-sin(a),cos(a))*(r-c)+c; } vec2 dl=(r-o)*uSouple; transformed+=vec3(dl.x+uPenche*(uv.y-${MARGE}),0.,0.)+HAUT_T*dl.y; vHaut=uv.y; } ${RELIEF.sommet}`
      : /* glsl */ `{ float H=uH; vec3 p=position/H; vec3 n=objectNormal; vHaut=p.y; float vie=sin(uT*1.9+uGraine)*uVivant; ${CORPS[morpho.allure]} transformed=p*H; }`;
    const habit = {
      horsCarte,
      neige: false as const,
      uniforms: u as unknown as Record<string, THREE.IUniform>,
      sommetDecl: m.peint ? `${DECL}${RELIEF.sommetDecl}\nuniform float uLeger,uSouple,uPenche; ${PAS}` : DECL,
      sommet,
      ...(m.peint ? { fragNormale: RELIEF.fragNormale } : {}),
      fragDecl: `${m.peint ? RELIEF.fragDecl : ''}uniform float uMort,uTon,uPropre,uPixel,uFondu; uniform vec4 uEclat,uContour,uLivree,uPeint; varying float vHaut; float bordMort; vec3 part=vec3(1.,0.,0.);`,
      fragCouleur: /* glsl */ `bordMort=0.; if(uMort>.001){ float g=bruits(vMonde.xz*7.+vMonde.y*5.)*.75+vHaut*.25; float s=uMort*1.15-.06; if(g<s) discard; bordMort=smoothstep(s+.10,s,g); } ${m.peint ? NETTETE + LIVREE + CONTOUR : ''} diffuseColor.rgb=mix(diffuseColor.rgb,uEclat.rgb,uEclat.a*.75);`,
      /* chez une peinture : un plancher de clarté pour que l'ombre et la nuit ne la noient pas, puis le soleil qui prend le bord tourné vers lui */
      fragEmission: /* glsl */ `totalEmissiveRadiance+=vec3(1.,.45,.12)*bordMort*3.5+uEclat.rgb*uEclat.a*.5; ${m.peint
        ? `{ vec2 rl=texture2D(uRelief,vToile).gb; float bord=pow(1.-rl.x,1.5); vec3 so=(viewMatrix*vec4(uSoleilDir,0.)).xyz; float contre=bord*max(0.,dot(normal,normalize(so*vec3(1.,1.,.3))));
          totalEmissiveRadiance+=diffuseColor.rgb*(${CLARTE}+uSoleilCol*contre*.22); totalEmissiveRadiance+=diffuseColor.rgb*rl.y*uPropre*(.35+uNuit*1.5)*(.88+.12*sin(uT*3.1+vToile.y*9.)); }`
        : '{ vec3 vv=normalize(cameraPosition-vMonde); float fr=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.4); totalEmissiveRadiance+=uSoleilCol*fr*.05; }'}`,
      fragFin: `${m.peint ? `outgoingLight=outgoingLight*${DENSITE}+.003;` : ''} outgoingLight=mix(outgoingLight,diffuseColor.rgb*uPeint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+uEclat.rgb*uEclat.a*.5,uPeint.a); ${m.peint ? 'outgoingLight=outgoingLight*part.x+vec3(.016,.012,.012)*part.y+uContour.rgb*part.z; diffuseColor.a*=uFondu;' : ''}`,
    };
    if (!m.peint) mat.metalness = 0.35;
    else {
      /* fondue dans le décor plutôt que découpée : après tout ce qui est posé au sol, avant la fumée et les éclats */
      Object.assign(mat, { transparent: true, forceSinglePass: true, alphaToCoverage: false, alphaTest: 0.04 });
    }
    habiller(mat, habit);
    const mesh = new THREE.Mesh(m.geometrie, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = !m.peint;
    if (m.peint) mesh.renderOrder = 5;
    mesh.rotation.y = morpho.avant ?? 0;
    /* l'ombre suit la pose : matière de profondeur avec la même déformation */
    if (!m.peint) {
      const p = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      p.customProgramCacheKey = () => `ombre-${morpho.allure}`;
      p.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u, { uT: temps });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT;\n${DECL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 objectNormal=vec3(0.,1.,0.); ${sommet} }`);
      };
      mesh.customDepthMaterial = p;
    }
    this.corps.add(mesh);
    const [e, avance] = a.toile ?? [1, 0];
    const y = (v: number): number => MARGE + (v - MARGE) * e;
    /* le relevé d'un membre est pris à la cheville : la semelle est un peu plus bas */
    const pieds = a.appuis ?? a.membres.map(([, , x, cheville, l]) => [x, cheville - 0.022, l] as const);
    const pochoir = m.peint && m.matiere.map ? pochoirDe(nom, m.matiere.map.image) : null;
    const [x, v] = teteDe(pochoir, /aile|rapace|serpent/.test(morpho.allure));
    return { mesh, u, pochoir, e, haut: y(a.haut), tete: [avance + x * e, v], pieds: pieds.map(([x, v, l]) => [avance + x * e, y(v), l * e] as const) };
  }

  /** Une attitude est arrivée : elle se pose sur la figure de repos, les pieds au même endroit. */
  apprendre(quoi: Attitude, m: Modele): void {
    const nom = `${this.nom}_${quoi}`;
    const a = ANATOMIES[nom];
    if (!a?.toile || this.toiles[quoi]) return;
    const couche = quoi === 'chute';
    const u: Uniformes = {
      ...this.u,
      uRelief: { value: m.relief ?? null },
      ...membresDe(a),
      uTon: { value: a.ton ?? this.u.uTon.value },
      /* la garde prend son élan et revient comme le dessin qui frappe : à chaque fondu les deux corps sont au même endroit */
      ...(quoi === 'garde' ? {} : { uAssaut: { value: 0 } }),
      uFondu: { value: 0 },
      uPenche: { value: 0 },
      ...(couche ? { uSouple: { value: 0 }, uContour: { value: new THREE.Vector4() }, uEclat: { value: new THREE.Vector4() } } : {}),
    };
    const tendue = this.tendre(nom, m, u, a);
    /* sans appuis relevés, l'ombre de contact reste celle du repos */
    const t = (this.toiles[quoi] = couche || tendue.pieds.length ? tendue : { ...tendue, pieds: this.dessin.pieds });
    const [e, avance] = a.toile;
    t.mesh.visible = false;
    t.mesh.scale.setScalar(e);
    t.mesh.position.x = avance;
    etirer(t, 1);
    if (couche) {
      t.mesh.material.depthWrite = false;
      /* sous la trame et les socles : une troupe se pose dessus, la case se lit toujours, le doigt passe au travers */
      t.mesh.renderOrder = 0.5;
      t.mesh.rotation.x = -COUCHE;
      /* le bas du dessin au ras de l'herbe, son milieu au milieu de la case */
      const [c, s] = [Math.cos(COUCHE), Math.sin(COUCHE)];
      const [bas, milieu] = [MARGE, MARGE + (a.haut - MARGE) * 0.4].map((v) => [v * CP * e, (0.171 - v * SP) * e] as const) as [readonly [number, number], readonly [number, number]];
      t.mesh.position.set(avance, 0.012 - bas[0] * c - bas[1] * s, milieu[0] * s - milieu[1] * c);
    }
  }

  /** Son corps restera à terre. */
  get tombera(): boolean {
    return this.toiles.chute !== undefined;
  }

  /** Tombé avant qu'on ouvre cette scène : son corps est déjà là. */
  gesir(): void {
    const { chute } = this.toiles;
    if (!chute || this.gisant) return;
    this.gisant = true;
    chute.u.uEclat.value.w = OMBRE;
    this.montrer(chute, 0.01);
  }

  /** Passe à une autre toile : la neuve paraît sur l'ancienne, qui ne s'efface qu'ensuite ; jamais on ne voit au travers. */
  private montrer(t: Toile, duree: number): void {
    if (t === this.vue) return;
    if (this.quitte && this.quitte !== t) this.quitte.mesh.visible = false;
    this.fondu = { k: this.quitte === t ? 1 - this.fondu.k : 0, duree };
    this.quitte = this.vue;
    this.quitte.mesh.castShadow = false;
    this.vue = t;
    t.mesh.visible = t.mesh.castShadow = true;
    this.fondre(0);
  }

  private fondre(dt: number): void {
    const { quitte, vue: v } = this;
    const k = (this.fondu.k = Math.min(1, this.fondu.k + dt / this.fondu.duree));
    if (quitte) {
      quitte.u.uFondu.value = (1 - smoothstep(k, 0.45, 1)) * this.presence;
      /* les deux dessins se haussent, se tassent et se penchent ensemble : l'œil suit une seule tête, qui bouge */
      const s = smoothstep(k, 0, 1);
      const [haut, x] = [THREE.MathUtils.lerp(quitte.haut, v.haut, s), THREE.MathUtils.lerp(quitte.tete[0], v.tete[0], s)];
      for (const t of [quitte, v]) {
        if (t === this.toiles.chute) continue;
        etirer(t, (haut - MARGE) / (t.haut - MARGE));
        t.u.uPenche.value = THREE.MathUtils.clamp((x - t.tete[0]) / (t.e * t.tete[1]), -0.4, 0.4);
      }
      if (k >= 1) {
        quitte.mesh.visible = false;
        etirer(quitte, 1);
        quitte.u.uPenche.value = 0;
        this.quitte = null;
      }
    }
    v.u.uFondu.value = (quitte ? smoothstep(k, 0, 0.55) : 1) * this.presence;
    /* deux toiles au même endroit : seule la neuve tient sa place en profondeur, l'ancienne ne doit rien lui cacher */
    for (const t of [quitte, v]) {
      if (!t || t === this.toiles.chute) continue;
      t.mesh.material.depthWrite = t !== this.quitte && this.presence > 0.99;
      t.mesh.renderOrder = t === v && this.quitte ? 5.01 : 5;
    }
  }

  /** S'efface plus ou moins : une troupe qui passe devant un grand coup laisse voir. */
  paraitre(k: number): void {
    if (k === this.presence) return;
    this.presence = k;
    this.fondre(0);
  }

  /** Au repos : en garde s'il en a une ; mais seul un dessin aux membres relevés sait marcher. */
  private get repos(): Toile {
    const { garde } = this.toiles;
    return garde && !(this.u.uMarche.value > 0.35 || this.marche) ? garde : this.dessin;
  }
  private get frappe(): Toile {
    return this.toiles.garde ? this.dessin : (this.toiles.frappe ?? this.dessin);
  }

  static async creer(nom: string, morpho: Morphologie, horsCarte = false): Promise<Figurine> {
    return new Figurine(nom, await peinture(nom, horsCarte), morpho, horsCarte);
  }

  /** Joue un geste ; la promesse se résout à sa fin, `surImpact` au moment du contact. */
  jouer(g: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    const [duree, impact] = DUREES[g];
    if (this.gisant && g !== 'releve') return Promise.resolve(surImpact?.());
    return new Promise((fin) => {
      this.geste?.surImpact?.();
      this.geste?.fin();
      this.geste = { g, t: 0, duree: duree / vitesse, impact, chute: this.toiles.chute, surImpact: surImpact ?? null, fin };
    });
  }

  /** Tourne la figurine ; un dessin peint, lui, reste face au spectateur et se retourne. */
  orienter(cap: number): void {
    if (!this.peint) this.groupe.rotation.y = cap;
    else {
      const s = Math.sin(cap - vue.azimut);
      if (Math.abs(s) > 0.2) this.corps.scale.x = this.k * (s > 0 ? 1 : -1);
    }
  }

  /** Regard au repos, quand le cap ne dit ni droite ni gauche. */
  regarder(aDroite: boolean): void {
    if (this.peint) this.corps.scale.x = this.k * (aDroite ? 1 : -1);
  }

  allonger(v: number): void {
    this.vitesse = v;
  }

  /** La cadence qui convient à une vitesse au sol, en unités par seconde : le pied qui porte recule d'autant qu'on avance. */
  galoper(v: number): void {
    this.vitesse = course(this.anatomie, this.hauteur, v);
  }

  /** 1 si la figure regarde à droite de l'écran, −1 sinon. */
  get sens(): number {
    return this.corps.scale.x < 0 ? -1 : 1;
  }

  /** Le rayon passe-t-il par le dessin lui-même, et non à côté d'une aile ou d'une lance ? À quelle distance ? */
  touche(rayon: THREE.Ray): number | null {
    const { mesh, pochoir } = this.vue;
    mesh.updateWorldMatrix(true, false);
    const r = RAYON.copy(rayon).applyMatrix4(INVERSE.copy(mesh.matrixWorld).invert());
    const n = r.direction.y * SP + r.direction.z * CP;
    const t = (0.47 * SP - r.origin.y * SP - r.origin.z * CP) / n;
    if (!pochoir || !(t > 0)) return null;
    const p = r.at(t, POINT);
    const [x, y] = [Math.floor((p.x + 0.5) * POCHOIR), Math.floor((0.5 - (p.y - 0.47) * CP + p.z * SP) * POCHOIR)];
    if (x < 0 || y < 0 || x >= POCHOIR || y >= POCHOIR || !pochoir[y * POCHOIR + x]) return null;
    return p.applyMatrix4(mesh.matrixWorld).distanceTo(rayon.origin);
  }

  eclat(couleur: THREE.ColorRepresentation, force: number): void {
    const c = new THREE.Color(couleur);
    this.u.uEclat.value.set(c.r, c.g, c.b, force);
  }

  /** Un halo de couleur autour de la figure, hors de son trait d'encre ; `epais` en points d'écran, 0 pour l'ôter. */
  contour(couleur: THREE.ColorRepresentation, epais: number, force = 1): void {
    const c = TEINTE.set(couleur).multiplyScalar(force);
    this.u.uContour.value.set(c.r, c.g, c.b, epais);
  }

  /** Le sommet du dessin, sans la marge de la toile. */
  get cime(): number {
    return this.hauteur * this.repos.haut * CP;
  }

  /** Jusqu'où il avance devant son point d'appui, au ras du sol. */
  get devant(): number {
    return Math.max(...this.repos.pieds.map(([x, , l]) => x + l), 0.3) * this.hauteur;
  }

  /**
   * Où ses pieds touchent terre, autour de son point d'appui : [x vers la droite de l'écran, z vers le spectateur, rayon, force].
   * `site` : de combien le regard plonge. Un pied peint plus haut sur la toile se pose plus loin sur le sol.
   */
  pieds(site: number): readonly (readonly [number, number, number, number])[] {
    const h = this.hauteur;
    const [c, s, t] = [Math.cos(vue.dresse), Math.sin(vue.dresse), Math.tan(Math.max(0.2, site))];
    const poser = (l: Toile['pieds'], force: number): (readonly [number, number, number, number])[] =>
      l.map(([x, y, large]) => {
        const haut = 0.47 + (y - 0.51) * CP;
        const loin = (0.51 - y) * SP;
        return [x * h * this.sens, (loin * c - haut * s - (haut * c + loin * s) / t) * h, large * h * 2.1, force] as const;
      });
    /* pendant un changement de pose, les appuis passent de l'une à l'autre */
    return this.quitte ? [...poser(this.vue.pieds, this.fondu.k), ...poser(this.quitte.pieds, 1 - this.fondu.k)] : poser(this.vue.pieds, 1);
  }

  /** Étoffes peintes aux couleurs d'une bannière, un peu plus franches : de loin, c'est à elles qu'on la reconnaît. */
  livree(couleur: THREE.ColorRepresentation): void {
    const c = TEINTE.set(couleur).offsetHSL(0, 0.1, 0.01);
    this.u.uLivree.value.set(c.r, c.g, c.b, 1);
  }

  /** Dans un décor peint : la couleur du peintre, sans soleil ni reflets. */
  peindre(teinte: THREE.Color): void {
    this.u.uPeint.value.set(teinte.r, teinte.g, teinte.b, 1);
  }

  animer(dt: number): void {
    if (this.peint) this.groupe.rotation.set(-vue.dresse, vue.azimut, this.groupe.rotation.z + (this.pente - this.groupe.rotation.z) * Math.min(1, dt * 8), 'YXZ');
    const u = this.u;
    const amortir = (x: THREE.IUniform<number>, cible: number, v: number): void => {
      x.value += (cible - x.value) * Math.min(1, dt * v);
    };
    amortir(u.uMarche, this.marche ? 1 : 0, 9);
    if (u.uMarche.value > 0.01) u.uPhase.value += dt * this.vitesse;
    u.uEclat.value.w = Math.max(0, u.uEclat.value.w - dt * 3.2);
    if (this.quitte) this.fondre(dt);
    const { chute: corps, frappe } = this.toiles;
    if (this.gisant) corps!.u.uEclat.value.w = Math.min(OMBRE, corps!.u.uEclat.value.w + dt * 0.7);
    const g = this.geste;
    if (!g) {
      if (!this.gisant) this.montrer(this.repos, 0.15);
      return;
    }
    g.t += dt / g.duree;
    const t = Math.min(1, g.t);
    /* tombé avant que son corps à terre soit arrivé : il s'efface, comme sans dessin */
    const { chute } = g;
    /* élan, frappe, retour */
    const elan = t < 0.28 ? -0.35 * Math.sin((t / 0.28) * Math.PI * 0.5) : t < 0.46 ? -0.35 + 1.35 * ((t - 0.28) / 0.18) : 1 - smoothstep(t, 0.5, 1);
    if (g.g === 'assaut') u.uAssaut.value = elan;
    else if (g.g === 'tir' || g.g === 'sort') u.uTir.value = t < 0.5 ? Math.sin(t * Math.PI) : 1 - smoothstep(t, 0.5, 0.95);
    else if (g.g === 'coup') u.uCoup.value = Math.sin(Math.min(1, t * 1.15) * Math.PI) * (1 - t * 0.4);
    else if (g.g === 'joie') u.uMarche.value = Math.max(u.uMarche.value, Math.sin(t * Math.PI) * 0.7);
    else if (g.g === 'releve') this.relever(t, g.duree);
    else if (chute) this.tomber(chute, t, g.duree);
    else {
      const c = Math.min(1, t / 0.45);
      this.corps.rotation.z = (c * c * Math.PI) / 2.15;
      u.uVivant.value = 0;
      u.uMort.value = Math.max(0, (t - 0.4) / 0.6);
    }
    /* la pose de frappe arrive au plus vif de l'élan, un peu avant le contact ; un tireur vise d'emblée, un lanceur a lâché */
    const [de, a] = g.g === 'assaut' ? [0.3, 0.7] : g.g === 'tir' || g.g === 'sort' ? [frappe ? 0.2 : 0.02, 0.74] : [2, 2];
    if (g.g !== 'mort' && g.g !== 'releve') this.montrer(t >= de && t < a ? this.frappe : this.repos, (t < a ? 0.08 : 0.12) * g.duree);
    if (frappe) {
      /* déjà tendue par le peintre, elle s'étire moins, et se déploie en arrivant */
      frappe.u.uAssaut.value = u.uAssaut.value * 0.5;
      frappe.mesh.scale.x = frappe.e * (this.vue === frappe ? 0.9 + 0.1 * this.fondu.k : 1);
    }
    if (g.surImpact && t >= g.impact) {
      g.surImpact();
      g.surImpact = null;
    }
    if (g.t >= 1) {
      this.geste = null;
      if (g.g !== 'mort') u.uAssaut.value = u.uTir.value = u.uCoup.value = 0;
      else if (!chute) this.groupe.visible = false;
      g.fin();
    }
  }

  /** Les genoux cèdent, la figure s'affaisse, et c'est au plus vif de la chute que le corps couché la remplace. */
  private tomber(chute: Toile, t: number, duree: number): void {
    if (!this.gisant && t >= 0.17) {
      this.gisant = true;
      chute.u.uEclat.value.set(0, 0, 0, 0);
      this.montrer(chute, 0.07 * duree);
    }
    const debout = this.gisant ? this.quitte : this.vue;
    const c = Math.min(1, t / 0.24);
    if (debout) {
      debout.mesh.rotation.z = c * c * 0.55;
      etirer(debout, 1 - c * c * 0.4);
    }
    if (!this.gisant) return;
    /* il s'écrase, puis se pose */
    const r = Math.min(1, (t - 0.17) / 0.26);
    chute.mesh.scale.y = chute.e * (1 + 0.35 * (1 - r) * Math.cos(r * 7));
  }

  /** Le chemin inverse : le corps se soulève, la figure se redresse. */
  private relever(t: number, duree: number): void {
    const c = 1 - smoothstep(t, 0.2, 0.75);
    if (this.gisant && t >= 0.2) {
      this.gisant = false;
      for (const { mesh } of [this.dessin, ...Object.values(this.toiles)]) if (mesh !== this.vue.mesh) mesh.rotation.z = 0;
      this.montrer(this.repos, 0.14 * duree);
    }
    const { chute } = this.toiles;
    if (chute) chute.u.uEclat.value.w = OMBRE * (1 - smoothstep(t, 0, 0.2));
    if (this.gisant) return;
    this.vue.mesh.rotation.z = c * c * 0.4;
    etirer(this.vue, 1 - c * c * 0.4);
  }

  liberer(): void {
    this.groupe.removeFromParent();
    for (const { mesh } of [this.dessin, ...Object.values(this.toiles)]) {
      mesh.material.dispose();
      mesh.customDepthMaterial?.dispose();
    }
    this.geste?.fin();
    this.geste = null;
  }
}
