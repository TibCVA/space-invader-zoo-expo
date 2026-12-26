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

export const communs = {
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
};

/** D'où l'on regarde : les dessins peints pivotent pour rester face au spectateur. */
export const vue = {
  azimut: 0,
  /** redressement supplémentaire quand on regarde de haut */
  dresse: 0,
};

/** Tourne vers le spectateur tous les dessins posés d'une scène. */
export function faireFace(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    if (o.userData['peint']) o.rotation.y = vue.azimut;
  });
}

export const GLSL_BRUIT = /* glsl */ `
float hachage(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float bruit(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hachage(i),hachage(i+vec2(1.,0.)),f.x),mix(hachage(i+vec2(0.,1.)),hachage(i+vec2(1.,1.)),f.x),f.y); }
float bruits(vec2 p){ return bruit(p)*.55+bruit(p*2.13+7.7)*.28+bruit(p*4.31+3.1)*.17; }
`;

export const GLSL_BRUME = /* glsl */ `
uniform sampler2D uCarteBrume; uniform vec2 uCarteTaille; uniform float uT,uAirDensite,uAirPortee,uNuit,uGivre,uMouille,uVent; uniform vec3 uBrumeAir,uSoleilDir,uSoleilCol;
/** découpe du pays connu : le parchemin s'arrête à .5, l'ombre de sa tranche va jusqu'à .8 */
vec2 lireBrume(vec2 xz){ vec2 b=texture2D(uCarteBrume,xz/uCarteTaille).rg; b.r+=((bruit(xz*1.25)-.5)*.42+(bruit(xz*4.7+9.)-.5)*.16)*smoothstep(0.,.12,b.r)*smoothstep(1.,.88,b.r); return b; }
float bordConnu(vec2 xz){ return lireBrume(xz).r; }
vec3 couvrir(vec3 c, vec3 w, float dist){
  #ifndef SANS_AIR
  float air=1.-exp(-pow(dist/uAirPortee,2.2)*uAirDensite); float bas=smoothstep(6.,0.,w.y)*.1*uAirDensite; vec3 vers=normalize(w-cameraPosition); float dor=pow(max(dot(vers,uSoleilDir),0.),6.);
  c=mix(c,uBrumeAir*(.62+.5*dor)+uSoleilCol*dor*.06,clamp(air+bas*smoothstep(8.,40.,dist),0.,.92));
  /* jour de brume : des nappes qui glissent sur les prés, jamais assez épaisses pour cacher un lieu */
  if(uAirDensite>2.){ float nappe=smoothstep(.4,.72,bruits(w.xz*.15+vec2(uT*.03,uT*.017))); c=mix(c,uBrumeAir*.86,.06+nappe*.34); }
  #endif
  #ifndef SANS_CARTE
  vec2 b=lireBrume(w.xz); float g=dot(c,vec3(.3,.59,.11)); c=mix(mix(vec3(g),c,.62)*vec3(.74,.75,.8),c,b.g*.85+.15); c*=mix(.3,1.,smoothstep(.44,.86,b.r));
  #endif
  return c; }
`;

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
  /** effondre les sommets situés sous la brume (arbres, herbes) */
  masquer?: boolean;
  uniforms?: Record<string, THREE.IUniform>;
  /** morceaux GLSL supplémentaires */
  sommetDecl?: string;
  sommet?: string;
  sommetFin?: string;
  fragDecl?: string;
  fragCouleur?: string;
  fragNormale?: string;
  fragRugosite?: string;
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
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>\n${h.fragNormale ?? ''}
          ${h.neige === false ? '' : `{ vec3 nm=inverseTransformDirection(normal,viewMatrix); float ng=uGivre*${h.neige === 'poudre' ? 'smoothstep(.86,1.,nm.y+(bruit(vMonde.xz*5.)-.5)*.16)*.42' : 'smoothstep(.5,.86,nm.y*.62+bruits(vMonde.xz*.42)*.5+(bruit(vMonde.xz*4.)-.5)*.16-.12)*.72'}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.77,.86),ng); }`}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `${h.lueur ? `
          #ifdef USE_EMISSIVEMAP
            { float lu=texture2D(emissiveMap,vEmissiveMapUv).r; float vac=.86+.14*sin(uT*7.+vMonde.x*5.)*sin(uT*3.1+vMonde.z*7.); totalEmissiveRadiance=vec3(1.,.52,.17)*lu*${h.lueur.toFixed(2)}*(.35+uNuit*2.2)*vac; }
          #endif` : '#include <emissivemap_fragment>'}\n${h.fragEmission ?? ''}`,
        )
        .replace('#include <opaque_fragment>', `outgoingLight=couvrir(outgoingLight,vMonde,distance(vMonde,cameraPosition));\n${h.fragFin ?? ''}\n#include <opaque_fragment>`);
  };
  return m;
}
