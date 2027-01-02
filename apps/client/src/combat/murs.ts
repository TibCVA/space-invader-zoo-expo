/** Palissades, remparts, tours et portes : bois et maçonnerie appareillés dans le shader, brèches comprises. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CombatObstacle, FactionId } from '@auvergne/engine';
import { coussin } from '../carte/foret.js';
import { habiller } from '../rendu/communs.js';
import { alea } from '../carte/relief.js';
import { defenseDuSiege } from '../rendu/refonte/siege.js';

/** Pierre appareillée : assises décalées, joints creusés, teinte par bloc, mousse au pied et coulures. */
export function matierePierre(o: { teinte?: THREE.ColorRepresentation; assise?: number; horsCarte?: boolean; mousse?: number } = {}): THREE.MeshStandardMaterial {
  const a = (o.assise ?? 0.075).toFixed(4);
  return habiller(new THREE.MeshStandardMaterial({ color: o.teinte ?? 0x9b968c, roughness: 0.92 }), {
    neige: false,
    horsCarte: o.horsCarte,
    sommetDecl: 'varying vec3 vNo; varying vec3 vPo;',
    sommetFin: '{ mat4 mm=modelMatrix;\n#ifdef USE_INSTANCING\nmm=modelMatrix*instanceMatrix;\n#endif\nvNo=normalize(mat3(mm)*objectNormal); vPo=vMonde; }',
    fragDecl: /* glsl */ `varying vec3 vNo; varying vec3 vPo; float jointP; vec2 creuxP;
      vec4 appareil(vec2 p){ float as=${a}; float r=floor(p.y/as); float l=as*(1.7+hachage(vec2(r,3.))*.9); float x=p.x/l+hachage(vec2(r,7.))*3.; float b=floor(x); vec2 q=vec2(fract(x)*l,fract(p.y/as)*as); vec2 e=min(q,vec2(l,as)-q); float d=min(e.x,e.y); return vec4(d,hachage(vec2(b,r)),e.x<e.y?1.:0.,q.x>l*.5||q.y>as*.5?1.:-1.); }`,
    fragCouleur: /* glsl */ `{ vec3 an=abs(vNo); vec2 pu=an.y>.7?vPo.xz:(an.x>an.z?vPo.zy:vPo.xy); vec4 ap=appareil(pu); jointP=1.-smoothstep(.003,.0085,ap.x); creuxP=(ap.z>.5?vec2(ap.w,0.):vec2(0.,ap.w))*(1.-smoothstep(.0,.013,ap.x));
      float gr=bruits(pu*23.); float gd=bruits(pu*2.3+4.); diffuseColor.rgb*=(.70+.42*ap.y)*(.72+.5*gr)*(.78+.42*gd); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.0,.84),step(.72,fract(ap.y*7.)));
      diffuseColor.rgb*=1.-jointP*.62; float mo=smoothstep(.62,.3,bruits(pu*5.))*${(o.mousse ?? 0.55).toFixed(2)}*smoothstep(.55,.0,fract(vPo.y*.0)+max(0.,an.y<.5?.25:.0)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.17,.06),mo*.55); }`,
    fragNormale: /* glsl */ `{ vec3 an=abs(vNo); vec3 t=an.y>.7?vec3(1.,0.,0.):(an.x>an.z?vec3(0.,0.,1.):vec3(1.,0.,0.)); vec3 b=an.y>.7?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 pu=an.y>.7?vPo.xz:(an.x>an.z?vPo.zy:vPo.xy); float e=.004; float g0=bruits(pu*23.); vec2 g=vec2(bruits((pu+vec2(e,0.))*23.)-g0,bruits((pu+vec2(0.,e))*23.)-g0); vec3 nm=normalize(vNo+t*(creuxP.x*.8-g.x*1.6)+b*(creuxP.y*.8-g.y*1.6)); normal=normalize((viewMatrix*vec4(nm,0.)).xyz); }`,
  });
}

