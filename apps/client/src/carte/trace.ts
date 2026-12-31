/**
 * La route que le héros va suivre, comme dans les vieux jeux : des flèches vertes pour ce qu'il fera aujourd'hui, orangées
 * ensuite, le numéro du jour là où chaque étape commence, et un cercle qui dit ce qui l'attend au bout. Ce qui passe
 * derrière un toit ou une colline se devine encore, mais ne se peint plus par-dessus.
 */
import * as THREE from 'three';
import { defaire, disque, nappe, type Tapis } from './butin.js';
import { Pastilles, signeDuJour, type Pastille } from './pastilles.js';

export interface Etape {
  /** nombre de pas faisables aujourd'hui */
  readonly aujourdhui: number;
  /** jour de chaque pas, 0 pour aujourd'hui */
  readonly jours: readonly number[];
  /** on se battra en arrivant */
  readonly combat: boolean;
}

const AUJOURDHUI = new THREE.Color(0x74e23c);
const PLUS_TARD = new THREE.Color(0xff9a36);
const BATAILLE = new THREE.Color(0xff3a1e);

/** La flèche et son bord sombre, d'un seul tenant : elle tranche sur l'herbe, la terre et la neige. */
function fleche(): THREE.BufferGeometry {
  const contour = (p: readonly (readonly [number, number])[]): number[] => p.flatMap(([x, z]) => [x, 0, z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...contour([[-0.29, -0.25], [0, 0.31], [0.29, -0.25], [0, -0.13]]), ...contour([[-0.2, -0.175], [0, 0.205], [0.2, -0.175], [0, -0.065]])], 3));
  g.setAttribute('aCoeur', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1));
  g.setIndex([0, 1, 3, 1, 2, 3, 4, 5, 7, 5, 6, 7]);
  return g;
}

/** le cercle respire : c'est là qu'on va */
const ARRIVEE = `float vie=.82+.18*sin(uT*4.); float bord=smoothstep(.96+l,.96,r)*smoothstep(.96-uLarge-l,.96-uLarge,r); float noir=smoothstep(1.,.97,r)*smoothstep(.93-uLarge*2.,.95-uLarge,r)*.55;
  float fond=smoothstep(.96,.3,r)*.16*vie; float a=max(bord*vie,fond); float al=clamp(a+noir*(1.-a),0.,1.); gl_FragColor=vec4(uTon*1.35*a/max(al,1e-3),al);`;

const HAUT = new THREE.Vector3(0, 1, 0);

export class Trace {
  readonly groupe = new THREE.Group();
  private readonly fleches: THREE.InstancedMesh;
  private readonly cachees: THREE.InstancedMesh;
  private readonly uGros = { value: 1 };
  private readonly etapes = new Pastilles(24, 0.62, [17, 25], true);
  /** gardé d'un tracé à l'autre : on ne change que sa forme et sa couleur */
  private anneau: Tapis | null = null;
  private readonly socle = new THREE.Group();

  constructor(places: number, private readonly sol: (x: number, z: number) => number) {
    const matiere = (cachee: boolean): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthFunc: cachee ? THREE.GreaterDepth : THREE.LessEqualDepth,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: { uGros: this.uGros, uVoile: { value: cachee ? 0.32 : 1 } },
        vertexShader: `attribute float aCoeur; uniform float uGros; varying vec3 vTon;
          void main(){ vec3 p=position; p.xz*=uGros; vec4 v=modelViewMatrix*instanceMatrix*vec4(p,1.); v.xyz*=1.-min(.3,.4/length(v.xyz)); gl_Position=projectionMatrix*v; vTon=mix(vec3(.012,.018,.01),instanceColor,aCoeur); }`,
        fragmentShader: 'uniform float uVoile; varying vec3 vTon; void main(){ gl_FragColor=vec4(vTon,uVoile); }',
      });
    const g = fleche();
    this.fleches = new THREE.InstancedMesh(g, matiere(false), places);
    this.cachees = new THREE.InstancedMesh(g, matiere(true), places);
    this.fleches.setColorAt(0, AUJOURDHUI);
    this.cachees.instanceMatrix = this.fleches.instanceMatrix;
    this.cachees.instanceColor = this.fleches.instanceColor;
    for (const m of [this.fleches, this.cachees]) {
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 7;
      this.groupe.add(m);
    }
    this.groupe.add(this.etapes.points, this.socle);
  }

  /** `but` : le milieu de ce qu'on va toucher, et son demi-tour ; aucune flèche n'y entre. */
  montrer(points: readonly THREE.Vector3[] | null, e: Etape, but: { x: number; z: number; r: number; vide: number }): void {
    const n = points ? Math.min(points.length, this.fleches.instanceMatrix.count) : 0;
    const q = new THREE.Quaternion();
    const mat = new THREE.Matrix4();
    const un = new THREE.Vector3(1, 1, 1);
    const etapes: Pastille[] = [];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const p = points![i]!;
      const jour = e.jours[i] ?? 0;
      const debut = jour > (e.jours[i - 1] ?? 0);
      if (debut && jour > 0) etapes.push({ signe: signeDuJour(jour + 1), x: p.x, y: p.y + 0.15, z: p.z });
      if (debut || i === n - 1 || Math.hypot(p.x - but.x, p.z - but.z) < but.vide) continue;
      const s = points![i + 1]!;
      q.setFromAxisAngle(HAUT, Math.atan2(s.x - p.x, s.z - p.z));
      this.fleches.setMatrixAt(k, mat.compose(new THREE.Vector3(p.x, p.y + 0.1, p.z), q, un));
      this.fleches.setColorAt(k++, i < e.aujourdhui ? AUJOURDHUI : PLUS_TARD);
    }
    this.fleches.count = this.cachees.count = k;
    this.fleches.instanceMatrix.needsUpdate = true;
    if (this.fleches.instanceColor) this.fleches.instanceColor.needsUpdate = true;
    if (n) {
      this.socle.position.set(but.x, this.sol(but.x, but.z), but.z);
      const ton = e.combat ? BATAILLE : n <= e.aujourdhui ? AUJOURDHUI : PLUS_TARD;
      if (this.anneau) {
        this.anneau.geometry.dispose();
        this.anneau.geometry = disque(this.socle.position, this.sol, but.r);
      } else {
        this.anneau = nappe(this.socle, this.sol, ton, but.r, ARRIVEE, { uLarge: 0 });
        this.anneau.renderOrder = 6;
      }
      const u = this.anneau.material.uniforms;
      Object.assign(u['uTon']!, { value: ton });
      Object.assign(u['uRayon']!, { value: but.r });
      Object.assign(u['uLarge']!, { value: 0.1 / but.r });
      if (e.combat) etapes.push({ signe: 'epees', x: but.x, y: this.sol(but.x, but.z + but.r) + 0.12, z: but.z + but.r });
    }
    if (this.anneau) this.anneau.visible = n > 0;
    this.etapes.poser(etapes);
  }

  /** rien n'est tracé */
  get vide(): boolean {
    return this.anneau?.visible !== true;
  }

  taille(h: number, fov: number, pixels: number): void {
    this.etapes.taille(h, fov, pixels);
  }

  /** De loin, les flèches grossissent : elles restent des flèches, pas des miettes. */
  ajuster(recul: number): void {
    this.uGros.value = Math.min(1.75, Math.max(1, recul / 17));
  }

  liberer(): void {
    if (this.anneau) defaire(this.anneau);
    this.fleches.geometry.dispose();
    for (const m of [this.fleches, this.cachees]) (m.material as THREE.Material).dispose();
    this.etapes.liberer();
  }
}
