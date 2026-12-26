/** Le sol du pays : relief en tuiles à niveaux de détail, huit matières mélangées par leur hauteur. */
import * as THREE from 'three';
import { FIN, type Relief } from './relief.js';
import { MARGE } from './parchemin.js';
import { habiller } from '../rendu/communs.js';
import type { Qualite } from '../rendu/qualite.js';

const TUILE = 16;
const COUCHES = 8;

async function planche(url: string, srgb: boolean, aniso: number): Promise<THREE.DataArrayTexture> {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error(`Texture absente : ${url}`);
  const img = await createImageBitmap(await rep.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = img.width;
  const toile = document.createElement('canvas');
  toile.width = t;
  toile.height = t;
  const g = toile.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(t * t * 4 * COUCHES);
  for (let i = 0; i < COUCHES; i++) {
    g.drawImage(img, 0, i * t, t, t, 0, 0, t, t);
    data.set(g.getImageData(0, 0, t, t).data, i * t * t * 4);
  }
  img.close();
  const tex = new THREE.DataArrayTexture(data, t, t, COUCHES);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    /* la copie en mémoire vive ne sert plus une fois montée sur la carte graphique */
    (tex.image as { data: Uint8Array | null }).data = null;
  };
  return tex;
}

export interface Sols {
  couleur: THREE.DataArrayTexture;
  relief: THREE.DataArrayTexture;
}
let sols: Promise<Sols> | null = null;
export function chargerSols(q: Qualite): Promise<Sols> {
  const s = q.texturesFines ? '' : '-m';
  return (sols ??= Promise.all([planche(`/tex/sols-couleur${s}.webp`, true, q.anisotropie), planche(`/tex/sols-relief${s}.webp`, false, q.anisotropie)]).then(([couleur, relief]) => ({ couleur, relief })));
}