function matiereArdoise(teinte: THREE.ColorRepresentation = 0x3d4650, horsCarte = true): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ color: teinte, roughness: 0.55 }), {
    neige: false,
    horsCarte,
    sommetDecl: 'varying vec3 vNo; varying vec3 vLo;',
    sommetFin: '{ vNo=normalize(mat3(modelMatrix)*objectNormal); vLo=position; }',
    fragDecl: 'varying vec3 vNo; varying vec3 vLo;',
    fragCouleur: '{ float an=atan(vLo.z,vLo.x); float r=floor(vLo.y*34.); float x=an*9.+r*.5; float b=hachage(vec2(floor(x),r)); float j=min(fract(x),1.-fract(x)); diffuseColor.rgb*=(.6+.65*b)*(.55+.45*smoothstep(.0,.14,j))*(.6+.4*smoothstep(.0,.3,fract(vLo.y*34.))); }',
  });
}

function matiereBois(horsCarte = true): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.85 }), {
    neige: false,
    horsCarte,
    sommetDecl: 'varying vec3 vLo;',
    sommetFin: 'vLo=position;',
    fragDecl: 'varying vec3 vLo;',
    fragCouleur: '{ float pl=floor(vLo.z*22.); float j=min(fract(vLo.z*22.),1.-fract(vLo.z*22.)); float v=bruits(vec2(vLo.z*60.+pl*9.,vLo.y*6.)); diffuseColor.rgb*=(.65+.6*hachage(vec2(pl,2.)))*(.6+.7*v)*(.35+.65*smoothstep(0.,.12,j)); }',
  });
}

function boite(l: number, h: number, p: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(l, h, p).translate(x, y + h / 2, z).toNonIndexed();
}

/** Un pan de rempart : corps légèrement taluté, chemin de ronde, créneaux. `etat` : 0 intact, 1 fissuré, 2 effondré. */
function geoRempart(prof: number, etat: 0 | 1 | 2, graine: number): THREE.BufferGeometry {
  const H = 0.72;
  const E = 0.3;
  if (etat === 2) {
    const g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) {
      const s = 0.06 + alea(graine, i, 1) * 0.13;
      const b = new THREE.DodecahedronGeometry(s, 0);
      b.scale(1, 0.75, 1.1);
      b.rotateY(alea(graine, i, 2) * 6);
      b.translate((alea(graine, i, 3) - 0.5) * 0.52, s * 0.35 + alea(graine, i, 5) * 0.08, (alea(graine, i, 4) - 0.5) * prof);
      g.push(b.index ? b.toNonIndexed() : b);
    }
    return mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; }))!;
  }
  const g = [boite(E, H, prof), boite(E + 0.07, 0.1, prof), boite(E + 0.05, 0.05, prof, 0, H - 0.02)];
  const n = Math.max(2, Math.round(prof / 0.15));
  for (let i = 0; i < n; i++) {
    if (etat === 1 && alea(graine, i, 9) < 0.55) continue;
    const z = -prof / 2 + ((i + 0.5) / n) * prof;
    g.push(boite(0.07, 0.13, (prof / n) * 0.58, -E / 2 + 0.01, H + 0.02, z), boite(0.05, 0.06, (prof / n) * 0.58, E / 2 - 0.005, H + 0.02, z));
  }
  const r = mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; }))!;
  if (etat === 1) {
    const p = r.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > H * 0.8) p.setY(i, p.getY(i) - alea(Math.round(p.getZ(i) * 40), graine, 3) * 0.2);
    r.computeVertexNormals();
  }
  return r;
}

function geoTour(r: number, h: number): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r * 1.12, h, 14).translate(0, h / 2, 0), new THREE.CylinderGeometry(r * 1.22, r * 1.06, 0.12, 14).translate(0, h, 0)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.push(new THREE.BoxGeometry(0.06, 0.13, r * 0.44).rotateY(-a).translate(Math.cos(a) * r * 1.16, h + 0.11, Math.sin(a) * r * 1.16));
  }
  return mergeGeometries(g.map((x) => { const y = x.toNonIndexed(); y.deleteAttribute('uv'); return y; }))!;
}

/* ───────────────── La place, au rang qu'elle a sur la carte ───────────────── */

/**
 * Le rang de l'enceinte qu'on attaque, comme `defenseDe` sur la carte : 1 palissade, 2 rempart,
 * 3 tours, 4 citadelle, 5 château. On le lit dans la bataille : la palissade n'a ni fossé ni
 * haie devant elle, puis chaque rang ajoute une tour, ou en fortifie deux.
 */
