/**
 * Le décor des batailles : rochers, pins, murets de pierre sèche, crêtes du
 * lointain, nappes de brume, terre battue et ombres de contact. Une poignée
 * d'appels de dessin, tout est instancié. Modèles : kit nature de Quaternius
 * (CC0), rangés par `tools/decor-bataille.py`.
 */
import * as THREE from 'three';
import { alea } from '../carte/relief.js';
import { communs, GLSL_BRUIT, habiller } from '../rendu/communs.js';
import type { Qualite } from '../rendu/qualite.js';
import { CX, CZ, type Site } from './lieu.js';

type NomNature = 'roc-1' | 'roc-2' | 'roc-3' | 'roc-4' | 'roc-5' | 'pin-1' | 'pin-2' | 'pin-3' | 'mort-1';
export interface Nature {
  geos: Record<NomNature, THREE.BufferGeometry>;
  hauteurs: Record<NomNature, number>;
  matiere: THREE.MeshStandardMaterial;
  ombre: THREE.MeshDepthMaterial;
}

let nature: Promise<Nature> | null = null;
export function chargerNature(q: Qualite): Promise<Nature> {
  return (nature ??= lire(q).catch((e: unknown) => {
    nature = null;
    throw e;
  }));
}

async function lire(q: Qualite): Promise<Nature> {
  const [rep, toile] = await Promise.all([fetch('/modeles/nature.bin?v=1'), new THREE.TextureLoader().loadAsync('/modeles/nature.webp?v=1')]);
  if (!rep.ok || !rep.body) throw new Error('Décor de bataille absent');
  const b = await new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const l = new DataView(b).getUint32(0, true);
  const fiches = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))) as Record<NomNature, { n: number; i: number; k: number; h: number; o: number }>;
  const geos = {} as Nature['geos'];
  const hauteurs = {} as Nature['hauteurs'];
  for (const [nom, f] of Object.entries(fiches) as [NomNature, (typeof fiches)[NomNature]][]) {
    let o = 4 + l + f.o;
    const p = new Int16Array(b, o, f.n * 4);
    const pos = new Float32Array(f.n * 3);
    for (let i = 0; i < f.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (p[i * 4 + k]! / 32767) * f.k;
    const nor = new Int8Array(b, (o += f.n * 8), f.n * 4);
    const sorte = new Float32Array(f.n);
    for (let i = 0; i < f.n; i++) sorte[i] = nor[i * 4 + 3]!;
    const uv = new Uint16Array(b, (o += f.n * 4), f.n * 2);
    const idx = new Uint16Array(b, o + f.n * 4, f.i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nor, 4), 3, 0, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    geos[nom] = g;
    hauteurs[nom] = f.h;
  }
  toile.colorSpace = THREE.SRGBColorSpace;
  toile.flipY = false;
  toile.anisotropy = Math.min(4, q.anisotropie);
  const matiere = habiller(new THREE.MeshStandardMaterial({ map: toile, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: q.msaa > 0, roughness: 0.9, envMapIntensity: 0.6 }), {
    horsCarte: true,
    neige: true,
    sommetDecl: 'attribute float aSorte; varying float vSorteN; varying float vHautN;',
    sommet: '{ vSorteN=aSorte; vHautN=position.y; if(aSorte>1.5){ vec3 oo=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; float ph=oo.x*1.7+oo.z*1.3; transformed.xz+=vec2(sin(uT*1.7+ph)+.4*sin(uT*4.1+ph*2.3),cos(uT*1.4+ph))*.028*uVent; } }',
    fragDecl: 'varying float vSorteN; varying float vHautN; vec2 pRoc;',
    /* la roche se lit sur le plan de sa facette : ni étirement, ni couture visible */
    fragCouleur: /* glsl */ `if(vSorteN<.5){ vec3 fa=abs(normalize(cross(dFdx(vMonde),dFdy(vMonde)))); pRoc=fa.y>.6?vMonde.xz:(fa.x>fa.z?vMonde.zy:vMonde.xy); float gr=bruits(pRoc*9.),gd=bruits(pRoc*2.2+5.); diffuseColor.rgb*=vec3(1.12,1.05,.93)*(.42+.62*gr+.42*gd)*mix(.5,1.,smoothstep(-.05,.3,vHautN)); float fis=smoothstep(.03,.0,abs(gd-.5))*smoothstep(.35,.6,gr); diffuseColor.rgb*=1.-fis*.4; float mo=smoothstep(.5,.75,gd)*smoothstep(1.3,.1,vHautN)*smoothstep(.2,.6,fa.y+.25); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.17,.05)*(.6+gr),mo*.6); }
      else if(vSorteN<1.5){ float e=bruits(vec2(atan(vMonde.x,vMonde.z)*40.+vMonde.x*14.,vMonde.y*3.)); diffuseColor.rgb*=.45+1.1*e; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.7,1.05,.7),smoothstep(1.4,2.8,vHautN)); }
      else diffuseColor.rgb*=.55+.6*smoothstep(1.,4.5,vHautN)+.25*bruit(vMonde.xz*3.);`,
    fragNormale: /* glsl */ `if(vSorteN>1.5) normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.45));
      else if(vSorteN<.5){ vec2 q=pRoc*12.; float b0=bruits(q); vec2 g=vec2(bruits(q+vec2(.35,0.)),bruits(q+vec2(0.,.35)))-b0; vec3 tx=normalize(cross(vec3(0.,1.,.01),normal)),ty=cross(normal,tx); normal=normalize(normal-(tx*g.x+ty*g.y)*1.3); }
      { float hn=inverseTransformDirection(normal,viewMatrix).y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.88),uGivre*smoothstep(.3,.72,hn+(bruit(vMonde.xz*7.)-.5)*.3)*.85); }`,
    fragEmission: '{ vec3 vv=normalize(vMonde-cameraPosition); float tr=pow(max(dot(vv,uSoleilDir),0.),3.)*.5+.05; if(vSorteN>1.5) totalEmissiveRadiance+=diffuseColor.rgb*uSoleilCol*tr*.16; }',
  });
  const ombre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: toile, alphaTest: 0.4, side: THREE.DoubleSide });
  return { geos, hauteurs, matiere, ombre };
}

