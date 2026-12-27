/** Particules : un anneau de grains, tout le mouvement dans le shader, un seul dessin. */
import * as THREE from 'three';
import { communs } from './communs.js';

export type Grain = 'fumee' | 'etincelle' | 'poussiere' | 'eclat' | 'feuille' | 'eau' | 'magie' | 'debris';
const GENRE: Record<Grain, number> = { fumee: 0, poussiere: 0, eau: 0, etincelle: 1, magie: 1, eclat: 2, feuille: 3, debris: 4 };

export interface Emission {
  grain: Grain;
  en: THREE.Vector3;
  nombre?: number;
  couleur?: THREE.ColorRepresentation;
  couleur2?: THREE.ColorRepresentation;
  /** rayon de naissance, vitesse, gravité, durée, taille */
  rayon?: number;
  vitesse?: number;
  vers?: THREE.Vector3;
  gravite?: number;
  duree?: number;
  taille?: number;
  /** étalement des naissances, en secondes */
  etale?: number;
}

export class Particules {
  readonly points: THREE.Points;
  private readonly n: number;
  private i = 0;
  private sale = false;
  private min = Infinity;
  private max = -1;
  private readonly uEchelle = { value: 600 };

  constructor(
    capacite: number,
    private readonly densite: number,
  ) {
    this.n = capacite;
    const g = new THREE.BufferGeometry();
    const a = (nom: string, k: number): void => {
      const b = new THREE.BufferAttribute(new Float32Array(capacite * k), k);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nom, b);
    };
    a('position', 3);
    a('vit', 4); /* xyz + gravité */
    a('vie', 4); /* naissance, durée, taille, genre */
    a('teinte', 4); /* rvb + hasard */
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: communs.uT, uEchelle: this.uEchelle, uSoleilCol: communs.uSoleilCol, uNuit: communs.uNuit },
      vertexShader: /* glsl */ `attribute vec4 vit,vie,teinte; uniform float uT,uEchelle; varying vec4 vC; varying vec2 vG; varying float vR,vFin;
        void main(){ float t=uT-vie.x; float k=t/max(vie.y,.001); if(k<0.||k>1.||vie.y<=0.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
          vec3 p=position+vit.xyz*(vie.w<.5?(1.-exp(-t*2.2))/2.2:t); p.y+=.5*vit.w*t*t; p.x+=sin(uT*2.+teinte.w*40.)*.06*(vie.w>3.5?0.:vie.w>2.5?6.:1.)*k;
          vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=vie.z*(vie.w<.5?.5+k*1.6:vie.w<1.5?1.-k*.7:vie.w<2.5?sin(k*3.1416):1.);
          gl_PointSize=min(256.,s*uEchelle/max(.1,-v.z)); vFin=gl_PointSize; vC=vec4(teinte.rgb,k); vG=vec2(vie.w,teinte.w); vR=teinte.w*6.28+uT*(teinte.w-.5)*(vie.w>3.5?18.:3.); }`,
      fragmentShader: /* glsl */ `varying vec4 vC; varying vec2 vG; varying float vR,vFin; uniform vec3 uSoleilCol; uniform float uNuit;
        void main(){ vec2 q=gl_PointCoord*2.-1.; float c=cos(vR),s=sin(vR); q=mat2(c,-s,s,c)*q; float d=length(q),k=vC.a; vec3 col=vC.rgb; float a;
          if(vG.x<.5){ a=smoothstep(1.,.1,d)*(1.-smoothstep(.35,1.,k))*smoothstep(0.,.08,k)*.42; col*=mix(.55,.95,smoothstep(.6,-.7,gl_PointCoord.y*2.-1.))*(1.-uNuit*.6); gl_FragColor=vec4(col*a,a); }
          else if(vG.x<1.5){ a=pow(max(0.,1.-d),2.2)*(1.-k*k); gl_FragColor=vec4(col*a*4.5,a*.15); }
          /* une branche n'est jamais plus fine qu'un pixel : un petit éclat luit, il ne clignote pas */
          else if(vG.x<2.5){ float br=min(9.,vFin/3.2); float r=max(0.,1.-abs(q.x)*br)*max(0.,1.-abs(q.y))+max(0.,1.-abs(q.y)*br)*max(0.,1.-abs(q.x))+pow(max(0.,1.-d),5.); gl_FragColor=vec4(col*r*3.5,0.); }
          else if(vG.x>3.5){ float an=max(abs(q.x)+q.y*.35,abs(q.y)*(.9+vG.y*.6)); if(an>.66||k>.92) discard; gl_FragColor=vec4(col*(.45+.75*step(q.x*.6,q.y)),1.); }
          else { float f=step(abs(q.y),(1.-q.x*q.x)*.5)*(1.-smoothstep(.8,1.,k)); if(f<.5) discard; gl_FragColor=vec4(col*(.6+.4*abs(sin(vR))),1.); } }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  taille(h: number, fov: number): void {
    this.uEchelle.value = h / Math.tan((fov * Math.PI) / 360);
  }

  emettre(e: Emission): void {
    const g = this.points.geometry;
    const [P, V, L, C] = ['position', 'vit', 'vie', 'teinte'].map((n) => g.attributes[n] as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const nb = Math.max(1, Math.round((e.nombre ?? 10) * this.densite));
    const c1 = new THREE.Color(e.couleur ?? 0xffffff);
    const c2 = new THREE.Color(e.couleur2 ?? e.couleur ?? 0xffffff);
    const c = new THREE.Color();
    for (let k = 0; k < nb; k++) {
      const i = this.i;
      this.i = (this.i + 1) % this.n;
      const th = Math.random() * 6.283;
      const u = Math.random() * 2 - 1;
      const s = Math.sqrt(1 - u * u);
      const r = (e.rayon ?? 0.1) * Math.cbrt(Math.random());
      const v = (e.vitesse ?? 0.5) * (0.4 + Math.random() * 0.8);
      const [dx, dy, dz] = [Math.cos(th) * s, u, Math.sin(th) * s];
      P.setXYZ(i, e.en.x + dx * r, e.en.y + dy * r, e.en.z + dz * r);
      V.setXYZW(i, dx * v + (e.vers?.x ?? 0), dy * v + (e.vers?.y ?? 0), dz * v + (e.vers?.z ?? 0), e.gravite ?? 0);
      L.setXYZW(i, communs.uT.value + Math.random() * (e.etale ?? 0), (e.duree ?? 1) * (0.6 + Math.random() * 0.8), (e.taille ?? 0.1) * (0.6 + Math.random() * 0.8), GENRE[e.grain]);
      c.copy(c1).lerp(c2, Math.random());
      C.setXYZW(i, c.r, c.g, c.b, Math.random());
      this.min = Math.min(this.min, i);
      this.max = Math.max(this.max, i);
    }
    this.sale = true;
  }

  envoyer(): void {
    if (!this.sale) return;
    this.sale = false;
    for (const n of ['position', 'vit', 'vie', 'teinte']) {
      const a = this.points.geometry.attributes[n] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(this.min * a.itemSize, (this.max - this.min + 1) * a.itemSize);
      a.needsUpdate = true;
    }
    this.min = Infinity;
    this.max = -1;
  }

  liberer(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