export function rangAssiege(obstacles: readonly Pick<CombatObstacle, 'kind' | 'force'>[]): number {
  if (!obstacles.some((o) => o.kind === 'fosse' || o.kind === 'ronce')) return 1;
  return Math.min(5, 1 + Math.max(1, Math.round(obstacles.reduce((n, o) => n + (o.kind === 'tour' ? (o.force ?? 10000) : 0), 0) / 10000)));
}

const lisse = (g: THREE.BufferGeometry[]): THREE.BufferGeometry =>
  mergeGeometries(
    g.map((x) => {
      const y = x.index ? x.toNonIndexed() : x;
      for (const a of ['uv', 'color']) y.deleteAttribute(a);
      return y;
    }),
  )!;

/** Bois brut : le fil court dans la hauteur, chaque pieu a sa teinte, la pointe est fraîchement taillée. */
function matierePieu(teinte: THREE.ColorRepresentation, pointe = 9): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ color: teinte, roughness: 0.9 }), {
    neige: false,
    horsCarte: true,
    sommetDecl: 'varying vec3 vLo;',
    sommetFin: 'vLo=position;',
    fragDecl: 'varying vec3 vLo;',
    fragCouleur: `{ float v=bruits(vec2((vLo.z+vLo.x*.7)*64.,vLo.y*7.)); diffuseColor.rgb*=(.45+.85*v)*(.72+.5*hachage(vec2(floor(vLo.z*17.+.5),3.))); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+.45*smoothstep(0.,.16,vLo.y)),vec3(.62,.42,.22)*(.6+.6*v),smoothstep(${pointe.toFixed(2)},${(pointe + 0.05).toFixed(2)},vLo.y)); }`,
  });
}

/** Un pan de palissade : des pieux appointés, deux lisses et leur chemin de planches. */
function geoPalissade(prof: number, etat: number, graine: number, fin: number): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [];
  const n = Math.round(prof / 0.059);
  for (let i = 0; i < n; i++) {
    const z = -prof / 2 + ((i + 0.5) / n) * prof;
    const a = alea(graine, i, 1);
    const tombe = etat === 2 || (etat === 1 && a < 0.4);
    const h = etat === 2 ? 0.06 + a * 0.16 : tombe ? 0.2 + a * 0.6 : 0.62 + (a - 0.5) * 0.12;
    const p = [new THREE.CylinderGeometry(fin * 0.92, fin, h, 6).translate(0, h / 2, 0)];
    if (!tombe) p.push(new THREE.ConeGeometry(fin * 0.92, 0.11, 6).translate(0, h + 0.055, 0));
    for (const x of p) g.push(x.rotateY(a * 3).rotateX((a - 0.5) * (etat ? 0.24 : 0.05)).translate((i % 2 ? 0.012 : -0.012) + (alea(graine, i, 2) - 0.5) * 0.02, 0, z));
    /* les pieux arrachés gisent dans l'herbe */
    if (etat === 2 && i % 2) g.push(new THREE.CylinderGeometry(fin * 0.9, fin, 0.42, 6).rotateX(Math.PI / 2 - 0.1).rotateY(alea(graine, i, 3) * 3).translate((alea(graine, i, 4) - 0.5) * 0.4, fin + 0.02, z));
  }
  if (etat < 2) {
    for (const y of [0.2, 0.46]) g.push(new THREE.CylinderGeometry(0.017, 0.017, prof, 5).rotateX(Math.PI / 2 + (etat ? 0.12 : 0)).translate(0.045, y, 0));
    if (!etat) g.push(new THREE.BoxGeometry(0.15, 0.02, prof).translate(0.12, 0.34, 0), new THREE.BoxGeometry(0.025, 0.33, 0.025).translate(0.17, 0.17, 0));
  }
  return lisse(g);
}