export const GLSL_SOLS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSolC,uSolR;
struct Sol { vec3 c; vec2 n; float r; };
vec2 gdx,gdy;
void couche(inout Sol s, float i, vec2 uv, float k, float a, float rug, float force){
  if(a<=.004) return;
  vec3 rel=textureGrad(uSolR,vec3(uv*k,i),gdx*k,gdy*k).rgb; float m=smoothstep(0.,.4,a*1.4-(1.-rel.b)*.4);
  if(m<=.002) return;
  vec3 c=textureGrad(uSolC,vec3(uv*k,i),gdx*k,gdy*k).rgb;
  s.c=mix(s.c,c,m); s.n=mix(s.n,(rel.rg-.5)*2.*force,m); s.r=mix(s.r,rug,m);
}
`;

export class Terrain {
  readonly groupe = new THREE.Group();
  readonly matiere: THREE.MeshStandardMaterial;
  readonly uPortee = { value: null as THREE.Texture | null };
  readonly uPorteeForce = { value: 0 };
  readonly uSurvol = { value: new THREE.Vector4(-1, -1, 0, 0) };
  readonly uGrille = { value: 0 };
  /** anneau de sélection tracé dans le sol : centre, rayon, force */
  readonly uAnneau = { value: new THREE.Vector4(0, 0, 0.6, 0) };
  private readonly tuiles: { x: number; z: number; niveaux: THREE.Mesh[] }[] = [];
  private readonly textures: THREE.Texture[] = [];

  constructor(relief: Relief, s: Sols) {
    const tex = (d: Uint8Array, w: number, h: number): THREE.DataTexture => {
      const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h);
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      this.textures.push(t);
      return t;
    };
    const peinture = tex(relief.peinture, relief.cols * 8, relief.rows * 8);
    peinture.generateMipmaps = true;
    peinture.minFilter = THREE.LinearMipmapLinearFilter;
    const matieres = tex(relief.matieres, relief.mc, relief.mr);
    const vide = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    vide.needsUpdate = true;
    this.uPortee.value = vide;
    this.matiere = habiller(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.55 }), {
      uniforms: { uSolC: { value: s.couleur }, uSolR: { value: s.relief }, uPeinture: { value: peinture }, uMatieres: { value: matieres }, uPortee: this.uPortee, uPorteeForce: this.uPorteeForce, uSurvol: this.uSurvol, uGrille: this.uGrille, uAnneau: this.uAnneau },
      sommetDecl: 'varying vec3 vNorm;',
      sommet: 'vNorm=normal;',
      fragDecl: /* glsl */ `${GLSL_SOLS} varying vec3 vNorm; uniform sampler2D uPeinture,uMatieres,uPortee; uniform float uPorteeForce,uGrille; uniform vec4 uSurvol,uAnneau; Sol sol; vec3 nMonde;`,
      fragCouleur: /* glsl */ `
        vec2 xz=vMonde.xz; gdx=dFdx(xz); gdy=dFdy(xz); nMonde=normalize(vNorm);
        vec4 pe=texture2D(uPeinture,xz/uCarteTaille); vec2 tors=(vec2(bruit(xz*1.3),bruit(xz*1.3+19.))-.5)*.9; vec4 ma=texture2D(uMatieres,(xz+tors)/uCarteTaille);
        float grand=bruits(xz*.11), moyen=bruits(xz*.52+40.); float pente=1.-nMonde.y; float dEau=(pe.b*255.-128.)/110.+.5;
        sol.c=vec3(.2,.3,.1); sol.n=vec2(0.); sol.r=.95;
        couche(sol,0.,xz,.42,1.,.94,.55);
        vec3 seche=vec3(.47,.42,.17), grasse=vec3(.19,.31,.085); vec3 tein=mix(grasse,seche,smoothstep(.25,.8,grand*.75+moyen*.25+(vMonde.y-6.)*.018)); float lh=dot(sol.c,vec3(.3,.6,.1)); sol.c=mix(sol.c,tein*(lh/.155),.62); sol.c*=.82+.36*moyen;
        couche(sol,7.,xz,.5,smoothstep(.25,.75,ma.r),.95,.6);
        if(ma.r>.02){ float br=smoothstep(.42,.72,bruits(xz*2.6)); sol.c=mix(sol.c,mix(vec3(.20,.21,.09),vec3(.27,.13,.20),br*.8),smoothstep(.3,.8,ma.r)*.6); }
        couche(sol,1.,xz,.45,pe.a*.96,.95,.7);
        couche(sol,6.,xz,.4,smoothstep(.2,.8,ma.b)*.9,.6,.6);
        /* un marais : de la mousse, et des flaques qui prennent le ciel */
        float marais=smoothstep(.25,.75,ma.b)*(1.-smoothstep(.1,.5,max(pe.r,pe.g))); float flaque=smoothstep(.54,.6,bruits(xz*.95+7.))*marais*step(pente,.12);
        sol.c=mix(sol.c,mix(vec3(.10,.15,.045),vec3(.23,.25,.08),moyen)*(.6+1.3*dot(sol.c,vec3(.3,.6,.1))/.12*.5),marais*.72);
        couche(sol,2.,xz,.34,max(smoothstep(.3,.8,ma.g+(moyen-.5)*.5),smoothstep(.16,.3,pente)*.9),.85,1.);
        float fal=max(smoothstep(.27,.42,pente),smoothstep(.45,.9,ma.a)*smoothstep(.08,.2,pente));
        if(fal>.01){ vec2 u=abs(nMonde.x)>abs(nMonde.z)?vMonde.zy:vMonde.xy; gdx=dFdx(u); gdy=dFdy(u); couche(sol,3.,u,.36,fal,.8,1.1); gdx=dFdx(xz); gdy=dFdy(xz); }
        couche(sol,4.,xz,.62,max(pe.g*.98,smoothstep(.78,.5,dEau)*.95),.9,.8);
        couche(sol,5.,xz,.9,pe.r,.72,.9);
        float mouille=clamp(smoothstep(.72,.42,dEau)+uMouille*.55+ma.b*.15,0.,1.); sol.c*=mix(1.,.5,mouille); sol.r=mix(sol.r,.32,mouille*.8);
        sol.c=mix(sol.c,vec3(.035,.06,.05),flaque*.9); sol.r=mix(sol.r,.06,flaque); sol.n*=1.-flaque;
        sol.c*=mix(1.,.62,pe.a); sol.c*=.9+.2*grand;
        if(uPorteeForce>.001){ vec2 pu=xz/uCarteTaille; float po=texture2D(uPortee,pu).r; float fp=fwidth(po)+.0006; float bord=(1.-smoothstep(.6,1.7,abs(po-.5)/fp))*smoothstep(.0,.03,fp)*smoothstep(.5,.95,texture2D(uCarteBrume,pu).r); sol.c=mix(sol.c,sol.c*1.16+vec3(.03,.027,.012),smoothstep(.5,.62,po)*uPorteeForce); sol.c=mix(sol.c,vec3(.95,.74,.3),bord*.7*uPorteeForce); }
        /* le sol s'assombrit sous le héros choisi : ses pieds se détachent, quelle que soit la terre */
        if(uAnneau.w>.001) sol.c*=mix(1.,.5,smoothstep(1.,.15,length((xz-uAnneau.xy)*vec2(1.5,2.1)))*uAnneau.w);
        diffuseColor.rgb=sol.c;`,
      fragRugosite: 'roughnessFactor=sol.r;',
      fragNormale: /* glsl */ `{ vec3 nn=normalize(nMonde+vec3(sol.n.x,0.,-sol.n.y)*.9); normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`,
      fragEmission: /* glsl */ `
        if(uSurvol.z>0.){ vec2 c=abs(vMonde.xz-uSurvol.xy-.5); float d=max(c.x,c.y); float q=length(max(c-.34,0.))-.1; float li=smoothstep(.05,.0,abs(q))*step(d,.6); totalEmissiveRadiance+=mix(vec3(1.,.8,.35),vec3(1.,.25,.15),uSurvol.w)*li*uSurvol.z*.9; }
        if(uAnneau.w>.001){ vec2 q=vMonde.xz-uAnneau.xy; float d=length(q); float an=atan(q.y,q.x); float r=uAnneau.z*(1.+.05*sin(uT*3.)); float cr=smoothstep(.04,.012,abs(d-r)); float pt=smoothstep(.035,.012,abs(d-r*1.17))*step(.35,fract(an*2.546+uT*.35)); float in2=smoothstep(r,r*.55,d)*.0+smoothstep(r*.45,r,d)*step(d,r)*.22; totalEmissiveRadiance+=vec3(1.,.72,.25)*(cr*.85+pt*.6+in2*.5)*uAnneau.w; }
        if(uGrille>.001){ vec2 g=abs(fract(vMonde.xz-.5)-.5); float l=smoothstep(.03,.0,min(g.x,g.y)); totalEmissiveRadiance+=vec3(.5,.45,.3)*l*uGrille*.22; }`,
    });
    this.construire(relief);
  }

  private construire(r: Relief): void {
    const indices = [1, 2, 4].map((pas) => {
      const n = (TUILE * FIN) / pas;
      const w = n + 3; /* jupe d'un rang de chaque côté */
      const idx: number[] = [];
      for (let y = 0; y < w - 1; y++)
        for (let x = 0; x < w - 1; x++) {
          const a = y * w + x;
          if ((x + y) & 1) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
          else idx.push(a, a + w, a + w + 1, a, a + w + 1, a + 1);
        }
      return { pas, n, w, index: new THREE.BufferAttribute(new Uint16Array(idx), 1) };
    });
    for (let tz = 0; tz < Math.ceil(r.rows / TUILE); tz++)
      for (let tx = 0; tx < Math.ceil(r.cols / TUILE); tx++) {
        const niveaux = indices.map(({ pas, w, index }) => {
          const pos = new Float32Array(w * w * 3);
          const nor = new Int8Array(w * w * 4);
          for (let y = 0; y < w; y++)
            for (let x = 0; x < w; x++) {
              const jupe = x === 0 || y === 0 || x === w - 1 || y === w - 1;
              const gx = Math.min(r.hc - 1, tx * TUILE * FIN + Math.min(w - 3, Math.max(0, x - 1)) * pas);
              const gy = Math.min(r.hr - 1, tz * TUILE * FIN + Math.min(w - 3, Math.max(0, y - 1)) * pas);
              const i = (y * w + x) * 3;
              const bord = gx === 0 || gy === 0 || gx === r.hc - 1 || gy === r.hr - 1;
              pos[i] = gx / FIN;
              pos[i + 1] = r.hauteurs[gy * r.hc + gx]! - (jupe ? (bord ? 9 : 0.5) : 0);
              pos[i + 2] = gy / FIN;
              const h = (a: number, b: number): number => r.hauteurs[Math.min(r.hr - 1, Math.max(0, b)) * r.hc + Math.min(r.hc - 1, Math.max(0, a))]!;
              const nx = h(gx - 1, gy) - h(gx + 1, gy);
              const nz = h(gx, gy - 1) - h(gx, gy + 1);
              const l = Math.hypot(nx, 2 / FIN, nz);
              const j = (y * w + x) * 4;
              nor[j] = (nx / l) * 127;
              nor[j + 1] = (2 / FIN / l) * 127;
              nor[j + 2] = (nz / l) * 127;
            }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
          g.setIndex(index);
          g.computeBoundingSphere();
          const m = new THREE.Mesh(g, this.matiere);
          m.receiveShadow = true;
          m.castShadow = true;
          m.matrixAutoUpdate = false;
          m.visible = false;
          this.groupe.add(m);
          return m;
        });
        this.tuiles.push({ x: (tx + 0.5) * TUILE, z: (tz + 0.5) * TUILE, niveaux });
      }
  }

  /** Choisit le niveau de détail selon l'éloignement du point regardé. */
  ajuster(cible: THREE.Vector3, recul: number): void {
    for (const t of this.tuiles) {
      const d = Math.max(0, Math.hypot(t.x - cible.x, t.z - cible.z) - TUILE * 0.7) + recul * 0.75;
      const k = d < 24 ? 0 : d < 52 ? 1 : 2;
      t.niveaux.forEach((m, i) => (m.visible = i === k));
    }
  }

  liberer(): void {
    for (const t of this.tuiles) for (const m of t.niveaux) m.geometry.dispose();
    for (const t of this.textures) t.dispose();
    this.matiere.dispose();
  }
}

/** La nappe des rivières, posée au niveau calculé par le relief. */
export function construireEau(r: Relief): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  const cour: number[] = [];
  const vus = new Map<number, number>();
  const W = r.hc;
  const pw = r.cols * 8;
  const dist = (x: number, y: number): number => (r.peinture[(Math.min(r.rows * 8 - 1, y * 2) * pw + Math.min(pw - 1, x * 2)) * 4 + 2]! - 128) / 110 + 0.5;
  const sommet = (x: number, y: number): number => {
    const k = y * W + x;
    const v = vus.get(k);
    if (v !== undefined) return v;
    const n = pos.length / 3;
    pos.push(x / FIN, r.eauNiveau[k]! + 0.03, y / FIN);
    const h = (a: number, b: number): number => r.eauNiveau[Math.min(r.hr - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))]!;
    const gx = h(x - 10, y) - h(x + 10, y);
    const gz = h(x, y - 10) - h(x, y + 10);
    const l = Math.hypot(gx, gz) || 1;
    cour.push(gx / l, gz / l);
    vus.set(k, n);
    return n;
  };
  for (let y = 0; y < r.hr - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      if (dist(x, y) > 0.95 && dist(x + 1, y + 1) > 0.95) continue;
      const a = sommet(x, y);
      const b = sommet(x + 1, y);
      const c = sommet(x, y + 1);
      const d = sommet(x + 1, y + 1);
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('courant', new THREE.Float32BufferAttribute(cour, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const peinture = new THREE.DataTexture(r.peinture as Uint8Array<ArrayBuffer>, pw, r.rows * 8);
  peinture.minFilter = peinture.magFilter = THREE.LinearFilter;
  peinture.needsUpdate = true;
  const m = habiller(new THREE.MeshStandardMaterial({ color: 0x1b4a52, roughness: 0.07, metalness: 0, transparent: true, envMapIntensity: 1.5 }), {
    neige: false,
    uniforms: { uPeinture: { value: peinture } },
    sommetDecl: 'attribute vec2 courant; varying vec2 vCour;',
    sommet: 'vCour=courant;',
    fragDecl: /* glsl */ `uniform sampler2D uPeinture; varying vec2 vCour; float ecume;
      float nappe(vec2 p){ return bruit(p*3.1)*.55+bruit(p*6.7+9.)*.3+bruit(p*13.+3.)*.15; }
      float vague(vec2 p, vec2 c, float t){ float a=fract(t*.45),b=fract(t*.45+.5); return mix(nappe(p-c*a*1.5),nappe(p+17.3-c*b*1.5),abs(a-.5)*2.); }`,
    fragCouleur: /* glsl */ `
      float dE=(texture2D(uPeinture,vMonde.xz/uCarteTaille).b*255.-128.)/110.+.5; vec2 cr=normalize(vCour+1e-4); float vg=vague(vMonde.xz,cr,uT);
      float prof=smoothstep(.62,.12,dE); ecume=smoothstep(.50,.66,dE+(vg-.5)*.42)*.8+smoothstep(.66,.80,vg)*.28;
      diffuseColor.rgb=mix(vec3(.15,.25,.21),vec3(.025,.085,.10),prof); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.82,.84),clamp(ecume,0.,.85));
      diffuseColor.a=mix(.5,.9,prof)+ecume*.3; diffuseColor.a*=smoothstep(.86,.64,dE);`,
    fragNormale: /* glsl */ `{ float e=.06; float a=vague(vMonde.xz,cr,uT), b=vague(vMonde.xz+vec2(e,0.),cr,uT), c=vague(vMonde.xz+vec2(0.,e),cr,uT); vec3 nw=normalize(vec3((a-b)*1.1,1.,(a-c)*1.1)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`,
    fragRugosite: 'roughnessFactor=mix(.07,.7,clamp(ecume,0.,1.));',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Le parchemin : les terres inconnues sont une carte ancienne posée sur le pays.
 * Il est opaque et dessiné en premier : ce qu'il cache ne coûte rien à peindre.
 */
export function construireParchemin(r: Relief, dessin: HTMLCanvasElement, fond: HTMLCanvasElement, anisotropie: number): THREE.Mesh {
  const bord = 46;
  const nx = r.cols + bord * 2;
  const nz = r.rows + bord * 2;
  const g = new THREE.PlaneGeometry(nx, nz, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(r.cols / 2, 0, r.rows / 2);
  const p = g.attributes['position'] as THREE.BufferAttribute;
  /* une feuille souple posée sur les sommets */
  const w = nx + 1;
  let h = new Float32Array(p.count);
  const sol = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const cx = Math.min(r.cols - 0.5, Math.max(0.5, x));
    const cz = Math.min(r.rows - 0.5, Math.max(0.5, z));
    const dehors = Math.hypot(x - cx, z - cz);
    if (dehors > 4) h[i] = r.hauteur(cx, cz) * Math.exp(-dehors * 0.07);
    else {
      let m = 0;
      for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) m = Math.max(m, r.hauteur(Math.min(r.cols, Math.max(0, cx + a / 4)), Math.min(r.rows, Math.max(0, cz + b / 4))));
      h[i] = m * Math.exp(-dehors * 0.07);
    }
    sol[i] = h[i]!;
  }
  const passe = (agreger: (a: number, b: number, c: number) => number, tours: number): void => {
    for (let t = 0; t < tours; t++)
      for (const pas of [1, w]) {
        const o = new Float32Array(h.length);
        for (let i = 0; i < h.length; i++) o[i] = agreger(h[Math.max(0, i - pas)]!, h[i]!, h[Math.min(h.length - 1, i + pas)]!);
        h = o;
      }
  };
  passe((q, c, d) => Math.max(q, c, d), 2);
  passe((q, c, d) => (q + c * 2 + d) / 4, 7);
  /* jamais plus bas que le plus haut rocher du voisinage : rien ne perce la feuille */
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(h[i]!, sol[i]!) + 0.12);
  g.setAttribute('aSol', new THREE.BufferAttribute(sol, 1));
  g.computeVertexNormals();
  const encre = new THREE.CanvasTexture(dessin);
  encre.colorSpace = THREE.NoColorSpace;
  encre.anisotropy = Math.max(2, anisotropie);
  encre.generateMipmaps = true;
  encre.minFilter = THREE.LinearMipmapLinearFilter;
  const teinte = new THREE.CanvasTexture(fond);
  teinte.colorSpace = THREE.SRGBColorSpace;
  const m = habiller(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, envMapIntensity: 0.55 }), {
    neige: false,
    horsCarte: true,
    sansAir: true,
    uniforms: { uEncre: { value: encre }, uTeinte: { value: teinte }, uPoints: { value: new THREE.Vector2(dessin.width, dessin.height) } },
    sommetDecl: 'attribute float aSol;',
    sommet: /* glsl */ `{ vec2 u=position.xz/uCarteTaille; float dans=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); float ex=texture2D(uCarteBrume,clamp(u,.002,.998)).r*dans; transformed.y=mix(transformed.y,aSol+.1,smoothstep(0.,.45,ex))+smoothstep(.2,.5,ex)*.14-smoothstep(.62,1.,ex)*3.; }`,
    fragDecl: /* glsl */ `uniform sampler2D uEncre,uTeinte; uniform vec2 uPoints; uniform float uBraise;`,
    fragCouleur: /* glsl */ `vec2 cu=vMonde.xz/uCarteTaille; float dedans=step(0.,cu.x)*step(cu.x,1.)*step(0.,cu.y)*step(cu.y,1.);
      float s=bordConnu(vMonde.xz)*dedans; if(s>.5) discard;
      vec2 feuille=(vMonde.xz+${MARGE.toFixed(1)})/(uCarteTaille+${(MARGE * 2).toFixed(1)});
      vec2 hors=max(-feuille,feuille-1.)*(uCarteTaille+${(MARGE * 2).toFixed(1)}); float dh=max(hors.x,hors.y)+(bruits(vMonde.xz*.9)-.5)*1.1;
      vec2 fv=vec2(feuille.x,1.-feuille.y); vec3 papier=texture2D(uTeinte,fv).rgb*.8; vec3 en=texture2D(uEncre,fv).rgb;
      vec2 pas=fwidth(fv*uPoints); float flou=clamp(max(pas.x,pas.y)*.75,.07,.5); vec3 net=smoothstep(.5-flou,.5+flou,en); papier=mix(papier,vec3(.56,.41,.205),net.b*.55);
      float use=.8+.2*bruit(vMonde.xz*3.1); papier=mix(papier,vec3(.036,.016,.007),clamp(net.r*.92+en.r*.3,0.,.94)*use); papier=mix(papier,vec3(.2,.022,.012),net.g*.95*use);
      float fibre=bruit(vMonde.xz*vec2(9.,31.))*.5+bruit(vMonde.xz*23.)*.5; papier*=.9+.18*fibre;
      float brule=smoothstep(.12,.5,s)+smoothstep(-1.4,0.,dh)*.8; papier=mix(papier,vec3(.12,.055,.02),clamp(brule*brule*.95,0.,1.));
      float bois=bruits(vec2(vMonde.x*.9+bruit(vMonde.xz*.2)*2.,vMonde.z*.05)); vec3 table=mix(vec3(.05,.026,.013),vec3(.10,.052,.024),bois)*(.45+.55*smoothstep(0.,2.2,dh));
      diffuseColor.rgb=dh>0.?table:papier*1.02;`,
    fragNormale: /* glsl */ `{ float e=.35; vec2 q=vMonde.xz*.55; vec3 pli=vec3(bruits(q-vec2(e,0.))-bruits(q+vec2(e,0.)),2.6,bruits(q-vec2(0.,e))-bruits(q+vec2(0.,e))); normal=normalize(normal+(viewMatrix*vec4(pli.x*.9,0.,pli.z*.9,0.)).xyz); }`,
    fragEmission: /* glsl */ `totalEmissiveRadiance+=vec3(1.,.36,.07)*uBraise*smoothstep(.34,.5,s)*step(.001,s)*(1.6+1.4*bruit(vMonde.xz*5.+uT*2.));`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  return mesh;
}
