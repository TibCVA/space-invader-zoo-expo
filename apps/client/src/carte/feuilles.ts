/**
 * Les terres inconnues sont une carte ancienne posée sur le pays, en feuilles
 * jointives. Une feuille ne se taille et ne s'encre qu'à l'approche du regard,
 * puis rend son papier : l'étendue du pays ne pèse ni sur l'ouverture ni sur la
 * mémoire. Opaque et dessiné en premier : ce qu'il cache ne coûte rien à peindre.
 */
import * as THREE from 'three';
import type { WorldMap } from '@auvergne/engine';
import { dresser, LAVIS, laver, MARGE, type Plume } from './parchemin.js';
import { FIN, type Relief } from './relief.js';
import { habiller } from '../rendu/communs.js';

/** côté d'une feuille, en cases */
const COTE = 32;
/** ce que l'encre déborde de sa feuille, en points, pour que les bords se raccordent à toutes les distances */
const BAVE = 8;
/** le même débord pour le lavis, en cases */
const BORD = 1;
/** feuilles encrées gardées sous la main ; au-delà, la plus anciennement vue rend la sienne */
const GARDEES = 12;

interface Encre {
  encre: THREE.CanvasTexture;
  teinte: THREE.DataTexture;
  matiere: THREE.MeshStandardMaterial;
  coin: THREE.Vector2;
  de: Feuille;
  vue: number;
  /** le lavis est passé, le dessin aussi */
  sec: boolean;
}

interface Feuille {
  x: number;
  z: number;
  sphere: THREE.Sphere;
  mesh: THREE.Mesh | null;
  /** hors du papier, il n'y a que la table */
  papier: boolean;
  /** tout ce qu'elle couvrait est exploré */
  connue: boolean;
  encre: Encre | null;
}