/** Les racines de l'Ermitage passent par-dessus le mur et s'agrippent à son pied. */
function geoRacines(prof: number, graine: number): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) {
    const z = (i - 0.5) * prof * 0.55 + (alea(graine, i, 1) - 0.5) * 0.1;
    const d = (alea(graine, i, 2) - 0.5) * 0.3;
    const c = new THREE.CatmullRomCurve3([i ? [-0.02, 0.56, z - d * 0.4] : [0.16, 0.62, z - d * 0.4], [0.02, i ? 0.72 : 0.83, z], [-0.17, 0.7, z + d * 0.3], [-0.2, 0.34, z + d * 0.8], [-0.36, -0.03, z + d * 1.5]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
    const t = new THREE.TubeGeometry(c, 9, 0.034 + alea(graine, i, 3) * 0.018, 6);
    g.push(t);
  }
  return lisse(g);
}

/** Tour carrée à créneaux, sans toit : la porte du premier rempart. */
function geoTourCarree(l: number, h: number): THREE.BufferGeometry {
  const g = [boite(l * 1.12, 0.1, l * 1.12), boite(l, h, l), boite(l * 1.24, 0.08, l * 1.24, 0, h - 0.02)];
  for (const [a, b] of [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]] as const) g.push(boite(l * 0.32, 0.12, l * 0.32, a * l * 0.46, h + 0.06, b * l * 0.46));
  return lisse(g);
}

/**
 * Ce que le défenseur a bâti, dressé sur le champ de bataille : même matière, mêmes toits et même
 * progression que sa cité sur la carte. Les pièces sont à l'origine, l'attaquant du côté des x négatifs.
 */
