/**
 * Post-traitement : une image HDR anticrénelée, une occlusion ambiante, un halo
 * lumineux en cascade, puis un seul passage final (exposition, courbe filmique,
 * étalonnage, profondeur de champ de maquette, vignette, grain).
 */
import * as THREE from 'three';
import type { Qualite } from './qualite.js';

const SOMMET = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

function passe(fragment: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: SOMMET, fragmentShader: fragment, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
}

export interface Etalonnage {
  exposition: number;
  saturation: number;
  contraste: number;
  /** teinte des ombres et des lumières */
  ombres: THREE.Color;
  lumieres: THREE.Color;
  halo: number;
  vignette: number;
  /** intensité du flou de maquette, 0 à 1 */
  maquette: number;
  /** distance de mise au point, en unités du monde */
  foyer: number;
  /** 0 = pellicule (scènes éclairées), 1 = image déjà peinte, à rendre telle quelle */
  peinture: number;
  /** 0 = plein jour, 1 = l'œil nocturne : les ombres perdent leur couleur, les flammes gardent la leur */
  nuit: number;
  /** netteté rendue aux détails fins */
  nettete: number;
  /** ombres de contact calculées à l'écran */
  occlusion: boolean;
  /** fondu vers une couleur (transitions) */
  voile: number;
  couleurVoile: THREE.Color;
}

export class PostTraitement {
  readonly etalonnage: Etalonnage = {
    exposition: 1,
    saturation: 1.08,
    contraste: 1.04,
    ombres: new THREE.Color(0.97, 0.99, 1.05),
    lumieres: new THREE.Color(1.04, 1.01, 0.95),
    halo: 0.55,
    vignette: 0.34,
    maquette: 0.6,
    foyer: 20,
    peinture: 0,
    nuit: 0,
    nettete: 0.5,
    occlusion: true,
    voile: 0,
    couleurVoile: new THREE.Color(0x07090d),
  };

  private cible!: THREE.WebGLRenderTarget;
  private ao: THREE.WebGLRenderTarget | null = null;
  private aoFlou: THREE.WebGLRenderTarget | null = null;
  private mips: THREE.WebGLRenderTarget[] = [];
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new THREE.Scene();
  private readonly mBas: THREE.ShaderMaterial;
  private readonly mHaut: THREE.ShaderMaterial;
  private readonly mAo: THREE.ShaderMaterial;
  private readonly mAoFlou: THREE.ShaderMaterial;
  private readonly mFin: THREE.ShaderMaterial;

