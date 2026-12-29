/**
 * Le lointain d'un champ de bataille : collines, bois et parcelles aux couleurs du pays, jusqu'aux
 * dernières crêtes. Un seul maillage, plus ce qu'on y reconnaît : la cité d'à côté, le monument du
 * pays, ou à défaut un clocher. On le voit à l'ouverture et chaque fois que la caméra descend.
 */
import * as THREE from 'three';
import type { GameState, MapCoord, MapObject, RegionId, WorldMap } from '@auvergne/engine';
import { SOUFFLES } from '../carte/antre.js';
import { fondre } from '../carte/chantier.js';
import type { Piece } from '../carte/lieux.js';
import { lieu } from '../carte/lieux.js';
import { MONUMENTS, placesDe, type Place } from '../carte/monuments.js';
import { PAYS } from '../carte/pays.js';
import { alea, bruit2 } from '../carte/relief.js';
import { ficheBatie } from '../rendu/batisse.js';
import { communs, GLSL_BRUIT, GLSL_BRUME } from '../rendu/communs.js';
import type { Qualite } from '../rendu/qualite.js';
import { CHAMPS } from './champs.js';
import { COLS, CX, CZ, ROWS } from './lieu.js';

const [PRES, LOIN] = [20, 64];
/** un repère se pose là, à cette distance du champ */
const REPERE = 27;
/** on regarde vers le nord, ou vers l'est sur un téléphone tenu droit : ce que chacun montre de part et d'autre, en radians */
const VUES = [{ cap: -Math.PI / 2, arc: 0.3, ecart: 0.17 }, { cap: 0, arc: 0.06, ecart: 0.07 }] as const;
/** un feuillage tel que la planche le peint, avant la teinte du pays */
const FEUILLE = [0.075, 0.105, 0.03] as const;

const lisse = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Un repère se tient du côté où il est vraiment, ramené dans ce que l'écran montre. */
export const relever = (dx: number, dz: number, vue: 0 | 1): number => {
  const { cap, arc } = VUES[vue];
  let a = Math.atan2(dz, dx) - cap;
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return cap + (a / Math.PI) * arc;
};

/** Ce qu'on reconnaît au loin : ses pièces, et de quel côté du champ il se tient. */
export interface Repere {
  readonly pieces: Piece[];
  readonly dx: number;
  readonly dz: number;
}
/** La cité la plus proche, le monument du pays ; à défaut un clocher, et deux fermes où l'on cultive. `visible` : cette cité peut-elle se montrer là-bas ? */
export function reperesDe(monde: WorldMap, g: GameState, ici: MapCoord, region: RegionId, graine: number, visible: (o: MapObject) => boolean): Repere[] {
  const loin = (p: MapCoord): number => Math.hypot(p.col - ici.col, p.row - ici.row);
  const vers = (p: MapCoord): Pick<Repere, 'dx' | 'dz'> => ({ dx: p.col - ici.col, dz: p.row - ici.row });
  const l: Repere[] = [];
  const [ville] = monde.objects.filter((o) => o.kind === 'ville' && loin(o.at) < 42 && visible(o)).sort((a, b) => loin(a.at) - loin(b.at));
  if (ville) {
    const v = g.towns[String(ville.data['townUid'])];
    l.push({ pieces: lieu(ville, v?.faction ?? 'granit', v?.built).pieces.map((p) => agrandir(p, 1.15)), ...vers(ville.at) });
  }
  /* le monument du pays où l'on est passe avant celui du voisin, même plus proche */
  const rang = (p: Place): number => loin(p) + (p.pays === region ? 0 : 99);
  const [monument] = placesDe(monde).filter((p) => loin(p) < 46).sort((a, b) => rang(a) - rang(b));
  if (monument) {
    const { nom, echelle } = MONUMENTS[monument.pays];
    l.push({ pieces: [{ m: nom, t: ampleur(nom) * echelle * 1.15 }], ...vers(monument) });
  }
  if (!l.length)
    l.push({ pieces: [{ m: 'chapelle-0', t: 1.9, r: 0.3 }, { m: 'ferme-0', t: 1.5, x: -1.6, z: 0.6, r: 0.5 }, ...(CHAMPS[region].lointain.champs ? [{ m: 'ferme-1', t: 1.45, x: 1.7, z: 0.7, r: -0.5 }] : [])], dx: alea(graine, 1) - 0.5, dz: alea(graine, 2) - 0.5 });
  return l;
}

export class Horizon {
  readonly groupe = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** chaque repère et ses deux places : au nord, à l'est */
  private readonly reperes: { objet: THREE.Object3D; places: readonly [THREE.Vector3, THREE.Vector3] }[] = [];
  /** hauteur du replat des repères, au nord et à l'est : celle où le champ s'arrête */
  private readonly replat: readonly number[];
  private portrait = false;
  private mort = false;