export class Place {
  private readonly defense: ReturnType<typeof defenseDuSiege>;
  private readonly pierre: THREE.MeshStandardMaterial;
  private readonly toit: THREE.MeshStandardMaterial;
  private readonly pieu: THREE.MeshStandardMaterial;
  private readonly poutre: THREE.MeshStandardMaterial;
  private readonly bois = matiereBois();
  private readonly or = habiller(new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.38, metalness: 0.55 }), { neige: false, horsCarte: true });
  private readonly etoffe: THREE.MeshStandardMaterial;
  private readonly vert: boolean;

  constructor(
    faction: FactionId,
    readonly rang: number,
    private readonly feuillage: THREE.Material,
  ) {
    this.defense = defenseDuSiege(faction, rang);
    const vert = (this.vert = faction === 'ermitage');
    const fade = faction === 'fades';
    this.pierre = matierePierre({ horsCarte: true, teinte: vert ? 0x7e8068 : fade ? 0x716c78 : 0x9b968c, mousse: vert ? 0.95 : fade ? 0.7 : 0.5 });
    this.toit = matiereArdoise(rang < 2 && !vert ? 0x5d4c3a : vert ? 0x2b6b60 : fade ? 0x8a4e30 : 0x46505c);
    this.pieu = matierePieu(vert ? 0xa08058 : 0x7a5a3c, 0.62);
    this.poutre = matierePieu(rang < 2 ? 0x8a6a48 : 0x6f5538);
    this.etoffe = habiller(new THREE.MeshStandardMaterial({ color: vert ? 0x1f7f78 : fade ? 0x5a2f80 : 0x9c1f1a, roughness: 0.85, side: THREE.DoubleSide }), { neige: false, horsCarte: true });
  }

  private pose(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  }

  private haie(g: THREE.Object3D, x: number, y: number, z: number, k: number, tour: number): void {
    const m = this.pose(g, coussin(2, 3, 9, 0.42, 0.36, 1.05), this.feuillage, x, y, z);
    m.scale.setScalar(k);
    m.rotation.y = tour;
  }

  /** Le toit pointu, et l'or que seul le château s'offre. */
  private coiffer(g: THREE.Object3D, r: number, h: number, y: number, z = 0): void {
    this.pose(g, new THREE.ConeGeometry(r, h, 14), this.toit, 0, y + h / 2, z);
    if (this.rang < 5) return;
    this.pose(g, lisse([new THREE.TorusGeometry(r * 0.985, 0.017, 6, 20).rotateX(Math.PI / 2), new THREE.SphereGeometry(0.032, 8, 6).translate(0, h, 0), new THREE.ConeGeometry(0.014, 0.16, 6).translate(0, h + 0.09, 0)]), this.or, 0, y, z);
  }

  mur(prof: number, etat: number, graine: number): THREE.Object3D {
    const pan = this.defense?.mur(prof, etat, graine);
    if (pan) return pan;
    const g = new THREE.Group();
    if (this.rang < 2) {
      this.pose(g, geoPalissade(prof, etat, graine, this.vert ? 0.02 : 0.03), this.pieu);
      if (this.vert && etat < 2) this.haie(g, -0.1, 0.02, 0, 1.02, graine * 1.7);
      return g;
    }
    /* la citadelle épaule ses murs ; le château y pend ses couleurs */
    const epaule = this.rang > 3 && !this.vert && graine % 2 && etat < 2 ? [boite(0.13, 0.4, 0.13, -0.2), boite(0.08, 0.14, 0.11, -0.18, 0.4)] : [];
    this.pose(g, lisse([geoRempart(prof, etat as 0 | 1 | 2, graine), ...epaule]), this.pierre);
    if (etat === 2) return g;
    if (this.vert) this.pose(g, geoRacines(prof, graine), this.poutre);
    if (this.rang > 4 && !(graine % 2) && !etat) this.banniere(g, -0.2, 0.62, 0);
    return g;
  }

  private banniere(g: THREE.Object3D, x: number, y: number, z: number): void {
    const f = new THREE.Shape([[-0.075, 0], [0.075, 0], [0.075, -0.3], [0, -0.38], [-0.075, -0.3]].map(([a, b]) => new THREE.Vector2(a, b)));
    this.pose(g, new THREE.ShapeGeometry(f).rotateY(-Math.PI / 2), this.etoffe, x, y, z);
    this.pose(g, lisse([boite(0.02, 0.02, 0.19), boite(0.008, 0.08, 0.05, -0.004, -0.19)]), this.or, x, y, z);
  }

  porte(prof: number, etat: number): THREE.Object3D {
    const portail = this.defense?.porte(prof, etat);
    if (portail) return portail;
    const g = new THREE.Group();
    const bois = this.rang < 2;
    for (const s of [-1, 1]) {
      const z = s * prof * 0.62;
      if (bois) {
        /* deux guérites sur pilotis */
        const p = [-1, 1].flatMap((a) => [-1, 1].map((b) => new THREE.CylinderGeometry(0.02, 0.026, 1.02, 6).translate(a * 0.1, 0.51, b * 0.1)));
        this.pose(g, lisse([...p, new THREE.BoxGeometry(0.3, 0.03, 0.3).translate(0, 0.72, 0), new THREE.BoxGeometry(0.27, 0.13, 0.015).translate(0, 0.8, -0.13), new THREE.BoxGeometry(0.27, 0.13, 0.015).translate(0, 0.8, 0.13), new THREE.BoxGeometry(0.015, 0.13, 0.27).translate(-0.13, 0.8, 0)]), this.poutre, 0, 0, z);
        if (this.vert) this.coiffer(g, 0.23, 0.3, 1, z);
        else this.pose(g, new THREE.ConeGeometry(0.24, 0.27, 4).rotateY(Math.PI / 4), this.toit, 0, 1.13, z);
      } else {
        /* des piliers bas, pas des tours : la place n'en a que deux, aux bouts de son mur */
        this.pose(g, geoTourCarree(0.24, 0.8), this.pierre, 0, 0, z);
        if (this.vert) this.haie(g, 0, 0.88, z, 0.5, s);
        this.banniere(g, -0.17, 0.66, z);
      }
    }
    if (bois) this.pose(g, new THREE.CylinderGeometry(0.035, 0.035, prof, 7).rotateX(Math.PI / 2), this.poutre, 0, 0.68, 0);
    else this.pose(g, lisse([boite(0.24, 0.2, prof, 0, 0.62), ...[-1, 0, 1].map((i) => boite(0.08, 0.1, 0.08, -0.08, 0.82, i * 0.13))]), this.pierre);
    if (etat < 2) {
      const p = this.pose(g, new THREE.BoxGeometry(0.05, 0.62, prof * 0.92).translate(0, 0.31, 0), this.bois, -0.06, 0, 0);
      p.name = 'battant';
      if (etat === 1) p.rotation.set(0.05, 0.12, 0.09);
    }
    return g;
  }

  tour(force?: number): THREE.Object3D {
    const tour = this.defense?.tour(force);
    if (tour) return tour;
    const g = new THREE.Group();
    this.pose(g, geoTour(0.2, 1), this.pierre);
    /* la première tour n'est qu'une plate-forme : les flèches viennent avec les tours de guet */
    if (this.rang > 2) this.coiffer(g, 0.31, 0.5, 1.15);
    else if (this.vert) this.haie(g, 0, 1.02, 0, 0.8, 1);
    return g;
  }
}
