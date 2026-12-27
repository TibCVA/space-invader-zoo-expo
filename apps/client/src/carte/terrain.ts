/** Le sol du pays : relief en tuiles à niveaux de détail, huit matières mélangées par leur hauteur. */
import * as THREE from 'three';
import { Pierres } from './ponts.js';
import { FIN, type Relief } from './relief.js';
import { MARGE } from './parchemin.js';
import { habiller, retenir } from '../rendu/communs.js';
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
const sols = new Map<string, Promise<Sols>>();
/** téléphones et petites cartes : une seule projection par paroi, ni caustiques ni second reflet */
let leger = false;
export function chargerSols(q: Qualite): Promise<Sols> {
  leger = q.nom === 'eco' || q.nom === 'moyen';
  const s = q.texturesFines ? '' : '-m';
  return retenir(sols, s, async () => {
    const [couleur, relief] = await Promise.all([planche(`/tex/sols-couleur${s}.webp`, true, q.anisotropie), planche(`/tex/sols-relief${s}.webp`, false, q.anisotropie)]);
    return { couleur, relief };
  });
}

export const GLSL_SOLS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSolC,uSolR;
`;

const GLSL_COUCHES = /* glsl */ `
struct Sol { vec3 c; vec3 n; float r; };
vec2 gdx,gdy; vec3 mdx,mdy;
void couche(inout Sol s, float i, vec2 uv, float k, float a, float rug, float force){
  if(a<=.004) return;
  vec3 rel=textureGrad(uSolR,vec3(uv*k,i),gdx*k,gdy*k).rgb; float m=smoothstep(0.,.4,a*1.4-(1.-rel.b)*.4);
  if(m<=.002) return;
  vec3 c=textureGrad(uSolC,vec3(uv*k,i),gdx*k,gdy*k).rgb;
  s.c=mix(s.c,c,m); s.n=mix(s.n,vec3(rel.r-.5,0.,.5-rel.g)*2.*force,m); s.r=mix(s.r,rug,m);
}
/** la même chose sur une paroi : trois projections selon l'orientation, la pierre ne s'étire plus */
void paroi(inout Sol s, float i, float k, float a, float rug, float force, vec3 nm){
  if(a<=.004) return;
  vec3 w=abs(nm)*vec3(1.,.92,1.);
  #ifdef LEGER
    w=step(vec3(max(max(w.x,w.y),w.z)-1e-4),w); w/=w.x+w.y+w.z;
  #else
    w=pow(w,vec3(6.)); w/=w.x+w.y+w.z; w=max(w-.09,0.); w/=w.x+w.y+w.z;
  #endif
  vec3 c=vec3(0.),n=vec3(0.),q; float h=0.;
  if(w.y>0.){ vec2 u=vMonde.xz*k; q=textureGrad(uSolR,vec3(u,i),mdx.xz*k,mdy.xz*k).rgb; h+=q.b*w.y; n+=vec3(q.r-.5,0.,.5-q.g)*w.y; c+=textureGrad(uSolC,vec3(u,i),mdx.xz*k,mdy.xz*k).rgb*w.y; }
  if(w.x>0.){ vec2 u=vMonde.zy*k; q=textureGrad(uSolR,vec3(u,i),mdx.zy*k,mdy.zy*k).rgb; h+=q.b*w.x; n+=vec3(0.,q.g-.5,q.r-.5)*w.x; c+=textureGrad(uSolC,vec3(u,i),mdx.zy*k,mdy.zy*k).rgb*w.x; }
  if(w.z>0.){ vec2 u=vMonde.xy*k+.37; q=textureGrad(uSolR,vec3(u,i),mdx.xy*k,mdy.xy*k).rgb; h+=q.b*w.z; n+=vec3(q.r-.5,q.g-.5,0.)*w.z; c+=textureGrad(uSolC,vec3(u,i),mdx.xy*k,mdy.xy*k).rgb*w.z; }
  float m=smoothstep(0.,.4,a*1.4-(1.-h)*.4); s.c=mix(s.c,c,m); s.n=mix(s.n,n*2.*force,m); s.r=mix(s.r,rug,m);
}
`;

/** Une nappe de rides qui se répète : r,g pente, b hauteur, a mailles (écume et lumière au fond de l'eau). */
let ridesTex: THREE.DataTexture | null = null;
function rides(): THREE.DataTexture {
  if (ridesTex) return ridesTex;
  const n = 256;
  let h = 0x51f3a7;
  const de = (): number => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9;
    h ^= h >>> 12;
    return (h >>> 0) / 4294967296;
  };
  const sin = Float32Array.from({ length: n }, (_, i) => Math.sin((i / n) * Math.PI * 2));
  const haut = new Float32Array(n * n);
  const px = new Float32Array(n * n);
  const py = new Float32Array(n * n);
  for (let o = 0; o < 34; o++) {
    const m = 5 + Math.floor(de() * de() * 18);
    const t = de() * 6.28;
    const kx = Math.round(Math.cos(t) * m);
    const ky = Math.round(Math.sin(t) * m);
    const am = 1 / (1.5 + Math.hypot(kx, ky));
    const ph = Math.floor(de() * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        const p = kx * x + ky * y + ph;
        const co = sin[(p + 64) & 255]! * am;
        haut[i] = haut[i]! + sin[p & 255]! * am;
        px[i] = px[i]! + co * kx;
        py[i] = py[i]! + co * ky;
      }
  }
  /* mailles : l'écart entre les deux graines les plus proches */
  const g = 11;
  const gx = Float32Array.from({ length: g * g }, de);
  const gy = Float32Array.from({ length: g * g }, de);
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const u = ((x + haut[i]! * 9) / n) * g + g;
      const v = ((y + px[i]! * 1.6) / n) * g + g;
      let a = 9;
      let b = 9;
      for (let q = -1; q <= 1; q++)
        for (let p = -1; p <= 1; p++) {
          const cx = Math.floor(u) + p;
          const cy = Math.floor(v) + q;
          const k = (((cy % g) + g) % g) * g + (((cx % g) + g) % g);
          const e = Math.hypot(cx + gx[k]! - u, cy + gy[k]! - v);
          if (e < a) {
            b = a;
            a = e;
          } else if (e < b) b = e;
        }
      const maille = Math.max(0, 1 - (b - a) * 2.6);
      d[i * 4] = Math.max(0, Math.min(255, 128 + px[i]! * 34));
      d[i * 4 + 1] = Math.max(0, Math.min(255, 128 + py[i]! * 34));
      d[i * 4 + 2] = Math.max(0, Math.min(255, 128 + haut[i]! * 52));
      d[i * 4 + 3] = 255 * maille * maille;
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = leger ? 1 : 4;
  t.needsUpdate = true;
  return (ridesTex = t);
}

/** Le modelé du pays, point par point : r,g pente, b creux (ombre de contact), a voisinage des chemins. */
function modele(r: Relief): Uint8Array {
  const { hc, hr, hauteurs: H } = r;
  const moyenne = (src: Float32Array, k: number): Float32Array => {
    /* trois passes de moyenne glissante valent un flou gaussien */
    let a = src;
    for (let passe = 0; passe < 2; passe++)
      for (const [pas, saut, m, l] of [[1, hc, hc, hr], [hc, 1, hr, hc]] as const) {
        const b = new Float32Array(a.length);
        for (let j = 0; j < l; j++) {
          const o = j * saut;
          let s = 0;
          for (let i = -k; i <= k; i++) s += a[o + Math.min(m - 1, Math.max(0, i)) * pas]!;
          for (let i = 0; i < m; i++) {
            b[o + i * pas] = s / (2 * k + 1);
            s += a[o + Math.min(m - 1, i + k + 1) * pas]! - a[o + Math.max(0, i - k) * pas]!;
          }
        }
        a = b;
      }
    return a;
  };
  const pres = moyenne(H, 2);
  const loin = moyenne(H, 7);
  const d = new Uint8Array(hc * hr * 4);
  for (let y = 0; y < hr; y++)
    for (let x = 0; x < hc; x++) {
      const i = y * hc + x;
      const nx = H[y * hc + Math.max(0, x - 1)]! - H[y * hc + Math.min(hc - 1, x + 1)]!;
      const nz = H[Math.max(0, y - 1) * hc + x]! - H[Math.min(hr - 1, y + 1) * hc + x]!;
      const l = Math.hypot(nx, 2 / FIN, nz);
      d[i * 4] = 127.5 + (nx / l) * 127.5;
      d[i * 4 + 1] = 127.5 + (nz / l) * 127.5;
      d[i * 4 + 2] = 255 * (1 - Math.min(1, Math.max(0, (pres[i]! - H[i]!) * 1.5) + Math.max(0, (loin[i]! - H[i]!) * 0.55)));
      d[i * 4 + 3] = 255 * r.voisinage[i]!;
    }
  return d;
}

export class Terrain {
  readonly groupe = new THREE.Group();
  readonly matiere: THREE.MeshStandardMaterial;
  readonly uPortee = { value: null as THREE.Texture | null };
  readonly uPorteeForce = { value: 0 };
  readonly uSurvol = { value: new THREE.Vector4(-1, -1, 0, 0) };
  readonly uGrille = { value: 0 };
  /** anneau de sélection tracé dans le sol : centre, rayon, force */
  readonly uAnneau = { value: new THREE.Vector4(0, 0, 0.6, 0) };
  private readonly tuiles: { x: number; z: number; niveaux: THREE.Mesh[]; semis: THREE.InstancedMesh[] | null }[] = [];
  private readonly pierres: Pierres;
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
    const forme = tex(modele(relief), relief.hc, relief.hr);
    forme.generateMipmaps = true;
    forme.minFilter = THREE.LinearMipmapLinearFilter;
    const vide = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    vide.needsUpdate = true;
    this.uPortee.value = vide;
    this.matiere = habiller(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.55 }), {
      uniforms: { uSolC: { value: s.couleur }, uSolR: { value: s.relief }, uPeinture: { value: peinture }, uMatieres: { value: matieres }, uForme: { value: forme }, uFormeTaille: { value: new THREE.Vector2(relief.hc, relief.hr) }, uRides: { value: rides() }, uPortee: this.uPortee, uPorteeForce: this.uPorteeForce, uSurvol: this.uSurvol, uGrille: this.uGrille, uAnneau: this.uAnneau },
      fragDecl: /* glsl */ `${leger ? '#define LEGER\n' : ''}${GLSL_SOLS}${GLSL_COUCHES} uniform sampler2D uPeinture,uMatieres,uForme,uRides,uPortee; uniform vec2 uFormeTaille; uniform float uPorteeForce,uGrille; uniform vec4 uSurvol,uAnneau; Sol sol; vec3 nMonde;`,
      fragCouleur: /* glsl */ `
        vec2 xz=vMonde.xz; gdx=dFdx(xz); gdy=dFdy(xz); mdx=dFdx(vMonde); mdy=dFdy(vMonde);
        vec4 mo=texture2D(uForme,(xz*${FIN.toFixed(1)}+.5)/uFormeTaille); vec2 mn=mo.rg*2.-1.; nMonde=vec3(mn.x,sqrt(max(.04,1.-dot(mn,mn))),mn.y);
        vec4 pe=texture2D(uPeinture,(xz+.0625)/uCarteTaille); vec2 tors=(vec2(bruit(xz*1.3),bruit(xz*1.3+19.))-.5)*.9; vec4 ma=texture2D(uMatieres,(xz+tors)/uCarteTaille);
        float vaste=bruits(xz*.045+3.), grand=bruits(xz*.13), moyen=bruits(xz*.52+40.), menu=bruit(xz*2.7), grain=bruit(xz*7.9); float pente=1.-nMonde.y;
        /* un à-pic plus raide que la pente moyenne se lit sur la facette elle-même : sa pierre se projette de face */
        vec3 ng=abs(normalize(cross(mdx,mdy))); float apic=smoothstep(.62,.4,ng.y); vec3 np=normalize(mix(abs(nMonde),ng,apic)); pente=max(pente,apic*.6); float dEau=(pe.b*255.-128.)/110.+.5; float voie=mo.a;
        float roche=max(smoothstep(.3,.8,ma.g+(moyen-.5)*.5),max(smoothstep(.16,.3,pente)*.9,smoothstep(.4,.8,ma.a+(moyen-.5)*.4))); float fal=max(smoothstep(.27,.42,pente),smoothstep(.45,.9,ma.a)*smoothstep(.08,.2,pente));
        sol.c=vec3(.2,.3,.1); sol.n=vec3(0.); sol.r=.95;
        /* les prés : herbe grasse des fonds, regain, herbe sèche des hauts ; puis les parcelles de foin */
        couche(sol,0.,xz,.42,1.,.94,.55); float lh=dot(sol.c,vec3(.3,.6,.1))/.155;
        vec3 tein=mix(vec3(.135,.265,.07),vec3(.27,.40,.105),smoothstep(.3,.7,vaste)); tein=mix(tein,vec3(.45,.40,.155),smoothstep(.42,.86,grand*.7+moyen*.3+(vMonde.y-6.)*.02)*.85); tein=mix(tein,vec3(.10,.235,.085),smoothstep(1.5,.75,dEau)*.7);
        float pre=(1.-smoothstep(.06,.3,max(max(ma.r,ma.g),max(ma.b,pe.a))))*smoothstep(.13,.05,pente)*smoothstep(.45,.2,voie)*smoothstep(1.,1.35,dEau);
        if(pre>.01){ vec2 q=mat2(.86,-.5,.5,.86)*xz/vec2(5.6,3.7)+(vec2(bruit(xz*.19),bruit(xz*.19+31.))-.5)*1.1; vec2 id=floor(q),f=abs(fract(q)-.5); float ti=hachage(id*.37+.71); float be=smoothstep(.495,.43,max(f.x,f.y)+(menu-.5)*.05); float foin=be*pre*step(.6,ti);
          float an=q.y*8.5+(menu-.5)*.25; float andain=mix(.5,.5+.5*sin(an*6.283),smoothstep(.75,.25,fwidth(an))); vec3 tf=ti>.82?mix(vec3(.40,.34,.115),vec3(.60,.48,.19),andain):mix(vec3(.20,.31,.075),vec3(.36,.43,.13),andain); tein=mix(tein,tf,foin*.8); }
        sol.c=mix(sol.c,tein*lh,.72); sol.c*=.8+.4*moyen;
        couche(sol,7.,xz,.5,smoothstep(.25,.75,ma.r),.95,.6);
        if(ma.r>.02){ float br=smoothstep(.42,.72,bruits(xz*2.6)); sol.c=mix(sol.c,mix(vec3(.20,.21,.09),vec3(.27,.13,.20),br*.8),smoothstep(.3,.8,ma.r)*.6); }
        couche(sol,1.,xz,.45,pe.a*.96,.95,.7);
        couche(sol,6.,xz,.4,smoothstep(.2,.8,ma.b)*.9,.6,.6);
        /* un marais : de la mousse, et des flaques qui prennent le ciel */
        float marais=smoothstep(.25,.75,ma.b)*(1.-smoothstep(.1,.5,max(pe.r,pe.g))); float flaque=smoothstep(.54,.6,bruits(xz*.95+7.))*marais*step(pente,.12);
        sol.c=mix(sol.c,mix(vec3(.10,.15,.045),vec3(.23,.25,.08),moyen)*(.6+1.3*dot(sol.c,vec3(.3,.6,.1))/.12*.5),marais*.72);
        /* rochers et falaises : la pierre par plaques, en lits superposés ; l'herbe reprend les replats */
        if(max(roche,fal)>.01){ float ro=roche*(1.-smoothstep(.9,.985,nMonde.y)*smoothstep(.42,.6,moyen)*.75);
          paroi(sol,2.,.34,ro,.85,1.1,np); paroi(sol,3.,.3,fal*smoothstep(.25,.6,moyen+fal*.25),.8,1.2,np); sol.c=mix(sol.c,sol.c*vec3(1.16,1.06,.9),max(ro,fal));
          float et=vMonde.y*2.9+bruits(xz*.33)*2.2+menu*.35, st=fract(et), li=floor(et); float joint=smoothstep(.17,.02,st)+smoothstep(.93,1.,st)*.7; float pa=max(ro,fal)*smoothstep(.14,.4,pente);
          sol.c*=mix(vec3(1.),mix(vec3(.80,.84,.93),vec3(1.16,1.07,.94),hachage(vec2(li*.31,.7)))*(1.-joint*.5*smoothstep(.3,.6,moyen)),pa); sol.n.y+=(st-.45)*1.3*pa;
          sol.c=mix(sol.c,sol.c*vec3(1.2,1.12,.55),smoothstep(.6,.78,bruits(xz*1.4+vMonde.y))*max(ro,fal)*.55); }
        /* éboulis et gravier au pied des roches */
        float eb=smoothstep(.92,.6,mo.b)*smoothstep(.18,.5,max(ma.g,ma.a))*(1.-fal); if(eb>.01){ Sol g=sol; couche(g,4.,xz,.75,1.,.9,.9); g.c=mix(g.c,vec3(1.36,1.2,.92)*dot(g.c,vec3(.34)),.7)*1.1; float m=eb*smoothstep(.3,.62,menu*.5+moyen*.5+eb*.25); sol.c=mix(sol.c,g.c,m); sol.n=mix(sol.n,g.n,m); }
        float raide=1.-smoothstep(.3,.5,pente);
        /* la terre s'use au bord des chemins, l'herbe mord sur leurs bords */
        float use=smoothstep(.6,.94,voie+(moyen-.5)*.62+(grain-.5)*.2)*(1.-pe.a*.5)*raide; couche(sol,7.,xz,.55,use*.72,.95,.6); sol.c*=mix(vec3(1.),vec3(1.12,1.02,.84),smoothstep(.2,.7,voie)*.6);
        float sec=smoothstep(.56,.74,dEau); float cheval=smoothstep(.26,.8,pe.g+(menu-.5)*.55+(grain-.5)*.26)*sec*raide; couche(sol,4.,xz,.62,cheval*.98,.9,.8); sol.c*=1.-cheval*.12*smoothstep(.5,.62,bruits(xz*1.1));
        float pav=smoothstep(.2,.66,pe.r+(menu-.5)*.42+(grain-.5)*.24)*sec; couche(sol,5.,xz,.9,pav,.72,.9);
        /* la grève : galets gris, vase, puis le fond sous l'eau */
        float gr=smoothstep(.82,.62,dEau+(menu-.5)*.26+(grain-.5)*.12+(moyen-.5)*.24)*max(raide,smoothstep(.66,.6,dEau)); if(gr>.004){ Sol g=sol; couche(g,4.,xz,.62,1.,.8,.7); float lg=dot(g.c,vec3(.3,.6,.1)); g.c=mix(g.c,vec3(1.34,1.22,.98)*lg,.72)*(.7+.5*grain); sol.c=mix(sol.c,g.c,gr); sol.n=mix(sol.n,g.n,gr); sol.r=mix(sol.r,g.r,gr); }
        float mouille=clamp(smoothstep(.80,.60,dEau+(menu-.5)*.08)+uMouille*.55+ma.b*.15,0.,1.); sol.c*=mix(1.,.5,mouille); sol.r=mix(sol.r,.5,mouille*.8);
        float prof=smoothstep(.64,.14,dEau); if(prof>0.){ sol.c*=mix(vec3(1.),vec3(.42,.72,.66),prof);
          #ifndef LEGER
            float ca=min(texture2D(uRides,xz*.42+uT*vec2(.021,.013)).a,texture2D(uRides,xz*.55+.4-uT*vec2(.017,.024)).a); sol.c*=1.+ca*1.7*(1.-uNuit*.8)*smoothstep(0.,.25,prof);
          #endif
        }
        sol.c=mix(sol.c,vec3(.035,.06,.05),flaque*.9); sol.r=mix(sol.r,.06,flaque); sol.n*=1.-flaque;
        sol.c*=mix(1.,.62,pe.a); sol.c*=.9+.2*grand;
        /* ombre de contact dans les creux */
        sol.c*=mix(vec3(.38,.40,.45),vec3(1.),mix(1.,mo.b,smoothstep(.62,.9,dEau)));
        if(uPorteeForce>.001){ vec2 pu=xz/uCarteTaille; float po=texture2D(uPortee,pu).r; float fp=fwidth(po)+.0006; float bord=(1.-smoothstep(.6,1.7,abs(po-.5)/fp))*smoothstep(.0,.03,fp)*smoothstep(.5,.95,texture2D(uCarteBrume,pu).r); sol.c=mix(sol.c,sol.c*1.16+vec3(.03,.027,.012),smoothstep(.5,.62,po)*uPorteeForce); sol.c=mix(sol.c,vec3(.95,.74,.3),bord*.7*uPorteeForce); }
        /* le sol s'assombrit sous le héros choisi : ses pieds se détachent, quelle que soit la terre */
        if(uAnneau.w>.001) sol.c*=mix(1.,.5,smoothstep(1.,.15,length((xz-uAnneau.xy)*vec2(1.5,2.1)))*uAnneau.w);
        diffuseColor.rgb=sol.c;`,
      fragRugosite: 'roughnessFactor=sol.r;',
      fragNormale: /* glsl */ `{ vec3 nn=normalize(nMonde+sol.n*.9); normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`,
      fragEmission: /* glsl */ `
        if(uSurvol.z>0.){ vec2 c=abs(vMonde.xz-uSurvol.xy-.5); float d=max(c.x,c.y); float q=length(max(c-.34,0.))-.1; float li=smoothstep(.05,.0,abs(q))*step(d,.6); totalEmissiveRadiance+=mix(vec3(1.,.8,.35),vec3(1.,.25,.15),uSurvol.w)*li*uSurvol.z*.9; }
        if(uAnneau.w>.001){ vec2 q=vMonde.xz-uAnneau.xy; float d=length(q); float an=atan(q.y,q.x); float r=uAnneau.z*(1.+.05*sin(uT*3.)); float cr=smoothstep(.04,.012,abs(d-r)); float pt=smoothstep(.035,.012,abs(d-r*1.17))*step(.35,fract(an*2.546+uT*.35)); float in2=smoothstep(r,r*.55,d)*.0+smoothstep(r*.45,r,d)*step(d,r)*.22; totalEmissiveRadiance+=vec3(1.,.72,.25)*(cr*.85+pt*.6+in2*.5)*uAnneau.w; }
        if(uGrille>.001){ vec2 g=abs(fract(vMonde.xz-.5)-.5); float l=smoothstep(.03,.0,min(g.x,g.y)); totalEmissiveRadiance+=vec3(.5,.45,.3)*l*uGrille*.22; }`,
    });
    this.construire(relief);
    this.pierres = new Pierres(relief, s, leger);
    for (const p of this.pierres.ponts) this.groupe.add(p);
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
        this.tuiles.push({ x: (tx + 0.5) * TUILE, z: (tz + 0.5) * TUILE, niveaux, semis: null });
      }
  }

  /** Choisit le niveau de détail selon l'éloignement du point regardé. */
  ajuster(cible: THREE.Vector3, recul: number): void {
    for (const t of this.tuiles) {
      const d = Math.max(0, Math.hypot(t.x - cible.x, t.z - cible.z) - TUILE * 0.7) + recul * 0.75;
      const k = d < 24 ? 0 : d < 52 ? 1 : 2;
      t.niveaux.forEach((m, i) => (m.visible = i === k));
      const pres = d < (leger ? 16 : 24);
      if (pres && !t.semis) {
        t.semis = this.pierres.semer(t.x - TUILE / 2, t.z - TUILE / 2, TUILE);
        for (const m of t.semis) this.groupe.add(m);
      }
      if (t.semis) for (const m of t.semis) m.visible = pres;
    }
  }

  liberer(): void {
    for (const t of this.tuiles) {
      for (const m of t.niveaux) m.geometry.dispose();
      for (const m of t.semis ?? []) m.dispose();
    }
    this.pierres.liberer();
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
    /* le courant est connu au milieu des cases */
    const cx = Math.min(r.cols - 1.001, Math.max(0, x / FIN - 0.5));
    const cz = Math.min(r.rows - 1.001, Math.max(0, y / FIN - 0.5));
    const i = Math.floor(cx);
    const j = Math.floor(cz);
    for (const q of [0, 1]) {
      const v = (a: number, b: number): number => r.courant[((j + b) * r.cols + i + a) * 2 + q]!;
      const h0 = v(0, 0) + (v(1, 0) - v(0, 0)) * (cx - i);
      const h1 = v(0, 1) + (v(1, 1) - v(0, 1)) * (cx - i);
      cour.push(h0 + (h1 - h0) * (cz - j));
    }
    vus.set(k, n);
    return n;
  };
  for (let y = 0; y < r.hr - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      if (Math.min(dist(x, y), dist(x + 1, y + 1), dist(x + 1, y), dist(x, y + 1)) > 0.68) continue;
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
  const m = habiller(new THREE.MeshStandardMaterial({ color: 0x1b4a52, roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1 }), {
    neige: false,
    uniforms: { uPeinture: { value: peinture }, uRides: { value: rides() } },
    sommetDecl: 'attribute vec2 courant; varying vec2 vCour;',
    sommet: 'vCour=courant;',
    fragDecl: /* glsl */ `${leger ? '#define LEGER\n' : ''}uniform sampler2D uPeinture,uRides; varying vec2 vCour; float ecume,rive;
      /* deux nappes qui glissent dans le courant et se relaient : on ne voit jamais la reprise */
      vec4 coule(vec2 p, vec2 c, float t){ float a=fract(t),b=fract(t+.5); return mix(texture2D(uRides,p-c*(a-.5)),texture2D(uRides,p+vec2(.41,.17)-c*(b-.5)),abs(a*2.-1.)); }`,
    fragCouleur: /* glsl */ `
      vec2 xz=vMonde.xz; float dE=(texture2D(uPeinture,(xz+.0625)/uCarteTaille).b*255.-128.)/110.+.5; float vif=length(vCour); vec2 cr=vCour/max(vif,.02); vif=min(vif*1.3,1.); cr*=min(vif*3.,1.);
      vec4 r1=coule(xz*.36+uT*vec2(.006,.004),cr*(.22+.3*vif),uT*.31), r2=coule(xz*.95-uT*vec2(.011,.008),cr*(.35+.5*vif),uT*.47+.3);
      float maille=r1.a*.55+r2.a*.6;
      #ifndef LEGER
        /* l'écume s'étire en filets le long du courant */
        maille=mix(maille,coule(xz*.36+uT*vec2(.006,.004)+cr*.035,cr*(.22+.3*vif),uT*.31).a*.6+coule(xz*.95-uT*vec2(.011,.008)+cr*.06,cr*(.35+.5*vif),uT*.47+.3).a*.55,.5);
      #endif
      float ond=(r1.b-.5)*.12+(r2.b-.5)*.07; rive=smoothstep(.665,.60,dE+ond*.3);
      float prof=smoothstep(.63,.13,dE); float lisere=smoothstep(.055,.0,abs(dE+ond*.55-.60))*smoothstep(.36,.62,bruits(xz*1.7+uT*.03));
      ecume=smoothstep(.48,.95,maille*(.55+.75*smoothstep(.2,.62,dE)+.35*vif)*smoothstep(.40,.68,bruits(xz*.9-cr*uT*.12)+.16*smoothstep(.3,.6,dE)))*.75+lisere*(.25+.6*maille);
      ecume=clamp(ecume,0.,1.);
      vec3 teau=mix(vec3(.085,.165,.125),vec3(.010,.056,.056),smoothstep(0.,.9,prof)); diffuseColor.rgb=mix(teau,vec3(.74,.80,.82),ecume*.85);
      diffuseColor.a=max((1.-exp(-prof*2.1)),ecume*.72)*rive;`,
    fragNormale: /* glsl */ `{ vec2 s=((r1.rg-.5)*.22+(r2.rg-.5)*.33)*(.5+.6*vif); normal=normalize(normal+(viewMatrix*vec4(-s.x,0.,-s.y,0.)).xyz); }`,
    fragRugosite: 'roughnessFactor=mix(.11,.75,ecume);',
    fragFin: /* glsl */ `{ vec3 V=normalize(vViewPosition); float fr=.06+.94*pow(1.-clamp(dot(V,normal),0.,1.),4.); vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix); vec3 ciel;
      #if defined(ENVMAP_TYPE_PMREM) && !defined(LEGER)
        ciel=getIBLRadiance(V,normal,.12);
      #else
        ciel=uBrumeAir*(.75+.35*R.y);
      #endif
      /* des nuages passent dans le reflet */
      ciel*=vec3(.94,1.,.97)*(.8+.45*smoothstep(.4,.7,bruits((xz+R.xz*.7)*.21+vec2(uT*.02,uT*.008)*uVent))); float vu=smoothstep(.44,.86,texture2D(uCarteBrume,xz/uCarteTaille).r);
      float al=max(diffuseColor.a,.10*rive); outgoingLight=(outgoingLight*diffuseColor.a+(totalSpecular*(1.-diffuseColor.a)+ciel*fr*(1.-ecume))*rive*vu)/max(al,1e-3); diffuseColor.a=al; }`,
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