export class Parchemin {
  readonly groupe = new THREE.Group();
  private readonly feuilles: Feuille[] = [];
  private readonly encres: Encre[] = [];
  private readonly plume: Plume;
  private readonly toile = document.createElement('canvas');
  private readonly trait: CanvasRenderingContext2D;
  /** la nappe entière : large de `large` sommets, le premier en (`x0`, `x0`) */
  private readonly x0 = -MARGE - 1 - COTE;
  private readonly large: number;
  private readonly hauteurs: Float32Array;
  private readonly sol: Float32Array;
  private readonly index: THREE.BufferAttribute;
  /** le papier avant l'encre, et la table autour */
  private readonly nue: THREE.MeshStandardMaterial;
  private readonly unies = [new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), new THREE.DataTexture(new Uint8Array([196, 167, 116, 255]), 1, 1)] as const;
  private readonly cadre = new THREE.Frustum();
  private tour = 0;

  constructor(
    private readonly monde: WorldMap,
    private readonly relief: Relief,
    private readonly rendu: THREE.WebGLRenderer,
    /** points par case */
    private readonly finesse: number,
    private readonly anisotropie: number,
  ) {
    this.plume = dresser(monde, relief, finesse);
    this.toile.width = this.toile.height = COTE * finesse + BAVE * 2;
    this.trait = this.toile.getContext('2d')!;
    const [nx, nz] = [monde.cols, monde.rows].map((n) => Math.ceil((n + MARGE * 2 + 2) / COTE) + 2) as [number, number];
    this.large = nx * COTE + 1;
    [this.hauteurs, this.sol] = this.draper(nz * COTE + 1);
    const idx: number[] = [];
    for (let j = 0; j < COTE; j++)
      for (let i = 0; i < COTE; i++) {
        const a = j * (COTE + 1) + i;
        idx.push(a, a + COTE + 1, a + 1, a + COTE + 1, a + COTE + 2, a + 1);
      }
    this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    const [sansEncre, vierge] = this.unies;
    vierge.colorSpace = THREE.SRGBColorSpace;
    sansEncre.needsUpdate = vierge.needsUpdate = true;
    this.nue = this.papier(sansEncre, vierge, new THREE.Vector2());
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const [x, z] = [this.x0 + i * COTE, this.x0 + j * COTE];
        let haut = 0;
        for (let b = 0; b <= COTE; b++) for (let a = 0; a <= COTE; a++) haut = Math.max(haut, this.hauteurs[(j * COTE + b) * this.large + i * COTE + a]!);
        this.feuilles.push({ x, z, sphere: new THREE.Sphere(new THREE.Vector3(x + COTE / 2, haut / 2, z + COTE / 2), Math.hypot(COTE / Math.SQRT2, haut / 2 + 3)), mesh: null, papier: i > 0 && j > 0 && i < nx - 1 && j < nz - 1, connue: false, encre: null });
      }
  }

  /** Une feuille souple posée sur les sommets : sa hauteur en chaque case, et celle du plus haut rocher dessous. */
  private draper(haut: number): [Float32Array, Float32Array] {
    const { hauteurs: H, hc, hr, cols, rows } = this.relief;
    const w = this.large;
    const borne = (v: number, max: number): number => Math.min(max - 0.5, Math.max(0.5, v));
    /* le plus haut point à moins d'une case, d'abord le long des rangées */
    const crete = new Float32Array(w * hr);
    const autour = (v: number, max: number): [number, number] => [Math.max(0, borne(v, max) * FIN - FIN), Math.min(max * FIN, borne(v, max) * FIN + FIN)];
    for (let j = 0; j < hr; j++)
      for (let i = 0; i < w; i++) {
        const [a, b] = autour(i + this.x0, cols);
        let m = 0;
        for (let q = a; q <= b; q++) m = Math.max(m, H[j * hc + q]!);
        crete[j * w + i] = m;
      }
    const sol = new Float32Array(w * haut);
    for (let j = 0; j < haut; j++) {
      const z = j + this.x0;
      const cz = borne(z, rows);
      const [a, b] = autour(z, rows);
      for (let i = 0; i < w; i++) {
        const x = i + this.x0;
        const cx = borne(x, cols);
        const dehors = Math.hypot(x - cx, z - cz);
        let m = 0;
        if (dehors > 4) m = this.relief.hauteur(cx, cz);
        else for (let q = a; q <= b; q++) m = Math.max(m, crete[q * w + i]!);
        sol[j * w + i] = m * Math.exp(-dehors * 0.07);
      }
    }
    let h = sol;
    for (let t = 0; t < 9; t++)
      for (const pas of [1, w]) {
        const o = new Float32Array(h.length);
        for (let i = 0; i < h.length; i++) {
          const [q, c, d] = [h[Math.max(0, i - pas)]!, h[i]!, h[Math.min(h.length - 1, i + pas)]!];
          o[i] = t < 2 ? Math.max(q, c, d) : (q + c * 2 + d) / 4;
        }
        h = o;
      }
    /* jamais plus bas que le plus haut rocher du voisinage : rien ne perce la feuille */
    for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i]!, sol[i]!) + 0.12;
    return [h, sol];
  }

  private tailler(f: Feuille): THREE.Mesh {
    const n = COTE + 1;
    const [pos, sol, nor] = [new Float32Array(n * n * 3), new Float32Array(n * n), new Int16Array(n * n * 4)];
    const w = this.large;
    const h = (i: number, j: number): number => this.hauteurs[Math.min(this.hauteurs.length / w - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))]!;
    for (let b = 0, k = 0; b < n; b++)
      for (let a = 0; a < n; a++, k++) {
        const [i, j] = [f.x - this.x0 + a, f.z - this.x0 + b];
        pos.set([f.x + a, h(i, j), f.z + b], k * 3);
        sol[k] = this.sol[j * w + i]!;
        /* moyenne des six triangles voisins */
        const x = (2 * (h(i - 1, j) - h(i + 1, j)) + h(i, j - 1) - h(i + 1, j - 1) + h(i - 1, j + 1) - h(i, j + 1)) / 6;
        const z = (2 * (h(i, j - 1) - h(i, j + 1)) + h(i + 1, j - 1) - h(i + 1, j) + h(i - 1, j) - h(i - 1, j + 1)) / 6;
        const l = 32767 / Math.sqrt(x * x + 1 + z * z);
        nor.set([x * l, l, z * l], k * 4);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('aSol', new THREE.BufferAttribute(sol, 1));
    g.setIndex(this.index);
    g.boundingSphere = f.sphere;
    const m = new THREE.Mesh(g, this.nue);
    m.renderOrder = -5;
    m.matrixAutoUpdate = false;
    this.groupe.add(m);
    return m;
  }

  /** `connu` : ce qui est exploré ; `montre` : ce qui en paraît déjà. Une feuille toute consumée ne se dessine plus. */
  explorer(connu: Uint8Array, montre: Float32Array): void {
    const { cols, rows } = this.monde;
    for (const f of this.feuilles) {
      f.connue = f.x >= 0 && f.z >= 0 && f.x + COTE <= cols && f.z + COTE <= rows;
      for (let z = Math.max(0, f.z - 2); f.connue && z < Math.min(rows, f.z + COTE + 2); z++)
        for (let x = Math.max(0, f.x - 2); f.connue && x < Math.min(cols, f.x + COTE + 2); x++) f.connue = connu[(z * cols + x) * 2] === 255 && montre[(z * cols + x) * 2] === 255;
    }
  }

  /**
   * Prépare les feuilles que la caméra approche, un lavis ou un dessin par image ; toutes celles qu'elle voit,
   * d'un trait, si l'on arrive d'un `bond`. Dit si l'image a déjà eu sa part de travail.
   */
  ajuster(camera: THREE.PerspectiveCamera, cible: THREE.Vector3, bond: boolean): boolean {
    this.tour++;
    camera.updateMatrixWorld();
    this.cadre.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const large = new THREE.Sphere();
    const nues: { f: Feuille; vue: boolean; d: number }[] = [];
    for (const f of this.feuilles) {
      if (f.mesh) f.mesh.visible = !f.connue;
      if (f.connue || !this.cadre.intersectsSphere(large.set(f.sphere.center, f.sphere.radius + 10))) continue;
      f.mesh ??= this.tailler(f);
      const vue = this.cadre.intersectsSphere(f.sphere);
      if (f.encre) f.encre.vue = this.tour + (vue ? 1 : 0);
      if (f.papier && !f.encre?.sec) nues.push({ f, vue, d: f.sphere.center.distanceToSquared(cible) });
    }
    nues.sort((a, b) => Number(b.vue) - Number(a.vue) || a.d - b.d);
    for (const { f, vue } of nues) {
      if (bond && !vue) break;
      const lavee = f.encre ?? this.laver(f, vue);
      if (lavee && (bond || lavee === f.encre)) this.encrer(f, lavee);
      f.encre = lavee;
      if (!bond) return lavee !== null;
    }
    return bond;
  }

  /** Passe le lavis sur une encre neuve, ou reprise à la feuille la plus anciennement vue. */
  private laver(f: Feuille, vue: boolean): Encre | null {
    let e = this.encres.length < GARDEES ? undefined : this.encres.reduce((a, b) => (b.vue < a.vue ? b : a));
    if (e && e.vue >= this.tour + Number(vue)) {
      /* tout ce qu'on garde sert : une de plus, mais jamais pour une feuille encore hors champ */
      if (!vue) return null;
      e = undefined;
    }
    if (e) {
      e.de.encre = null;
      if (e.de.mesh) e.de.mesh.material = this.nue;
      e.de = f;
    } else this.encres.push((e = this.preparer(f)));
    const m = (COTE + BORD * 2) * LAVIS;
    laver(this.monde, this.relief, (f.x - BORD) * LAVIS, (f.z - BORD) * LAVIS, m, m, e.teinte.image.data as Uint8Array);
    e.teinte.needsUpdate = true;
    e.coin.set(f.x, f.z);
    e.vue = this.tour + 1;
    e.sec = false;
    return e;
  }

  private encrer(f: Feuille, e: Encre): void {
    const n = this.toile.width;
    this.trait.fillStyle = '#000';
    this.trait.fillRect(0, 0, n, n);
    this.plume(this.trait, f.x * this.finesse - BAVE, f.z * this.finesse - BAVE, n, n);
    /* la toile resservira : l'image monte tout de suite */
    e.encre.needsUpdate = true;
    this.rendu.initTexture(e.encre);
    e.sec = true;
    if (f.mesh) f.mesh.material = e.matiere;
  }

  private preparer(de: Feuille): Encre {
    const encre = new THREE.CanvasTexture(this.toile);
    encre.flipY = false;
    encre.colorSpace = THREE.NoColorSpace;
    encre.anisotropy = Math.max(2, this.anisotropie);
    const m = (COTE + BORD * 2) * LAVIS;
    const teinte = new THREE.DataTexture(new Uint8Array(m * m * 4), m, m);
    teinte.minFilter = teinte.magFilter = THREE.LinearFilter;
    teinte.colorSpace = THREE.SRGBColorSpace;
    const coin = new THREE.Vector2();
    return { encre, teinte, coin, de, vue: 0, sec: false, matiere: this.papier(encre, teinte, coin) };
  }

  private papier(encre: THREE.Texture, teinte: THREE.Texture, coin: THREE.Vector2): THREE.MeshStandardMaterial {
    return habiller(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, envMapIntensity: 0.55 }), {
      neige: false,
      horsCarte: true,
      sansAir: true,
      uniforms: { uEncre: { value: encre }, uTeinte: { value: teinte }, uCoin: { value: coin }, uFinesse: { value: this.finesse }, uBave: { value: BAVE / this.finesse } },
      sommetDecl: 'attribute float aSol;',
      sommet: /* glsl */ `{ vec2 u=position.xz/uCarteTaille; float dans=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); float ex=texture2D(uCarteBrume,clamp(u,.002,.998)).r*dans; transformed.y=mix(transformed.y,aSol+.1,smoothstep(0.,.45,ex))+smoothstep(.2,.5,ex)*.14-smoothstep(.62,1.,ex)*3.; }`,
      fragDecl: /* glsl */ `uniform sampler2D uEncre,uTeinte; uniform vec2 uCoin; uniform float uFinesse,uBave,uBraise;`,
      fragCouleur: /* glsl */ `vec2 cu=vMonde.xz/uCarteTaille; float dedans=step(0.,cu.x)*step(cu.x,1.)*step(0.,cu.y)*step(cu.y,1.);
      float s=bordConnu(vMonde.xz)*dedans; if(s>.5) discard;
      vec2 hors=max(-vMonde.xz,vMonde.xz-uCarteTaille)-${MARGE.toFixed(1)}; float dh=max(hors.x,hors.y)+(bruits(vMonde.xz*.9)-.5)*1.1;
      vec2 fv=vMonde.xz-uCoin; vec3 papier=texture2D(uTeinte,(fv+${BORD.toFixed(1)})/${(COTE + BORD * 2).toFixed(1)}).rgb*.8; vec3 en=texture2D(uEncre,(fv+uBave)/(${COTE.toFixed(1)}+uBave*2.)).rgb;
      vec2 pas=fwidth(vMonde.xz)*uFinesse; float flou=clamp(max(pas.x,pas.y)*.75,.07,.5); vec3 net=smoothstep(.5-flou,.5+flou,en); papier=mix(papier,vec3(.56,.41,.205),net.b*.55);
      float use=.8+.2*bruit(vMonde.xz*3.1); papier=mix(papier,vec3(.036,.016,.007),clamp(net.r*.92+en.r*.3,0.,.94)*use); papier=mix(papier,vec3(.2,.022,.012),net.g*.95*use);
      float fibre=bruit(vMonde.xz*vec2(9.,31.))*.5+bruit(vMonde.xz*23.)*.5; papier*=.9+.18*fibre;
      float brule=smoothstep(.12,.5,s)+smoothstep(-1.4,0.,dh)*.8; papier=mix(papier,vec3(.12,.055,.02),clamp(brule*brule*.95,0.,1.));
      float bois=bruits(vec2(vMonde.x*.9+bruit(vMonde.xz*.2)*2.,vMonde.z*.05)); vec3 table=mix(vec3(.05,.026,.013),vec3(.10,.052,.024),bois)*(.45+.55*smoothstep(0.,2.2,dh));
      diffuseColor.rgb=dh>0.?table:papier*1.02;`,
      fragNormale: /* glsl */ `{ float e=.35; vec2 q=vMonde.xz*.55; vec3 pli=vec3(bruits(q-vec2(e,0.))-bruits(q+vec2(e,0.)),2.6,bruits(q-vec2(0.,e))-bruits(q+vec2(0.,e))); normal=normalize(normal+(viewMatrix*vec4(pli.x*.9,0.,pli.z*.9,0.)).xyz); }`,
      fragEmission: /* glsl */ `totalEmissiveRadiance+=vec3(1.,.36,.07)*uBraise*smoothstep(.34,.5,s)*step(.001,s)*(1.6+1.4*bruit(vMonde.xz*5.+uT*2.));`,
    });
  }

  liberer(): void {
    for (const f of this.feuilles) f.mesh?.geometry.dispose();
    for (const m of [this.nue, ...this.encres.map((e) => e.matiere)]) m.dispose();
    for (const t of [...this.unies, ...this.encres.flatMap((e) => [e.encre, e.teinte])]) t.dispose();
    this.toile.width = this.toile.height = 0;
  }
}
