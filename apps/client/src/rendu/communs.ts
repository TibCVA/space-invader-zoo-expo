/**
 * Uniformes partagés par toutes les matières, et la « mise en habits » des
 * matières standard : brume des terres inconnues, air du lointain, vent,
 * neige de givre, fenêtres allumées la nuit, dissolution des morts.
 */
import * as THREE from 'three';

function texel(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/** Un bruit de valeurs de 256 cases qui se répète, lu dans une texture : quatre hachages par pixel de moins, partout. */
function grain(): THREE.DataTexture {
  const n = 256;
  const d = new Uint16Array(n * n);
  let h = 0x2f6e2b1;
  for (let i = 0; i < d.length; i++) {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9;
    h ^= h >>> 12;
    d[i] = THREE.DataUtils.toHalfFloat((h >>> 0) / 4294967296);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function noir(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export const communs = {
  uBruit: { value: grain() as THREE.Texture },
  uT: { value: 0 },
  /** r = exploré, g = vu en ce moment */
  uCarteBrume: { value: texel() as THREE.Texture },
  /** lueur du bord du parchemin quand une terre se découvre */
  uBraise: { value: 0 },
  uCarteTaille: { value: new THREE.Vector2(1, 1) },
  uBrumeAir: { value: new THREE.Color(0xb9cfe2) },
  uAirDensite: { value: 1 },
  uAirPortee: { value: 90 },
  uSoleilDir: { value: new THREE.Vector3(0, 1, 0) },
  uSoleilCol: { value: new THREE.Color(1, 1, 1) },
  uNuit: { value: 0 },
  uGivre: { value: 0 },
  uMouille: { value: 0 },
  uVent: { value: 1 },
  /** lumière chaude des lieux habités, en plan : ce que la nuit laisse voir autour d'une fenêtre */
  uFoyers: { value: noir() as THREE.Texture },
  /** la lanterne du héros choisi : où elle est, et sa force */
  uTorche: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** les braseros d'un champ de bataille : où ils sont, leur force, et s'il y en a d'allumés (`rendu/feux.ts`) */
  uBrasiers: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  uBrasier: { value: 0 },
  /** ombre des nuages qui passent, de 0 à 1 */
  uNuages: { value: 0 },
};

/** D'où l'on regarde : les dessins peints pivotent pour rester face au spectateur. */
export const vue = {
  azimut: 0,
  /** redressement supplémentaire quand on regarde de haut */
  dresse: 0,
  /** l'image a plusieurs échantillons par point : ce qui est à demi transparent s'y fond tout seul */
  fondue: true,
};

/** Le héros choisi (x, z, 1) : ce qui pousse autour de lui s'efface pour qu'on le voie. */
export const uPercee = { value: new THREE.Vector4(-99, -99, 0, 0) };

/** Tourne vers le spectateur tous les dessins posés d'une scène, et fait tourner les roues et les ailes. */
export function faireFace(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    if (o.userData['peint']) o.rotation.y = vue.azimut;
    const t = o.userData['tourne'] as { axe: 'x' | 'y' | 'z'; vitesse: number } | undefined;
    if (t) o.rotation[t.axe] = communs.uT.value * t.vitesse;
  });
}

export const GLSL_BRUIT = /* glsl */ `
uniform sampler2D uBruit;
float hachage(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float bruit(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uBruit,(i+f+.5)/256.,0.).r; }
float bruits(vec2 p){ return bruit(p)*.55+bruit(p*2.13+7.7)*.28+bruit(p*4.31+3.1)*.17; }
`;

export const GLSL_BRUME = /* glsl */ `
uniform sampler2D uCarteBrume; uniform vec2 uCarteTaille; uniform float uT,uAirDensite,uAirPortee,uNuit,uGivre,uMouille,uVent; uniform vec3 uBrumeAir,uSoleilDir,uSoleilCol; uniform sampler2D uFoyers; uniform vec4 uTorche,uBrasiers[4]; uniform float uNuages,uBrasier;
float ombreNuages(vec2 xz){ float n=bruit(xz*.036+vec2(uT*.02,uT*.008)*uVent)*.66+bruit(xz*.1+vec2(uT*.035,uT*.016)*uVent+9.)*.34; return 1.-uNuages*smoothstep(.44,.72,n); }
float fort(vec3 c){ return max(c.r,max(c.g,c.b)); }
/** ce que les fenêtres et la lanterne jettent sur ce qui les entoure : la pente de la nappe donne le sens de la lumière */
vec3 lueurs(vec3 w, vec3 n){
  vec3 o=vec3(0.);
  #ifndef SANS_CARTE
  if(uNuit>.02){ vec2 u=w.xz/uCarteTaille, e=vec2(.45)/uCarteTaille; vec3 f=texture2D(uFoyers,u).rgb; float m=fort(f);
    if(m>.004){ vec2 g=vec2(fort(texture2D(uFoyers,u+vec2(e.x,0.)).rgb)-fort(texture2D(uFoyers,u-vec2(e.x,0.)).rgb),fort(texture2D(uFoyers,u+vec2(0.,e.y)).rgb)-fort(texture2D(uFoyers,u-vec2(0.,e.y)).rgb)); vec3 l=normalize(vec3(g.x,.06+m*.35,g.y)); o+=f*f*(.25+.95*max(dot(n,l),0.))*uNuit*(.92+.08*sin(uT*5.+w.x*.7+w.z)); } }
  #endif
  if(uTorche.w>.001){ vec3 d=uTorche.xyz-w; float q=dot(d,d); o+=vec3(1.,.55,.22)*(.2+.8*max(dot(n,normalize(d)),0.))/(1.+q*1.6)*smoothstep(12.,2.,q)*uTorche.w*(.93+.07*sin(uT*9.)*sin(uT*5.3)); }
  if(uBrasier>.001) for(int i=0;i<4;i++){ vec3 d=uBrasiers[i].xyz-w; float q=dot(d,d), k=float(i); o+=vec3(1.1,.43,.12)*(.3+.7*max(dot(n,normalize(d)),0.))*smoothstep(34.,1.,q)*2.1/(1.+q*.34)*uBrasiers[i].w*(.88+.12*sin(uT*(7.+k)+k*2.4)*sin(uT*4.3+k)); }
  return o; }
/** découpe du pays connu : le parchemin s'arrête à .5, l'ombre de sa tranche va jusqu'à .8 */
vec2 lireBrume(vec2 xz){ vec2 b=texture2D(uCarteBrume,xz/uCarteTaille).rg; b.r+=((bruit(xz*1.25)-.5)*.42+(bruit(xz*4.7+9.)-.5)*.16)*smoothstep(0.,.12,b.r)*smoothstep(1.,.88,b.r); return b; }
float bordConnu(vec2 xz){ return lireBrume(xz).r; }
vec3 couvrir(vec3 c, vec3 w, float dist){
  #ifndef SANS_AIR
  float air=1.-exp(-pow(dist/uAirPortee,2.2)*uAirDensite); float bas=smoothstep(6.,0.,w.y)*.1*uAirDensite; vec3 vers=normalize(w-cameraPosition); float dor=pow(max(dot(vers,uSoleilDir),0.),6.);
  c=mix(c,uBrumeAir*(.62+.5*dor)+uSoleilCol*dor*.06,clamp(air+bas*smoothstep(8.,40.,dist),0.,.92));
  #endif
  #ifndef SANS_CARTE
  vec2 b=lireBrume(w.xz); float g=dot(c,vec3(.3,.59,.11)); c=mix(mix(vec3(g),c,.62)*vec3(.74,.75,.8),c,b.g*.85+.15); c*=mix(.3,1.,smoothstep(.44,.86,b.r));
  #endif
  return c; }
`;

/** Les nuages passent devant le soleil : seule la lumière directe s'en ressent. */
const SOLEIL_VOILE = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=ombreNuages(vMonde.xz);');

export interface Habit {
  /** amplitude du balancement sous le vent */
  vent?: number;
  /** la matière n'est pas posée sur la carte d'aventure (combat, cité) */
  horsCarte?: boolean;
  /** pas de brume du lointain (la feuille de parchemin, tout près de nous) */
  sansAir?: boolean;
  /** masque de lueur (fenêtres, runes) : intensité */
  lueur?: number;
  /** neige sur les faces tournées vers le ciel */
  neige?: boolean | 'poudre';
  /** GLSL, de 0 à 1 : ce que la neige laisse à découvert (les chemins battus) */
  fonte?: string;
  /** effondre les sommets situés sous la brume (arbres, herbes) */
  masquer?: boolean;
  /** force de l'ombre du soleil, de 0 à 1 (1 par défaut) : un corps peint ne se noircit pas lui-même */
  ombre?: number;
  uniforms?: Record<string, THREE.IUniform>;
  /** morceaux GLSL supplémentaires */
  sommetDecl?: string;
  sommet?: string;
  sommetFin?: string;
  fragDecl?: string;
  fragCouleur?: string;
  fragNormale?: string;
  fragRugosite?: string;
  fragMetal?: string;
  fragEmission?: string;
  fragFin?: string;
}

/** Habille une matière standard ; les variantes identiques partagent leur programme. */
export function habiller<M extends THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial>(m: M, h: Habit = {}): M {
  const clef = JSON.stringify({ ...h, uniforms: Object.keys(h.uniforms ?? {}) });
  m.customProgramCacheKey = () => clef;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, communs, h.uniforms ?? {});
    const def = (h.horsCarte ? '#define SANS_CARTE\n' : '') + (h.sansAir ? '#define SANS_AIR\n' : '');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMonde;\nuniform float uT,uVent; uniform sampler2D uCarteBrume; uniform vec2 uCarteTaille;\n${GLSL_BRUIT}\n${h.sommetDecl ?? ''}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${h.sommet ?? ''}
        #ifdef USE_INSTANCING
          vec3 origine=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        #else
          vec3 origine=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
        #endif
        ${h.vent ? `{ float ph=origine.x*1.3+origine.z*.9; float raf=bruit(origine.xz*.16-vec2(uT*.55*uVent,uT*.2)); float amp=${h.vent.toFixed(3)}*uVent*(.35+raf*1.1)*max(position.y,0.); transformed.x+=(sin(uT*1.6+ph)+.4*sin(uT*3.7+ph*2.+position.y*3.))*amp; transformed.z+=cos(uT*1.3+ph*1.4)*amp*.6; }` : ''}
        ${h.masquer && !h.horsCarte ? `{ float ex=texture2D(uCarteBrume,origine.xz/uCarteTaille).r; transformed*=smoothstep(.12,.7,ex); }` : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 pm=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          pm=instanceMatrix*pm;
        #endif
        vMonde=(modelMatrix*pm).xyz; }
        ${h.sommetFin ?? ''}`,
      );
    s.fragmentShader =
      def +
      s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vMonde;\n${GLSL_BRUIT}\n${GLSL_BRUME}\n${h.fragDecl ?? ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${h.fragCouleur ?? ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${h.fragRugosite ?? ''}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${h.fragMetal ?? ''}`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>\n${h.fragNormale ?? ''}
          ${h.neige === false ? '' : `{ vec3 nm=inverseTransformDirection(normal,viewMatrix); float nb=bruits(vMonde.xz*.42); float ng=uGivre*${h.neige === 'poudre' ? 'smoothstep(.86,1.,nm.y+(bruit(vMonde.xz*5.)-.5)*.16)*.42' : 'smoothstep(.38,.54,nm.y*.62+(nb-.5)*.5+(bruit(vMonde.xz*9.)-.5)*.14)*.82'}${h.fonte ? `*(1.-${h.fonte})` : ''}; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.4,.49,.64),vec3(.62,.69,.79),nb),ng); }`}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `${h.lueur ? `
          #ifdef USE_EMISSIVEMAP
            { float lu=texture2D(emissiveMap,vEmissiveMapUv).r; float vac=.86+.14*sin(uT*7.+vMonde.x*5.)*sin(uT*3.1+vMonde.z*7.); totalEmissiveRadiance=vec3(1.,.52,.17)*lu*${h.lueur.toFixed(2)}*(.35+uNuit*2.2)*vac; }
          #endif` : '#include <emissivemap_fragment>'}\n totalEmissiveRadiance+=diffuseColor.rgb*lueurs(vMonde,inverseTransformDirection(normal,viewMatrix));\n${h.fragEmission ?? ''}`,
        )
        .replace('#include <lights_fragment_begin>', h.ombre === undefined ? SOLEIL_VOILE : SOLEIL_VOILE.replace(/getShadow\( directionalShadowMap[^;]*vDirectionalShadowCoord\[ i \] \)/, `mix(1.,$&,${h.ombre.toFixed(2)})`))
        .replace('#include <opaque_fragment>', `outgoingLight=couvrir(outgoingLight,vMonde,distance(vMonde,cameraPosition));\n${h.fragFin ?? ''}\n#include <opaque_fragment>`);
  };
  return m;
}

/** Fait une fois, gardé ensuite ; mais un échec s'oublie : un fichier manqué par le réseau se redemande au lieu de manquer jusqu'au prochain rechargement. */
export function retenir<K, V>(ou: Map<K, Promise<V>>, clef: K, faire: () => Promise<V>): Promise<V> {
  const deja = ou.get(clef);
  if (deja) return deja;
  const p = faire();
  ou.set(clef, p);
  p.catch(() => ou.delete(clef));
  return p;
}

/** Une image peinte, décodée à l'écart du jeu : la monter sur la carte graphique ne prend plus qu'un instant. */
export async function lireToile(url: string): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url);
  await (t.image as HTMLImageElement).decode().catch(() => undefined);
  return t;
}
const toiles = new Map<string, Promise<THREE.Texture>>();
/** La même, lue une seule fois et partagée par toutes les matières qui la montrent. */
export const toile = (url: string): Promise<THREE.Texture> => retenir(toiles, url, () => lireToile(url));