  constructor(
    private readonly sol: (x: number, z: number) => number,
    private readonly y0: number,
    private readonly region: RegionId,
    private readonly graine: number,
    q: Qualite,
  ) {
    this.replat = VUES.map(({ cap }) => Math.min(y0 + 1.5, Math.max(y0 - 3, sol(Math.min(COLS - 0.5, CX + Math.cos(cap) * LOIN), Math.max(0.5, CZ + Math.sin(cap) * LOIN)))));
    this.mesh = this.modeler(q.nom === 'eco' ? 90 : q.nom === 'moyen' ? 150 : 250, q.nom === 'eco' ? 12 : q.nom === 'moyen' ? 17 : 26);
    this.groupe.add(this.mesh);
  }

  /** La hauteur du lointain et ce que les bois en couvrent ; les replats des repères sont dégagés. */
  private lire(x: number, z: number): [y: number, bois: number] {
    const { haut, aigu, bois } = CHAMPS[this.region].lointain;
    const g = this.graine;
    /* sous le champ lui-même, le lointain passe juste dessous ; il s'en détache doucement au-delà */
    const [bx, bz] = [Math.min(COLS - 0.5, Math.max(0.5, x)), Math.min(ROWS - 0.5, Math.max(0.5, z))];
    const hors = Math.hypot(x - bx, z - bz);
    const bord = this.sol(bx, bz) - 0.35;
    if (!hors) return [bord, 0];
    const r = Math.hypot(x - CX, z - CZ);
    const t = lisse(PRES, LOIN, r);
    const n = bruit2(x * 0.075 + g, z * 0.075 + g * 3);
    const crete = n + (1 - Math.abs(2 * n - 1) - n) * aigu;
    let h = this.y0 - 1.6 + (haut * 0.75 + 1.6) * t ** 1.25 + (crete - 0.5) * haut * (0.3 + 0.7 * t) + (bruit2(x * 0.21 + g, z * 0.21) - 0.5) * haut * 0.16;
    let b = lisse(0.06, -0.06, bruit2(x * 0.11 + g * 5, z * 0.11) - bois * 1.06 + 0.03);
    h += (bord - h) * lisse(8, 0, hors);
    for (const [vue, { cap, arc }] of VUES.entries()) {
      const la = lisse(arc + 0.34, arc + 0.12, Math.abs(Math.atan2(z - CZ, x - CX) - cap)) * lisse(9, 4, Math.abs(r - REPERE - 1));
      h += (this.replat[vue]! - h) * la;
      /* un rideau de bois devant : la cité dépasse de ses arbres au lieu d'être posée comme un jouet */
      b = b * (1 - la) + la * 0.8 * lisse(1.6, 1, Math.abs(r - REPERE + 3)) * lisse(0.15, 0.4, bruit2(x * 0.5 + g, z * 0.5));
    }
    return [h, b];
  }

