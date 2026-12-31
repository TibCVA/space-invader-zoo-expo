/**
 * Ce qui reste à faire scintille : quelques éclats discrets sur chaque lieu, par tous les temps. La couleur
 * dit à quoi s'attendre : or vif, à ramasser ; or pâle, à visiter ; braise, à combattre ; violet, à ne
 * pas manquer. Un seul dessin pour tout le pays, et tout le mouvement dans le programme.
 */
import * as THREE from 'three';
import type { EtatDuLieu, MapObject } from '@auvergne/engine';
import { communs } from '../rendu/communs.js';

type Rang = 'visiter' | 'ramasser' | 'combattre' | 'merveille';
/** couleur, force, éclats par lieu */
export const TONS: Record<Rang, readonly [THREE.Color, number, number]> = {
  visiter: [new THREE.Color(0xffe2a0), 0.8, 2],
  ramasser: [new THREE.Color(0xffb428), 1.15, 2],
  combattre: [new THREE.Color(0xff6a34), 0.8, 2],
  merveille: [new THREE.Color(0xa874ff), 1.5, 4],
};
const MERVEILLES: ReadonlySet<MapObject['kind']> = new Set(['artefact', 'sceau', 'maison_tresor', 'quete', 'banque', 'marche_noir']);
const BUTIN: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'coffre', 'caravane']);
/** À quoi l'on reconnaît un lieu, qu'il ait ou non quelque chose à donner. */
export const rangDe = (o: MapObject): Rang => (o.kind === 'garde' ? 'combattre' : MERVEILLES.has(o.kind) ? 'merveille' : BUTIN.has(o.kind) ? 'ramasser' : 'visiter');

/** Ce qu'un lieu promet aujourd'hui à qui le regarde ; `null` : plus rien, ou on n'en sait rien. Seul brille ce qui reste à faire. */
export function promesse(o: MapObject, e: EtatDuLieu | null | undefined): { rang: Rang; force: number } | null {
  switch (e?.statut) {
    case 'a_faire':
      return { rang: rangDe(o), force: 1 };
    /* il brille moins : la compagnie qui le garde, elle, se voit déjà */
    case 'garde':
    case 'a_rival':
      return { rang: rangDe(o), force: 0.8 };
    case 'empeche':
      return { rang: 'visiter', force: 0.45 };
    default:
      return null;
  }
}

/** Un lieu connu, prêt à scintiller. */
export interface Promis {
  objet: MapObject;
  etat: EtatDuLieu | null | undefined;
  /** pied du lieu, largeur et hauteur de ce qu'on y voit */
  en: THREE.Vector3;
  large: number;
  haut: number;
}

const PAR_LIEU = Math.max(...Object.values(TONS).map((t) => t[2]));

export class Lueurs {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(lieux: number) {
    const g = new THREE.BufferGeometry();
    for (const [nom, k] of [['position', 3], ['aBoite', 3], ['aTon', 4]] as const) g.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(lieux * PAR_LIEU * k), k).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uT: communs.uT, uGivre: communs.uGivre, uNuit: communs.uNuit, uEchelle: { value: 600 }, uPixel: { value: 1 } },
        vertexShader: /* glsl */ `attribute vec3 aBoite; attribute vec4 aTon; uniform float uT,uEchelle,uPixel; varying vec4 vTon; varying float vFin;
          float h(float n){ return fract(sin(n*12.9898)*43758.547); }
          void main(){ /* chacun son tour : un éclat s'éteint quand le suivant s'allume, le lieu ne reste jamais muet */
            float g=floor(aBoite.z), f=aBoite.z-g, t=uT/(2.6+1.6*h(g))+h(g+.5)*9.+f, n=mod(floor(t),64.), k=fract(t)/.6;
            if(k>=1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
            float r=g+f*7.3+n*1.37; vec4 v=viewMatrix*vec4(position+vec3(0.,(.08+.6*h(r+.3))*aBoite.y,0.),1.); v.x+=(h(r)-.5)*aBoite.x;
            gl_Position=projectionMatrix*v; vec4 d=projectionMatrix*vec4(v.xy,v.z+aBoite.x*.5+.15,1.); gl_Position.z=d.z/d.w*gl_Position.w;
            float s=sin(k*3.14159); s*=s; gl_PointSize=clamp((.26+.18*aTon.w)*uEchelle/max(.1,-v.z),12.*uPixel,40.*uPixel)*(.55+.45*s); vFin=gl_PointSize; vTon=vec4(aTon.rgb,aTon.w*s); }`,
        /* les branches ne sont jamais plus fines qu'un pixel : l'éclat brille, il ne grésille pas */
        fragmentShader: /* glsl */ `uniform float uGivre,uNuit; varying vec4 vTon; varying float vFin;
          void main(){ vec2 q=abs(gl_PointCoord*2.-1.); float d=length(q), w=max(.1,1.6/max(vFin,1.));
            float b=max(0.,1.-q.x/w)*pow(max(0.,1.-q.y),2.)+max(0.,1.-q.y/w)*pow(max(0.,1.-q.x),2.); float c=exp(-d*d*16.), o=exp(-d*d*4.5)*max(0.,1.-d);
            vec3 t=vTon.rgb; vec3 l=t*(b*1.5+o*.5)+mix(t,vec3(1.),.55)*c*1.7; float a=min(1.,b*.7+c+o*.4);
            /* sur la neige, le blanc ne se voit pas : l'éclat y prend une couleur franche, et couvre */
            float n=uGivre*(1.-uNuit); l=mix(l,t*t*min(1.2,b*1.3+c*1.3+o*.8),n); a*=mix(.35,1.,n); gl_FragColor=vec4(l*vTon.w,a*min(1.,vTon.w)); }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  /** `pixels` : points de l'image par point de l'écran. */
  taille(h: number, fov: number, pixels: number): void {
    const u = this.points.material.uniforms;
    u['uEchelle']!.value = h / Math.tan((fov * Math.PI) / 360) / 2;
    u['uPixel']!.value = pixels;
  }

  poser(lieux: Iterable<Promis>): void {
    const { position, aBoite, aTon } = this.points.geometry.attributes as Record<'position' | 'aBoite' | 'aTon', THREE.BufferAttribute>;
    let i = 0;
    for (const l of lieux) {
      const p = promesse(l.objet, l.etat);
      if (!p) continue;
      const [ton, force, nombre] = TONS[p.rang];
      /* le même lieu garde ses éclats d'un tour à l'autre */
      const graine = (l.objet.at.col * 7 + l.objet.at.row * 131) % 997;
      for (let k = 0; k < nombre; k++, i++) {
        position.setXYZ(i, l.en.x, l.en.y, l.en.z);
        aBoite.setXYZ(i, l.large, l.haut, graine + k / nombre);
        aTon.setXYZW(i, ton.r, ton.g, ton.b, force * p.force);
      }
    }
    this.points.geometry.setDrawRange(0, i);
    for (const a of [position, aBoite, aTon]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, i * a.itemSize);
      a.needsUpdate = i > 0;
    }
  }

  liberer(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