/** Teinte posée sur le sol en multipliant ce qui est dessous : une ombre reste une ombre, quelle que soit la terre. */
function multiplier(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms,
    vertexShader,
    fragmentShader,
  });
}

/** Ombres de contact : une tache douce sous chaque troupe et chaque obstacle. */
export class Contacts {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly e = new THREE.Vector3();
  private n = 0;
  constructor(private readonly y: number, max = 80) {
    const mat = multiplier(
      'varying vec2 v; varying float f; void main(){ v=uv*2.-1.; f=instanceMatrix[1][1]; vec4 p=instanceMatrix*vec4(position.x,0.,position.z,1.); gl_Position=projectionMatrix*modelViewMatrix*p; }',
      'varying vec2 v; varying float f; void main(){ float d=length(v); float a=smoothstep(1.,.1,d); gl_FragColor=vec4(mix(vec3(1.),vec3(.16,.17,.22),a*a*f),1.); }',
      {},
    );
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }
  debut(): void {
    this.n = 0;
  }
  poser(x: number, z: number, r: number, force: number, azimut = 0): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.m.makeRotationY(azimut).scale(this.e.set(r, force, r * 0.62)).setPosition(x, this.y + 0.008, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  fin(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  liberer(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** Le socle de chaque troupe : un disque à la couleur de son camp, doré quand c'est son tour. */
export class Socles {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private n = 0;
  constructor(private readonly y: number, max = 24) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: communs.uT, uNuit: communs.uNuit },
      vertexShader: 'varying vec2 v; varying vec3 c; varying float f; void main(){ v=uv*2.-1.; f=instanceMatrix[1][1]; c=instanceColor; vec4 p=instanceMatrix*vec4(position.x,0.,position.z,1.); gl_Position=projectionMatrix*modelViewMatrix*p; }',
      fragmentShader: /* glsl */ `varying vec2 v; varying vec3 c; varying float f; uniform float uT,uNuit; void main(){ float d=length(v),l=fwidth(d)*1.2; float bord=smoothstep(1.,1.-l,d)*smoothstep(.8-l,.8,d), ourlet=smoothstep(.8,.8-l,d)*smoothstep(.7-l,.7,d); float fond=smoothstep(.8,.3,d)*.12+smoothstep(.35,.8,d)*smoothstep(1.,1.-l,d)*.34;
        float vif=f>1.5?1.15+.25*sin(uT*4.):1.; vec3 q=c*vif*mix(1.,.72,uNuit); float a=max(bord*.92,fond)*min(1.,f); gl_FragColor=vec4(mix(q,vec3(.02),ourlet*.6),max(a,ourlet*.4*min(1.,f))); }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, max);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }
  debut(): void {
    this.n = 0;
  }
  /** `force` : 1 au repos, 2 pour la troupe dont c'est le tour. */
  poser(x: number, z: number, r: number, couleur: THREE.Color, force: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.m.makeScale(r, force, r).setPosition(x, this.y + 0.006, z);
    this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n++, couleur);
  }
  fin(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
  liberer(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export class Decor {
  readonly groupe = new THREE.Group();
  private readonly aLiberer: { dispose(): void }[] = [];

  constructor(
    private readonly sol: (x: number, z: number) => number,
    private readonly y0: number,
    private readonly site: Site,
    private readonly q: Qualite,
    private readonly graine: number,
    private readonly siege: boolean,
  ) {
    this.groupe.add(this.battue(), this.cretes(), this.brumes());
  }

  private ajouter<T extends THREE.Mesh>(m: T): T {
    this.aLiberer.push(m.geometry, m.material as THREE.Material);
    m.frustumCulled = false;
    return m;
  }

  /** La terre battue : l'arène s'éclaircit, ses abords s'assombrissent ; l'œil va aux troupes. */
  private battue(): THREE.Mesh {
    const m = this.ajouter(
      new THREE.Mesh(
        new THREE.PlaneGeometry(13, 9.4, 1, 1).rotateX(-Math.PI / 2),
        multiplier(
          'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          /* glsl */ `varying vec2 v; uniform float uT,uGivre,uNuit; ${GLSL_BRUIT} void main(){ vec2 e=v/vec2(4.5,2.95); float d=pow(pow(abs(e.x),3.)+pow(abs(e.y),3.),1./3.); float n=bruits(v*.9+3.),g=bruits(v*3.7);
            float use=smoothstep(1.08,.55,d+(n-.5)*.55)*(1.-uGivre*.75); float taches=smoothstep(.5,.72,n*.7+g*.35)*use; vec3 terre=mix(vec3(1.),mix(vec3(1.06,.93,.76),vec3(.84,.95,1.12),uNuit)*(.66+.5*g),min(1.,use*mix(.5,.9,uNuit)+taches*.5));
            float bord=smoothstep(.95,1.22,d)*smoothstep(1.5,1.25,d); float bout=smoothstep(6.4,5.2,abs(v.x))*smoothstep(4.65,3.7,abs(v.y)); gl_FragColor=vec4(mix(vec3(1.),terre*(1.-bord*.22),bout),1.); }`,
          { uT: communs.uT, uGivre: communs.uGivre, uNuit: communs.uNuit, uBruit: communs.uBruit },
        ),
      ),
    );
    m.position.set(CX, this.y0 + 0.006, CZ);
    m.renderOrder = 0;
    return m;
  }

  /** Quatre rangs de crêtes au loin, de plus en plus noyés d'air. */
  private cretes(): THREE.Mesh {
    const pos: number[] = [];
    const rang: number[] = [];
    const idx: number[] = [];
    const N = this.q.nom === 'eco' ? 48 : 96;
    const R = [27, 34, 43, 56];
    const H = this.site === 'roc' ? [1.2, 3.6, 5.6, 7] : [-0.6, 1.4, 3, 4.6];
    R.forEach((r, k) => {
      const b = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = -Math.PI * 1.02 + (i / N) * Math.PI * 1.04;
        const x = i * (96 / N);
        const s = this.graine * 0.37 + k * 11;
        const bosse = Math.sin(x * 0.17 + s) * 0.9 + Math.sin(x * 0.41 + s * 2) * 0.45 + Math.sin(x * 1.13 + s * 3) * 0.18 + (alea(i, k, 9) - 0.5) * 0.22;
        /* un puy, arrondi, dépasse parfois des autres */
        const puy = Math.max(0, 1 - Math.abs(((x + s * 7) % 41) - 20) / 7) ** 1.4 * (k > 1 ? 2.6 : 0.8);
        const h = this.y0 + H[k]! + bosse * (0.8 + k * 0.5) + puy;
        pos.push(CX + Math.cos(a) * r, h, CZ + 4 + Math.sin(a) * r, CX + Math.cos(a) * r, this.y0 - 16, CZ + 4 + Math.sin(a) * r);
        rang.push(k, a * r, k, a * r);
        if (i < N) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('rang', new THREE.Float32BufferAttribute(rang, 2));
    g.setIndex(idx);
    const m = this.ajouter(
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { uBrumeAir: communs.uBrumeAir, uSoleilCol: communs.uSoleilCol, uSoleilDir: communs.uSoleilDir, uNuit: communs.uNuit, uGivre: communs.uGivre, uBruit: communs.uBruit, y0: { value: this.y0 } },
          vertexShader: 'attribute vec2 rang; varying float r; varying vec3 w; void main(){ r=rang.x; w=vec3(rang.y,position.y,0.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: /* glsl */ `varying float r; varying vec3 w; uniform vec3 uBrumeAir,uSoleilCol,uSoleilDir; uniform float y0,uNuit,uGivre; ${GLSL_BRUIT}
            void main(){ float n=bruits(vec2(w.x,w.y*1.4)*.8),f=bruits(vec2(w.x,w.y*1.5)*.22); vec3 c=mix(vec3(.028,.055,.034),vec3(.09,.12,.05),smoothstep(.4,.7,f))*(.6+n); c=mix(c,vec3(.62,.7,.8),uGivre*.7); c*=.35+uSoleilCol*.16;
              float air=clamp(.34+r*.17+smoothstep(2.,-7.,w.y-y0)*.5,0.,.97); gl_FragColor=vec4(mix(c,uBrumeAir*.82,air),1.); }`,
        }),
      ),
    );
    m.renderOrder = -5;
    return m;
  }

  /** Des nappes de brume entre l'arène et le lointain : chaque plan se détache du suivant. */
  private brumes(): THREE.Mesh {
    const n = this.q.nom === 'eco' ? 3 : 5;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uT: communs.uT, uBrumeAir: communs.uBrumeAir, uAirDensite: communs.uAirDensite, uNuit: communs.uNuit, uBruit: communs.uBruit },
      vertexShader: 'varying vec2 v; varying float g; void main(){ v=uv; vec4 p=instanceMatrix*vec4(position,1.); g=instanceMatrix[3].z*3.1; gl_Position=projectionMatrix*modelViewMatrix*p; }',
      fragmentShader: /* glsl */ `varying vec2 v; varying float g; uniform float uT,uAirDensite,uNuit; uniform vec3 uBrumeAir; ${GLSL_BRUIT}
        void main(){ float n=bruits(vec2(v.x*4.5+uT*.04+g,v.y*1.3-uT*.012)); float a=smoothstep(0.,.35,v.y)*smoothstep(1.,.35,v.y+(n-.5)*.7)*smoothstep(0.,.18,v.x)*smoothstep(1.,.82,v.x)*smoothstep(.25,.75,n)*.62*min(1.5,.7+uAirDensite*.3); gl_FragColor=vec4(uBrumeAir*mix(1.02,.8,uNuit),clamp(a,0.,.8)); }`,
    });
    const m = this.ajouter(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n));
    const haut = this.site === 'roc' || this.site === 'foret' ? 1.6 : 0;
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const z = 8.6 + i * 4.4;
      o.position.set(CX + (alea(i, 3, 5) - 0.5) * 8, this.y0 + haut - 1.7 + i * 0.12, CZ - z);
      o.scale.set(26 + i * 7, 3.6 + i * 0.7, 1);
      o.rotation.x = -0.35;
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.renderOrder = 4;
    return m;
  }

  /** Rochers, pins, murets : ce qui a du volume et porte une ombre. */
  async planter(): Promise<void> {
    const nat = await chargerNature(this.q);
    const listes = new Map<NomNature, { m: THREE.Matrix4; c: THREE.Color }[]>();
    const o = new THREE.Object3D();
    const g = this.graine;
    const riche = this.q.nom === 'eco' ? 0.45 : this.q.nom === 'moyen' ? 0.65 : 1;
    const poser = (nom: NomNature, dx: number, dz: number, haut: number, k = 0, forme: [number, number] = [1, 1], teinte = 1, enfonce = 0.08, y?: number): void => {
      const x = CX + dx;
      const z = CZ + dz;
      const e = haut / nat.hauteurs[nom];
      o.position.set(x, (y ?? this.sol(x, z)) - enfonce * haut, z);
      o.rotation.set((alea(k, g, 21) - 0.5) * 0.24, alea(k, g, 22) * 6.283, (alea(k, g, 23) - 0.5) * 0.24);
      if (nom.startsWith('pin')) o.rotation.set((alea(k, g, 21) - 0.5) * 0.08, alea(k, g, 22) * 6.283, (alea(k, g, 23) - 0.5) * 0.08);
      o.scale.set(e * forme[0], e * forme[1], e * forme[0]);
      o.updateMatrix();
      const l = listes.get(nom) ?? [];
      listes.set(nom, l);
      const v = teinte * (0.86 + alea(k, g, 24) * 0.28);
      l.push({ m: o.matrix.clone(), c: new THREE.Color(v, v * (0.97 + alea(k, g, 25) * 0.05), v * (0.94 + alea(k, g, 26) * 0.08)) });
    };
    const ROCS: NomNature[] = ['roc-1', 'roc-2', 'roc-5', 'roc-3'];
    let k = 1;
    /* autour de l'arène, des amas : un gros bloc, ses éclats à son pied */
    const amas = Math.round((this.site === 'roc' ? 17 : this.site === 'lande' ? 12 : this.site === 'lac' ? 11 : 9) * (0.5 + riche * 0.5));
    for (let i = 0; i < amas; i++) {
      const a = Math.PI * (0.02 - ((i + 0.3 + alea(i, g, 1) * 0.5) / amas) * 1.04);
      const loin = 1.03 + alea(i, g, 2) * 0.42;
      const dx = Math.cos(a) * 5.5 * loin;
      const dz = Math.sin(a) * 3.9 * loin + 0.7;
      if (Math.hypot(Math.abs(dx) - 4.1, dz + 1.35) < 0.95 || (this.siege && dx > 1.6 && dz > -4.4)) continue;
      const t = (0.42 + alea(i, g, 3) ** 2 * 0.95) * (this.site === 'roc' ? 1.15 : 0.9);
      poser(ROCS[Math.floor(alea(i, g, 4) * 4)]!, dx, dz, t, k++, [1.15 + alea(i, g, 5) * 0.5, 1], 1);
      const eclats = Math.round(3 * riche);
      for (let j = 0; j < eclats; j++) {
        const b = alea(i, j, 6) * 6.283;
        poser(ROCS[(i + j) % 3]!, dx + Math.cos(b) * t * 0.75, dz + Math.sin(b) * t * 0.6, t * (0.2 + alea(i, j, 7) * 0.25), k++, [1.35, 0.9], 0.94);
      }
    }
    /* site rocheux : des aiguilles qui montent derrière */
    if (this.site === 'roc')
      for (let i = 0; i < 7; i++) {
        const dx = -7.5 + i * 2.5 + (alea(i, g, 31) - 0.5) * 1.4;
        poser(i % 2 ? 'roc-4' : 'roc-3', dx, -5.6 - alea(i, g, 32) * 2.4, 1.5 + alea(i, g, 33) * 1.4, k++, [1.1, 1], 0.92, 0.14);
      }
    /* muret de pierre sèche, en arc derrière l'arène, éboulé par endroits */
    if ((this.site === 'pre' || this.site === 'lande') && riche > 0.5) {
      const pierres = Math.round(58 * riche);
      for (let i = 0; i < pierres; i++) {
        const t = (i + alea(i, g, 41) * 0.4) / pierres;
        if (Math.abs(t - 0.36) < 0.045 || alea(Math.floor(i / 4), g, 42) < 0.12) continue;
        const dx = -5.8 + t * 11.6;
        if (this.siege && dx > 0.6) continue;
        const dz = -3.55 - Math.cos((t - 0.5) * 2.4) * 0.45 + Math.sin(t * 9 + g) * 0.12;
        for (let e = 0; e < 2; e++) {
          if (e && alea(i, g, 43) < 0.22) continue;
          const x = CX + dx + (e ? 0.1 : 0);
          poser(ROCS[(i + e) % 2]!, dx + (e ? 0.1 : 0), dz + (alea(i, e, 44) - 0.5) * 0.06, 0.2, k++, [1.5, 0.85], 1.1, 0.2, this.sol(x, CZ + dz) + e * 0.12);
        }
      }
    }
    /* des cailloux et de petits blocs jusque sur les côtés et au premier plan : jamais sur une case */
    const semis = Math.round(46 * riche);
    for (let i = 0; i < semis; i++) {
      const a = alea(i, g, 61) * 6.283;
      const f = 1.05 + alea(i, g, 62) * 0.6;
      const dx = Math.cos(a) * 4.7 * f;
      const dz = Math.sin(a) * 3 * f;
      if ((Math.abs(dx) < 3.95 && Math.abs(dz) < 2.6) || Math.hypot(Math.abs(dx) - 4.1, dz + 1.35) < 0.5 || (this.siege && dx > 1.2 && dx < 4)) continue;
      poser(ROCS[i % 3]!, dx, dz, 0.07 + alea(i, g, 63) ** 3 * 0.3, k++, [1.5, 0.85], 1.05, 0.2);
    }
    /* pins sylvestres : sur les côtés et dans la pente, jamais devant les troupes */
    const PINS: [number, number, number][] =
      this.site === 'foret' ? [[-5.9, -2.9, 2.2], [5.9, -3.1, 2.1], [-7.2, 0.6, 2.2], [7, 0.4, 2.3], [-3, -6, 2.4], [2.4, -6.2, 2.3], [6.6, 2.2, 1.9]]
      : this.site === 'roc' ? [[-6, -3, 1.8], [5.8, -1.2, 1.9], [-6.6, 0.6, 1.6], [7, 1.2, 1.8], [2.2, -6.4, 2]]
      : this.site === 'lac' ? [[-6, -3.2, 2.1], [-6.9, -1.6, 2.2], [6, -3, 2.1], [6.9, -1.2, 2.2], [-7.3, 0.9, 2], [7.4, 1, 2]]
      : [[-6, -3.6, 2], [-7.1, -0.2, 2.1], [5.9, -2.9, 2], [6.9, -0.6, 2.1], [-3.4, -7.4, 2.6], [2.8, -7.8, 2.7], [6.6, 1.9, 1.8], [0.6, -9, 2.8], [-6.4, 2, 1.7]];
    PINS.slice(0, Math.max(3, Math.round(PINS.length * riche))).forEach(([dx, dz, h], i) => {
      if (this.siege && dx > 2) return;
      const v = this.site === 'lande' || this.site === 'roc';
      if (v && i % 3 === 2) return poser('mort-1', dx, dz, h * 0.8, k++, [1, 1], 1.5, 0.02);
      return poser((['pin-3', 'pin-2', 'pin-1'] as const)[i % 3]!, dx, dz, h * (i % 3 ? 1.2 : 0.85), k++, [1.1, 1], 1.15, 0.02);
    });
    if (this.siege) for (let i = 0; i < 9; i++) poser(ROCS[i % 3]!, 1.5 + alea(i, g, 51) * 1.4, (i - 4) * 0.62, 0.12 + alea(i, g, 52) * 0.1, k++, [1.5, 0.8], 1.05);
    this.etendards();
    for (const [nom, l] of listes) {
      const m = new THREE.InstancedMesh(nat.geos[nom], nat.matiere, l.length);
      l.forEach((x, i) => {
        m.setMatrixAt(i, x.m);
        m.setColorAt(i, x.c);
      });
      m.customDepthMaterial = nat.ombre;
      m.castShadow = m.receiveShadow = true;
      m.computeBoundingSphere();
      this.groupe.add(m);
      this.aLiberer.push(m);
    }
  }

  /** Les étendards des deux camps, plantés au bord du champ : rouge à l'assaillant, bleu au défenseur, comme leurs compteurs. */
  private etendards(): void {
    const lieux: [number, number, number][] = [[-4.5, -2.55, 0], [-5.4, -3.2, 0], [-4.3, 0.35, 0], [4.5, -2.55, 1], [5.4, -3.2, 1], [4.3, 0.35, 1]];
    const l = this.siege ? lieux.filter((x) => !x[2]) : lieux;
    const mats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.02, 1.35, 5).translate(0, 0.675, 0), habiller(new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 }), { horsCarte: true, neige: false }), l.length);
    const etoffe = habiller(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 }), {
      horsCarte: true,
      neige: false,
      sommetDecl: 'varying vec2 vEt;',
      sommet: '{ vEt=uv; float l=uv.x; float ph=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).x*3.+(instanceMatrix*vec4(0.,0.,0.,1.)).z; transformed.z+=(sin(l*7.-uT*5.2*uVent+ph)*.05+sin(l*12.-uT*7.+ph)*.018)*l; transformed.y-=l*l*.07; }',
      fragDecl: 'varying vec2 vEt;',
      fragCouleur: '{ if(vEt.x>1.-.24*(1.-abs(vEt.y*2.-1.))) discard; vec2 q=vEt*vec2(1.5,1.)-vec2(.55,.5); float or=smoothstep(.035,.02,abs(length(q)-.24))+smoothstep(.05,.03,max(abs(q.x)+abs(q.y)-.13,0.))+step(.9,abs(vEt.y*2.-1.)); diffuseColor.rgb=mix(diffuseColor.rgb*(.75+.4*bruits(vEt*9.)),vec3(.62,.42,.12),min(1.,or)); }',
    });
    const toiles = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.38, 12, 3).translate(0.32, 1.13, 0), etoffe, l.length);
    const m = new THREE.Matrix4();
    l.forEach(([dx, dz, camp], i) => {
      m.makeRotationY((camp ? Math.PI + 0.6 : -0.6) + (alea(i, 5, 71) - 0.5) * 0.4).setPosition(CX + dx, this.sol(CX + dx, CZ + dz) - 0.03, CZ + dz);
      mats.setMatrixAt(i, m);
      toiles.setMatrixAt(i, m);
      toiles.setColorAt(i, new THREE.Color(camp ? 0x1f4f9a : 0x9a1f22));
    });
    /* la toile ne porte pas d'ombre : sur les cases, elle passerait pour un trou */
    mats.castShadow = true;
    this.groupe.add(this.ajouter(mats), this.ajouter(toiles));
  }

  liberer(): void {
    this.groupe.removeFromParent();
    for (const x of this.aLiberer) x.dispose();
  }
}

/** Un amas de vrais rochers sur sa case, à la place du dessin. */
export async function rocherDeCase(q: Qualite, pas: number, graine: number): Promise<THREE.Group> {
  const nat = await chargerNature(q);
  const g = new THREE.Group();
  const noms: NomNature[] = ['roc-5', 'roc-2', 'roc-1', 'roc-3'];
  const pieces = q.nom === 'eco' || q.nom === 'moyen' ? 1 : 3;
  for (let i = 0; i < pieces; i++) {
    const nom = noms[(graine + i) % 4]!;
    const h = pas * (i ? 0.42 : 1.02) * (0.85 + alea(graine, i, 1) * 0.3);
    const m = new THREE.InstancedMesh(nat.geos[nom], nat.matiere, 1);
    const o = new THREE.Object3D();
    const a = alea(graine, i, 2) * 6.283;
    o.position.set(i ? Math.cos(a) * pas * 0.36 : 0, -h * 0.1, i ? Math.sin(a) * pas * 0.3 : 0);
    o.rotation.y = alea(graine, i, 3) * 6.283;
    const e = h / nat.hauteurs[nom];
    o.scale.set(e * 1.15, e, e * 1.15);
    o.updateMatrix();
    m.setMatrixAt(0, o.matrix);
    m.setColorAt(0, new THREE.Color(1.08, 1.05, 1));
    m.customDepthMaterial = nat.ombre;
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}