  private modeler(n: number, rangs: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const pos = new Float32Array((n + 1) * (rangs + 1) * 3);
    const bois = new Float32Array((n + 1) * (rangs + 1));
    const idx: number[] = [];
    let i = 0;
    for (let k = 0; k <= rangs; k++)
      for (let q = 0; q <= n; q++, i++) {
        const a = -3.55 + (q / n) * 4.15;
        const r = PRES * (LOIN / PRES) ** (k / rangs);
        const [x, z] = [CX + Math.cos(a) * r, CZ + Math.sin(a) * r];
        const [h, b] = this.lire(x, z);
        /* les cimes : un bois fait bosse, et sa lisière se découpe sur le ciel */
        pos.set([x, h + b * (0.5 + alea(q, k, 13) * 0.6), z], i * 3);
        bois[i] = b;
        if (k < rangs && q < n) idx.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('bois', new THREE.BufferAttribute(bois, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const { sol, flore } = PAYS[this.region];
    const [, , ton] = flore.foret[0]!;
    const teinte = (k: 0 | 1): THREE.Color => new THREE.Color(...(ton[k].map((v, c) => v * FEUILLE[c]!) as [number, number, number]));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        defines: { SANS_CARTE: '' },
        uniforms: { ...communs, bas: { value: SOUFFLES[this.region] ? 1 : 0 }, gras: { value: new THREE.Color(sol.gras) }, regain: { value: new THREE.Color(sol.regain) }, sec: { value: new THREE.Color(sol.sec) }, lande: { value: new THREE.Color(sol.lande) }, fleur: { value: new THREE.Color(sol.fleur) }, roche: { value: new THREE.Vector3(...sol.roche).multiplyScalar(0.2) }, cime: { value: teinte(0) }, cime2: { value: teinte(1) }, parts: { value: new THREE.Vector2(CHAMPS[this.region].lointain.champs, sol.tapis) } },
        vertexShader: 'attribute float bois; varying vec3 w,n; varying float b; void main(){ w=position; n=normal; b=bois; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: /* glsl */ `varying vec3 w,n; varying float b; uniform vec3 gras,regain,sec,lande,fleur,roche,cime,cime2; uniform vec2 parts; uniform float bas; ${GLSL_BRUIT} ${GLSL_BRUME}
          void main(){ vec3 q=normalize(n); q*=sign(q.y+1e-4); float v=bruits(w.xz*.13),m=bruits(w.xz*.7+4.);
            vec3 c=mix(mix(gras,regain,smoothstep(.3,.7,v)),sec,smoothstep(.45,.8,m*.5+v*.5)*.7);
            c=mix(c,mix(lande,fleur,smoothstep(.35,.7,m)),smoothstep(.75,.35,bruits(w.xz*.16+70.)+.55-parts.y*.6)*step(.01,parts.y));
            /* des parcelles cousues ensemble, chacune d'un ton, un trait sombre pour la haie */
            vec2 p=mat2(.86,-.5,.5,.86)*w.xz/vec2(4.4,3.1)+(bruit(w.xz*.12)-.5)*1.2,e=abs(fract(p)-.5); float t=hachage(floor(p)*.37+.71);
            float seme=step(1.-parts.x,hachage(floor(p)*.53+.2)); c=mix(c,t>.62?sec*1.05:t>.3?regain*.85:vec3(.17,.105,.06),seme*.85); c*=1.-seme*.45*smoothstep(.44,.49,max(e.x,e.y));
            c=mix(c,roche*(.6+.8*m),smoothstep(.86,.66,q.y+(m-.5)*.2)*(1.-b));
            c=mix(c,mix(cime,cime2,m)*(.55+.9*m),smoothstep(.25,.6,b+(m-.5)*.4));
            c=mix(c,vec3(.6,.68,.78),uGivre*.75*smoothstep(.4,.8,q.y));
            c*=uSoleilCol*max(dot(q,uSoleilDir),0.)*.3*ombreNuages(w.xz)+uBrumeAir*(.34+.12*q.y)+vec3(.30,.36,.5)*(.55+.3*q.y)*bas;
            gl_FragColor=vec4(couvrir(c,w,distance(w,cameraPosition)),1.); }`,
      }),
    );
    m.frustumCulled = false;
    /* le champ passe devant lui presque partout : autant ne pas le peindre deux fois */
    m.renderOrder = 5;
    return m;
  }

  /** Pose au loin ce que `reperesDe` a retenu. */
  async peupler(l: readonly Repere[]): Promise<void> {
    /* deux repères côte à côte se gêneraient : chacun garde son côté */
    const caps = ([0, 1] as const).map((vue) => l.map((r) => relever(r.dx, r.dz, vue)));
    if (l.length > 1) for (const [vue, c] of caps.entries()) {
      const ecart = VUES[vue]!.ecart - Math.abs(c[0]! - c[1]!) / 2;
      const sens = c[0]! < c[1]! ? 1 : -1;
      if (ecart > 0) [c[0], c[1]] = [c[0]! - ecart * sens, c[1]! + ecart * sens];
    }
    await Promise.all(
      l.map(async ({ pieces }, i) => {
        const objet = await fondre(pieces);
        if (this.mort) return objet.geometry.dispose();
        const places = ([0, 1] as const).map((vue) => {
          const [x, z] = [CX + Math.cos(caps[vue]![i]!) * REPERE, CZ + Math.sin(caps[vue]![i]!) * REPERE];
          return new THREE.Vector3(x, this.lire(x, z)[0] - 0.05, z);
        }) as [THREE.Vector3, THREE.Vector3];
        objet.castShadow = false;
        this.reperes.push({ objet, places });
        this.groupe.add(objet);
        this.tourner(this.portrait);
      }),
    );
  }

  /** Le téléphone se tient droit ou couché : le regard change de côté, ses repères aussi. */
  tourner(portrait: boolean): void {
    this.portrait = portrait;
    for (const { objet, places } of this.reperes) {
      objet.position.copy(places[portrait ? 1 : 0]);
      /* les modèles nous font face */
      objet.rotation.y = portrait ? -Math.PI / 2 : 0;
    }
  }

  liberer(): void {
    this.mort = true;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const ampleur = (nom: string): number => {
  const [x0, , z0, x1, , z1] = ficheBatie(nom)!.boite as [number, number, number, number, number, number];
  return Math.max(x1 - x0, z1 - z0);
};
const agrandir = (p: Piece, k: number): Piece => ({ ...p, t: p.t * k, x: (p.x ?? 0) * k, z: (p.z ?? 0) * k });