  constructor(
    private readonly rendu: THREE.WebGLRenderer,
    private readonly q: Qualite,
  ) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.mBas = passe(
      /* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float premier;
      vec3 lis(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; float so=c.r+c.g+c.b; c=so>=0.&&so<1e3?clamp(c,0.,30.):vec3(0.); if(premier>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,1.9,l); c/=1.+.06*l; } return c; }
      void main(){ vec3 c=lis(vec2(0.))*4.; c+=lis(vec2(-1.,-1.))+lis(vec2(1.,-1.))+lis(vec2(-1.,1.))+lis(vec2(1.,1.)); gl_FragColor=vec4(c/8.,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, premier: { value: 0 } },
    );
    this.mHaut = passe(
      /* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
      void main(){ vec3 c=vec3(0.); c+=texture2D(t,vUv+px*vec2(-2.,0.)).rgb+texture2D(t,vUv+px*vec2(2.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,2.)).rgb+texture2D(t,vUv+px*vec2(0.,-2.)).rgb;
      c+=2.*(texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,-1.)).rgb); gl_FragColor=vec4(c/12.*k,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.85 } },
    );
    this.mHaut.blending = THREE.AdditiveBlending;
    this.mHaut.transparent = true;
    const profondeur = /* glsl */ `uniform sampler2D tz; uniform vec2 zf; float prof(vec2 uv){ float z=texture2D(tz,uv).r; return zf.x*zf.y/(zf.y-z*(zf.y-zf.x)); }`;
    this.mAo = passe(
      /* glsl */ `varying vec2 vUv; uniform vec2 res; uniform vec2 tanFov; ${profondeur}
      vec3 pos(vec2 uv){ return vec3((uv*2.-1.)*tanFov,-1.)*prof(uv); }
      void main(){ vec3 p=pos(vUv); if(-p.z>zf.y*.95){ gl_FragColor=vec4(1.); return; }
        vec3 dx=dFdx(p), dy=dFdy(p); vec3 n=normalize(cross(dx,dy));
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; float R=.55; float o=0.;
        float rp=clamp(R/(-p.z*tanFov.y),.004,.12);
        for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.; float t=a+float(i)*2.39996; vec2 d=vec2(cos(t),sin(t))*f*rp*vec2(res.y/res.x,1.);
          vec3 v=pos(vUv+d)-p; float l=length(v); o+=max(0.,dot(n,v)/(l+1e-4)-.12)*smoothstep(R*2.2,R*.4,l); }
        float r=clamp(1.-o/10.*2.3,0.,1.); gl_FragColor=vec4(r,r,r,1.); }`,
      { tz: { value: null }, zf: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, tanFov: { value: new THREE.Vector2() } },
    );
    this.mAoFlou = passe(
      /* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${profondeur}
      void main(){ float z=prof(vUv), s=0., w=0.; for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++){ vec2 u=vUv+vec2(x,y)*px; float k=exp(-abs(prof(u)-z)*3.); s+=texture2D(t,u).r*k; w+=k; } gl_FragColor=vec4(vec3(s/w),1.); }`,
      { t: { value: null }, tz: { value: null }, zf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } },
    );
    this.mFin = passe(
      /* glsl */ `varying vec2 vUv; uniform sampler2D t,tb,tf,tao; uniform float expo,sat,con,halo,vig,maq,foyer,voile,temps,peint,occ,nuit,net; uniform vec2 pt; uniform vec3 cOmb,cLum,cVoile; uniform vec2 px; ${profondeur}
      vec3 filmique(vec3 x){ x=max(vec3(0.),x); const mat3 I=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        x=I*x; vec3 a=x*(x+.0245786)-.000090537; vec3 b=x*(.983729*x+.432951)+.238081; return clamp(O*(a/b),0.,1.); }
      vec3 lire(vec2 u){ return texture2D(t,u).rgb; }
      void main(){ vec3 c=lire(vUv);
        #ifdef FLOU
        float z=prof(vUv); float f=clamp(abs(z-foyer)/foyer*1.5-.28,0.,1.)*maq; f=max(f,maq*smoothstep(.34,.56,abs(vUv.y-.47))*.55);
        #else
        float f=0.;
        #endif
        /* netteté : on creuse le contraste entre un point et ses quatre voisins, moins là où il est déjà fort */
        if(net>.01&&f<.3){ vec3 a=lire(vUv+vec2(pt.x,0.)),b=lire(vUv-vec2(pt.x,0.)),d=lire(vUv+vec2(0.,pt.y)),e=lire(vUv-vec2(0.,pt.y)); vec3 mi=min(c,min(min(a,b),min(d,e))),ma=max(c,max(max(a,b),max(d,e))); vec3 w=sqrt(clamp(mi/(ma+.02),0.,1.))*-.2*net*(1.-f/.3); c=clamp((c+(a+b+d+e)*w)/(1.+4.*w),mi*.75,ma*1.3); }
        #ifdef AO
        float ao=mix(1.,texture2D(tao,vUv).r,occ); float lumi=dot(c,vec3(.3,.6,.1)); c*=mix(ao,1.,smoothstep(.8,2.5,lumi));
        #endif
        #ifdef FLOU
        if(f>.01){ vec3 b=vec3(0.); float r=f*3.2; b+=texture2D(t,vUv+px*r*vec2(.9,.3)).rgb+texture2D(t,vUv+px*r*vec2(-.3,.9)).rgb+texture2D(t,vUv+px*r*vec2(-.9,-.3)).rgb+texture2D(t,vUv+px*r*vec2(.3,-.9)).rgb;
          b+=texture2D(t,vUv+px*r*vec2(.4,-.25)).rgb+texture2D(t,vUv+px*r*vec2(-.4,.25)).rgb; c=mix(c,(b+c)/7.,smoothstep(0.,.35,f)); }
        #endif
        c+=texture2D(tb,vUv).rgb*halo; c*=expo; { vec3 d=min(c,vec3(.72))+.28*(1.-exp(-max(c-.72,0.)/.28)); c=mix(filmique(c*1.18),d,peint); }
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); { float chaud=smoothstep(.05,.3,c.r-c.b); vec3 g=vec3(l)*vec3(.93,1.,1.12); c=mix(c,g,nuit*(.42-.22*smoothstep(.1,.6,l))*(1.-chaud)); } c*=mix(cOmb,cLum,smoothstep(.05,.8,l)); c=(c-.42)*con+.42;
        vec2 d=(vUv-.5)*vec2(1.,.9); c*=1.-vig*smoothstep(.12,.62,dot(d,d)*1.9);
        c=pow(max(c,0.),vec3(1./2.2)); c+=(fract(sin(dot(vUv*1e3+temps,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
        gl_FragColor=vec4(mix(c,cVoile,voile),1.); }`,
      {
        t: { value: null }, tb: { value: null }, tf: { value: null }, tao: { value: null }, tz: { value: null }, zf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() },
        expo: { value: 1 }, sat: { value: 1 }, con: { value: 1 }, halo: { value: 0.5 }, vig: { value: 0.3 }, maq: { value: 0 }, foyer: { value: 20 }, voile: { value: 0 }, temps: { value: 0 }, peint: { value: 0 }, occ: { value: 1 }, nuit: { value: 0 }, net: { value: 0 }, pt: { value: new THREE.Vector2() },
        cOmb: { value: new THREE.Color() }, cLum: { value: new THREE.Color() }, cVoile: { value: new THREE.Color() },
      },
      { ...(q.ao ? { AO: 1 } : {}), ...(q.flou ? { FLOU: 1 } : {}) },
    );
  }

  taille(l: number, h: number): void {
    this.liberer();
    const demi = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.cible = new THREE.WebGLRenderTarget(l, h, { ...demi, samples: this.q.msaa, depthBuffer: true });
    this.cible.depthTexture = new THREE.DepthTexture(l, h, THREE.UnsignedIntType);
    if (this.q.ao) {
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const;
      this.ao = new THREE.WebGLRenderTarget(l >> 1, h >> 1, o);
      this.aoFlou = new THREE.WebGLRenderTarget(l >> 1, h >> 1, o);
    }
    let [a, b] = [l >> 1, h >> 1];
    for (let i = 0; i < 6 && Math.min(a, b) > 6; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...demi, depthBuffer: false }));
      a >>= 1;
      b >>= 1;
    }
  }

  private dessiner(m: THREE.ShaderMaterial, vers: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    this.rendu.setRenderTarget(vers);
    this.rendu.render(this.scene, this.cam);
  }

  /** La scène seule, dans la toile de travail : l'image suivante la recouvrira. */
  repeter(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.rendu;
    r.shadowMap.autoUpdate = true;
    r.setRenderTarget(this.cible);
    r.render(scene, camera);
    r.setRenderTarget(null);
  }

  rendre(scene: THREE.Scene, camera: THREE.PerspectiveCamera, temps: number): void {
    const r = this.rendu;
    const auto = r.autoClear;
    r.setRenderTarget(this.cible);
    r.autoClear = true;
    r.render(scene, camera);
    r.autoClear = false;
    const ombresAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    const zf = new THREE.Vector2(camera.near, camera.far);
    if (this.ao && this.aoFlou && this.etalonnage.occlusion) {
      const u = this.mAo.uniforms;
      const ty = Math.tan((camera.fov * Math.PI) / 360);
      u['tz']!.value = this.cible.depthTexture;
      u['zf']!.value = zf;
      u['res']!.value.set(this.ao.width, this.ao.height);
      u['tanFov']!.value.set(ty * camera.aspect, ty);
      this.dessiner(this.mAo, this.ao);
      const v = this.mAoFlou.uniforms;
      v['t']!.value = this.ao.texture;
      v['tz']!.value = this.cible.depthTexture;
      v['zf']!.value = zf;
      v['px']!.value.set(1 / this.ao.width, 1 / this.ao.height);
      this.dessiner(this.mAoFlou, this.aoFlou);
    }
    let src = this.cible;
    this.mips.forEach((m, i) => {
      this.mBas.uniforms['t']!.value = src.texture;
      this.mBas.uniforms['px']!.value.set(1 / src.width, 1 / src.height);
      this.mBas.uniforms['premier']!.value = i === 0 ? 1 : 0;
      this.dessiner(this.mBas, m);
      src = m;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      const de = this.mips[i]!;
      this.mHaut.uniforms['t']!.value = de.texture;
      this.mHaut.uniforms['px']!.value.set(0.5 / de.width, 0.5 / de.height);
      this.dessiner(this.mHaut, this.mips[i - 1]!);
    }
    const e = this.etalonnage;
    const f = this.mFin.uniforms;
    f['t']!.value = this.cible.texture;
    f['tb']!.value = this.mips[0]!.texture;
    f['tao']!.value = this.aoFlou?.texture ?? null;
    f['tz']!.value = this.cible.depthTexture;
    f['zf']!.value = zf;
    f['px']!.value.set(1 / this.cible.width, 1 / this.cible.height).multiplyScalar(this.cible.height / 900);
    f['expo']!.value = e.exposition;
    f['sat']!.value = e.saturation;
    f['con']!.value = e.contraste;
    f['halo']!.value = e.halo;
    f['vig']!.value = e.vignette;
    f['maq']!.value = e.maquette;
    f['peint']!.value = e.peinture;
    f['occ']!.value = e.occlusion ? 1 : 0;
    f['nuit']!.value = e.peinture > 0.5 ? 0 : e.nuit;
    f['net']!.value = e.peinture > 0.5 ? e.nettete * 0.5 : e.nettete;
    f['pt']!.value.set(1 / this.cible.width, 1 / this.cible.height);
    f['foyer']!.value = e.foyer;
    f['voile']!.value = e.voile;
    f['temps']!.value = temps % 10;
    f['cOmb']!.value.copy(e.ombres);
    f['cLum']!.value.copy(e.lumieres);
    f['cVoile']!.value.copy(e.couleurVoile);
    this.dessiner(this.mFin, null);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = ombresAuto;
  }

  liberer(): void {
    this.cible?.depthTexture?.dispose();
    this.cible?.dispose();
    this.ao?.dispose();
    this.aoFlou?.dispose();
    for (const m of this.mips) m.dispose();
    this.mips = [];
  }
}
