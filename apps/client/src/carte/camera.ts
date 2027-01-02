/** Caméra de stratégie : on tire le pays sous le doigt, on s'approche, on tourne, tout s'amortit. */
import * as THREE from 'three';
import { vue } from '../rendu/communs.js';

export interface Bornes {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Ce que prend un plan rapproché pour venir, et pour s'en aller. */
const [ALLER, RETOUR] = [0.24, 0.26];

export class CameraStrategie {
  readonly camera: THREE.PerspectiveCamera;
  readonly cible = new THREE.Vector3();
  private readonly voulu = new THREE.Vector3();
  recul = 16;
  private reculVoulu = 16;
  azimut = 0;
  private azimutVoulu = 0;
  min = 7;
  max = 46;
  /** inclinaison en radians aux deux extrêmes du zoom */
  incl: [number, number] = [0.66, 1.05];
  /** hauteur minimale au-dessus du sol */
  plancher = 2;
  private vol: { de: THREE.Vector3; vers: THREE.Vector3; r0: number; r1: number; t: number; duree: number; fin: () => void } | null = null;
  /** élan du geste, en cases par seconde ; il ne court qu'une fois le doigt levé */
  private inertie = new THREE.Vector2();
  private tenu = false;
  private dernierGeste = 0;
  private secousse = 0;
  /** approche passagère : part du recul rendue pendant qu'un lieu répond, et temps qu'il lui reste */
  private approche = 0;
  private tenue = 0;
  /** plan rapproché, posé par-dessus la vue du joueur qui l'attend dessous sans bouger ; `serre` : de 0 à 1 */
  private plan: { x: number; z: number; recul: number; incl: number; reste: number } | null = null;
  private serre = 0;
  suivi: (() => THREE.Vector3) | null = null;
  readonly touches = new Set<string>();

  constructor(
    fov: number,
    readonly bornes: Bornes,
    private readonly sol: (x: number, z: number) => number,
  ) {
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.5, 260);
  }

  placer(x: number, z: number, recul = this.reculVoulu): void {
    this.voulu.set(x, 0, z);
    this.borner();
    this.cible.copy(this.voulu);
    this.cible.y = this.sol(this.cible.x, this.cible.z);
    this.recul = this.reculVoulu = recul;
    this.inertie.set(0, 0);
  }

  /** en plein vol : ce qui défile n'a pas à être prêt d'un coup */
  get enVol(): boolean {
    return this.vol !== null;
  }

  /** S'approche d'un grand coup, puis rend la main : le tout en `duree` secondes. */
  approcher(x: number, z: number, recul: number, incl: number, duree: number): void {
    if (!this.plan) this.plan = { x, z, recul, incl, reste: duree - RETOUR };
  }

  /** Le joueur touche l'écran, ou l'écran change : on lui rend sa vue. */
  rendre(): void {
    if (this.plan) this.plan.reste = 0;
  }

  get enPlan(): boolean {
    return this.plan !== null;
  }
  /** De combien le plan rapproché a pris le pas sur la vue du joueur. */
  get approchee(): number {
    return THREE.MathUtils.smootherstep(this.serre, 0, 1);
  }
  /** La vraie distance au sujet. */
  get distance(): number {
    return this.plan ? THREE.MathUtils.lerp(this.recul, this.plan.recul, this.approchee) : this.recul;
  }

  /** Vol en arc vers un point. */
  voler(x: number, z: number, recul = this.reculVoulu, duree = 0.9): Promise<void> {
    this.suivi = null;
    this.inertie.set(0, 0);
    return new Promise((fin) => {
      this.vol?.fin();
      this.vol = { de: this.cible.clone(), vers: new THREE.Vector3(x, 0, z), r0: this.recul, r1: recul, t: 0, duree, fin };
    });
  }

  /** Ce point est-il déjà sous nos yeux, ou en passe de l'être ? De très haut, on ne le voit pas. */
  tient(x: number, z: number): boolean {
    const { x0, x1, z0, z1 } = this.bornes;
    const vise = this.vol?.vers ?? this.cible;
    const ecart = Math.hypot(THREE.MathUtils.clamp(vise.x, x0, x1) - THREE.MathUtils.clamp(x, x0, x1), THREE.MathUtils.clamp(vise.z, z0, z1) - THREE.MathUtils.clamp(z, z0, z1));
    return ecart < 1.8 && (this.vol?.r1 ?? this.recul) < 30;
  }

  private borner(): void {
    const b = this.bornes;
    this.voulu.x = THREE.MathUtils.clamp(this.voulu.x, b.x0, b.x1);
    this.voulu.z = THREE.MathUtils.clamp(this.voulu.z, b.z0, b.z1);
  }

  interrompre(): void {
    this.suivi = null;
    if (this.vol) {
      const v = this.vol;
      this.vol = null;
      this.voulu.copy(this.cible);
      this.reculVoulu = this.recul;
      v.fin();
    }
  }

  glisser(dx: number, dz: number): void {
    this.interrompre();
    this.voulu.x += dx;
    this.voulu.z += dz;
    this.borner();
    /* le pays colle au doigt : pas d'amortissement pendant le geste */
    this.cible.x = this.voulu.x;
    this.cible.z = this.voulu.z;
    const t = performance.now();
    const s = Math.max(0.008, (t - this.dernierGeste) / 1000);
    this.dernierGeste = t;
    if (!this.tenu) this.inertie.set(0, 0);
    else this.inertie.lerp(new THREE.Vector2(dx / s, dz / s), 0.45);
  }

  /** Le doigt se pose : le pays s'arrête sous lui. */
  tenir(): void {
    this.rendre();
    this.tenu = true;
    this.dernierGeste = performance.now();
    this.inertie.set(0, 0);
  }

  /** Le doigt se lève : l'élan ne part que s'il bougeait encore. */
  lacher(): void {
    this.tenu = false;
    if (performance.now() - this.dernierGeste > 80) this.inertie.set(0, 0);
    this.inertie.clampLength(0, this.recul * 2.2);
  }

  /** `net` : sans amortissement, pour que le pays colle aux deux doigts d'un pincement. */
  zoomer(facteur: number, vers?: THREE.Vector3, net = false): void {
    this.rendre();
    if (this.vol) this.interrompre();
    const avant = this.reculVoulu;
    this.reculVoulu = THREE.MathUtils.clamp(avant * facteur, this.min, this.max);
    if (vers && (net || this.reculVoulu < avant)) {
      const k = 1 - this.reculVoulu / avant;
      this.voulu.x += (vers.x - this.voulu.x) * k;
      this.voulu.z += (vers.z - this.voulu.z) * k;
      this.borner();
    }
    if (net) {
      this.recul = this.reculVoulu;
      this.cible.x = this.voulu.x;
      this.cible.z = this.voulu.z;
    }
  }

  tourner(a: number): void {
    this.azimutVoulu = THREE.MathUtils.clamp(this.azimutVoulu + a, this.base - Math.PI, this.base + Math.PI);
  }

  /** redressement des dessins (combat vu de haut, en portrait) */
  dresse = 0;
  private base = 0;
  /** Orientation de repos (portrait : le champ se lit de bas en haut). */
  azimutBase(a: number): void {
    this.base = this.azimut = this.azimutVoulu = a;
  }

  redresser(): void {
    this.azimutVoulu = this.base;
  }

  secouer(force: number): void {
    this.secousse = Math.max(this.secousse, force);
  }

  /** Se penche sur ce qui vient de s'ouvrir, puis reprend sa hauteur : la vue du joueur n'a pas bougé. */
  pencher(duree: number): void {
    this.tenue = duree;
  }

  animer(dt: number, temps: number): void {
    if (this.plan) {
      this.serre = THREE.MathUtils.clamp(this.serre + (this.plan.reste > 0 ? dt / ALLER : -dt / RETOUR), 0, 1);
      this.plan.reste -= dt;
      if (this.plan.reste <= 0 && !this.serre) this.plan = null;
    }
    this.tenue -= dt;
    const penche = this.tenue > 0 ? THREE.MathUtils.clamp(1 - 9 / this.recul, 0, 0.3) : 0;
    this.approche += (penche - this.approche) * (1 - Math.exp(-dt * (penche ? 7 : 3.2)));
    const a = 1 - Math.exp(-dt * 9);
    let px = 0;
    let pz = 0;
    if (this.touches.has('g')) px -= 1;
    if (this.touches.has('d')) px += 1;
    if (this.touches.has('h')) pz -= 1;
    if (this.touches.has('b')) pz += 1;
    if (px || pz) {
      this.interrompre();
      const v = this.recul * 0.95 * dt;
      const c = Math.cos(this.azimut);
      const s = Math.sin(this.azimut);
      this.voulu.x += (px * c + pz * s) * v;
      this.voulu.z += (pz * c - px * s) * v;
      this.borner();
    }
    if (this.vol) {
      const v = this.vol;
      v.t = Math.min(1, v.t + dt / v.duree);
      const k = v.t * v.t * v.t * (v.t * (v.t * 6 - 15) + 10);
      const d = Math.hypot(v.vers.x - v.de.x, v.vers.z - v.de.z);
      this.voulu.set(v.de.x + (v.vers.x - v.de.x) * k, 0, v.de.z + (v.vers.z - v.de.z) * k);
      this.borner();
      this.cible.x = this.voulu.x;
      this.cible.z = this.voulu.z;
      this.recul = this.reculVoulu = v.r0 + (v.r1 - v.r0) * k + Math.sin(Math.PI * v.t) * Math.min(16, d * 0.22);
      if (v.t >= 1) {
        this.vol = null;
        this.reculVoulu = v.r1;
        v.fin();
      }
    } else if (this.suivi) {
      const p = this.suivi();
      this.voulu.set(p.x, 0, p.z);
      this.borner();
      const f = 1 - Math.exp(-dt * 3.5);
      this.cible.x += (this.voulu.x - this.cible.x) * f;
      this.cible.z += (this.voulu.z - this.cible.z) * f;
    } else {
      if (!this.tenu && this.inertie.lengthSq() > 1e-3) {
        this.voulu.x += this.inertie.x * dt;
        this.voulu.z += this.inertie.y * dt;
        this.inertie.multiplyScalar(Math.exp(-dt * 5));
        this.borner();
      }
      this.cible.x += (this.voulu.x - this.cible.x) * a;
      this.cible.z += (this.voulu.z - this.cible.z) * a;
    }
    this.recul += (this.reculVoulu - this.recul) * a;
    this.azimut += (this.azimutVoulu - this.azimut) * a;
    const y = this.sol(this.cible.x, this.cible.z);
    this.cible.y += (y - this.cible.y) * (1 - Math.exp(-dt * 3));
    this.poser(temps);
    this.secousse *= Math.exp(-dt * 6);
  }

  poser(temps = 0): void {
    const k = THREE.MathUtils.clamp((this.recul - this.min) / (this.max - this.min), 0, 1);
    const s = this.approchee;
    const { lerp } = THREE.MathUtils;
    const p = lerp(this.incl[0] + (this.incl[1] - this.incl[0]) * Math.pow(k, 0.55), this.plan?.incl ?? 0, s);
    vue.azimut = this.azimut;
    vue.dresse = this.dresse;
    const c = this.camera;
    const r = this.distance * (1 - this.approche);
    const h = Math.cos(p) * r;
    const [x, y, z] = [lerp(this.cible.x, this.plan?.x ?? 0, s), this.cible.y, lerp(this.cible.z, this.plan?.z ?? 0, s)];
    c.position.set(x + Math.sin(this.azimut) * h, y + Math.sin(p) * r, z + Math.cos(this.azimut) * h);
    /* jamais dans la montagne */
    c.position.y = Math.max(c.position.y, this.sol(c.position.x, c.position.z) + lerp(this.plancher, 0.8, s));
    c.lookAt(x, y + 0.4, z);
    if (this.secousse > 0.002) {
      c.position.x += Math.sin(temps * 61) * this.secousse;
      c.position.y += Math.sin(temps * 73 + 1) * this.secousse;
    }
  }
}

export interface Gestes {
  clic(x: number, y: number, bouton: number, doigt: boolean): void;
  /** le doigt s'est posé et n'a plus bougé ; `false` : rien à en dire, il peut encore saisir ou cliquer */
  appuyer?(x: number, y: number): unknown;
  survol(x: number, y: number): void;
  quitter(): void;
  /** ce qu'on saisit pour le traîner, au lieu de promener la vue : vrai si quelque chose s'y prend */
  saisir?(x: number, y: number, doigt: boolean): boolean;
  trainer?(x: number, y: number): void;
  /** `false` : le geste s'est interrompu, tout revient à sa place */
  lacher?(pose: boolean): void;
}

/** Torsion des deux doigts (en radians) sous laquelle un pincement n'est qu'un zoom. */
const TORSION = 0.2;
/** Combien de temps un doigt reste posé avant de demander « qu'est-ce que c'est ? » (ms). */
const PATIENCE = 420;

/**
 * Branche souris, pavé tactile, doigts et clavier sur la caméra ; rend la fonction de débranchement.
 * `lettres` : ZQSD promène aussi la vue. Jamais en combat, où ces touches donnent des ordres.
 */
export function brancherGestes(el: HTMLElement, cam: CameraStrategie, au: (x: number, y: number) => THREE.Vector3 | null, g: Gestes, actif: () => boolean, lettres = false): () => void {
  const pts = new Map<number, { x: number; y: number }>();
  let depart: { x: number; y: number; b: number; t: number } | null = null;
  let glisse = false;
  let prise: THREE.Vector3 | null = null;
  let ecart = 0;
  let angle = 0;
  /* on ne tourne le pays que si les deux doigts le demandent franchement */
  let torsion = 0;
  let milieu: THREE.Vector3 | null = null;
  let porte = false;
  let patience = 0;
  const rendre = (pose: boolean): void => {
    if (porte) g.lacher?.(pose);
    porte = false;
  };
  const centre = (): { x: number; y: number } => {
    const [a, b] = [...pts.values()];
    return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
  };
  const plan = (x: number, y: number): THREE.Vector3 | null => {
    const r = el.getBoundingClientRect();
    const v = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(cam.camera).sub(cam.camera.position).normalize();
    if (v.y > -0.02) return null;
    return cam.camera.position.clone().addScaledVector(v, (cam.cible.y - cam.camera.position.y) / v.y);
  };
  const bas = (e: PointerEvent): void => {
    if (!actif()) return;
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cam.tenir();
    if (pts.size === 1) {
      depart = { x: e.clientX, y: e.clientY, b: e.button, t: performance.now() };
      glisse = false;
      prise = plan(e.clientX, e.clientY);
      if (g.appuyer && e.pointerType !== 'mouse')
        patience = window.setTimeout(() => {
          if (glisse || pts.size !== 1 || !depart) return;
          /* le doigt qui se relève ensuite ne clique plus */
          if (g.appuyer!(depart.x, depart.y) !== false) glisse = true;
        }, PATIENCE);
    } else {
      clearTimeout(patience);
      rendre(false);
      glisse = true;
      const [a, b] = [...pts.values()];
      ecart = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      angle = Math.atan2(b!.y - a!.y, b!.x - a!.x);
      torsion = 0;
      const m = centre();
      milieu = plan(m.x, m.y);
    }
  };
  const bouge = (e: PointerEvent): void => {
    if (!actif()) return;
    const p = pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') g.survol(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const an = Math.atan2(b!.y - a!.y, b!.x - a!.x);
      if (ecart > 0 && d > 0) cam.zoomer(ecart / d, undefined, true);
      let da = an - angle;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      torsion += da;
      if (Math.abs(torsion) > TORSION) cam.tourner(da);
      ecart = d;
      angle = an;
      /* le point pris entre les doigts reste entre les doigts */
      cam.poser();
      cam.camera.updateMatrixWorld();
      const m = centre();
      const q = plan(m.x, m.y);
      if (q && milieu) {
        cam.glisser(milieu.x - q.x, milieu.z - q.z);
        cam.poser();
        cam.camera.updateMatrixWorld();
      }
      milieu = plan(m.x, m.y);
      return;
    }
    if (!depart) return;
    if (!glisse && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > (e.pointerType === 'mouse' ? 5 : 11)) {
      glisse = true;
      porte = depart.b === 0 && (g.saisir?.(depart.x, depart.y, e.pointerType !== 'mouse') ?? false);
      prise = plan(e.clientX, e.clientY);
      el.style.cursor = 'grabbing';
    }
    if (!glisse) return;
    if (porte) return g.trainer?.(e.clientX, e.clientY);
    if (depart.b === 2 || depart.b === 1) cam.tourner(-dx * 0.006);
    else {
      const q = plan(e.clientX, e.clientY);
      if (q && prise) {
        cam.glisser(prise.x - q.x, prise.z - q.z);
        cam.poser();
        cam.camera.updateMatrixWorld();
        prise = plan(e.clientX, e.clientY);
      }
    }
  };
  const haut = (e: PointerEvent): void => {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(patience);
    el.style.cursor = '';
    rendre(true);
    if (pts.size === 0) cam.lacher();
    if (pts.size === 0 && depart) {
      if (!glisse) g.clic(e.clientX, e.clientY, depart.b, e.pointerType !== 'mouse');
      depart = null;
    } else if (pts.size === 1) {
      const q = [...pts.values()][0]!;
      prise = plan(q.x, q.y);
      depart = { x: q.x, y: q.y, b: 0, t: performance.now() };
      glisse = true;
    }
  };
  /** Le système reprend la main (geste de bord, appel) : ce n'est ni un clic, ni un élan. */
  const annule = (e: PointerEvent): void => {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(patience);
    el.style.cursor = '';
    rendre(false);
    depart = null;
    glisse = true;
    if (pts.size === 0) {
      cam.tenir();
      cam.lacher();
    }
  };
  /*
   * Souris et pavé tactile parlent tous deux par « wheel ». Deux doigts qui glissent promènent la
   * carte, un pincement (ctrlKey, posé par le navigateur) zoome, une vraie molette zoome cran par
   * cran. Une molette se reconnaît à ses crans entiers ; un geste commencé au pavé y reste.
   */
  let pave = 0;
  const roue = (e: WheelEvent): void => {
    if (e.ctrlKey) e.preventDefault();
    if (!actif()) return;
    e.preventDefault();
    if (e.ctrlKey) return cam.zoomer(Math.exp(Math.max(-40, Math.min(40, e.deltaY)) * 0.011), au(e.clientX, e.clientY) ?? undefined);
    const crans = (e as unknown as { wheelDeltaY?: number }).wheelDeltaY ?? 0;
    const suite = e.timeStamp - pave < 220;
    const molette = e.deltaMode !== 0 || (!suite && e.deltaX === 0 && Math.abs(crans) >= 120 && crans % 120 === 0);
    if (molette) return cam.zoomer(Math.exp(Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 22 : e.deltaY)) * 0.0032), au(e.clientX, e.clientY) ?? undefined);
    pave = e.timeStamp;
    const r = el.getBoundingClientRect();
    const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
    const a = plan(cx, cy);
    const b = plan(cx + e.deltaX, cy + e.deltaY);
    if (a && b) cam.glisser(b.x - a.x, b.z - a.z);
  };
  /* Safari sur Mac annonce ses pincements autrement ; au doigt, ce sont les pointeurs qui parlent. */
  let echelle = 1;
  const pincer = (e: Event): void => {
    e.preventDefault();
    const s = (e as unknown as { scale: number }).scale || 1;
    if (e.type === 'gesturestart' || pts.size || !actif()) echelle = s;
    else {
      cam.zoomer(echelle / s, undefined, true);
      echelle = s;
    }
  };
  const FLECHES: Record<string, string> = { ArrowLeft: 'g', ArrowRight: 'd', ArrowUp: 'h', ArrowDown: 'b', ...(lettres ? { KeyA: 'g', KeyD: 'd', KeyW: 'h', KeyS: 'b' } : {}) };
  const enfonce = (e: KeyboardEvent): void => {
    if (!actif() || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest?.('input,textarea,select,[role=dialog]')) return;
    const f = FLECHES[e.code];
    if (f) cam.touches.add(f);
  };
  const relache = (e: KeyboardEvent): void => {
    const f = FLECHES[e.code];
    if (f) cam.touches.delete(f);
  };
  const vide = (): void => cam.touches.clear();
  const menu = (e: Event): void => e.preventDefault();
  /* un doigt qui se lève « quitte » aussi l'écran : sans ce tri, la visée d'un combat s'effaçait avant le second toucher */
  const parti = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') g.quitter();
  };
  el.addEventListener('pointerdown', bas);
  el.addEventListener('pointermove', bouge);
  el.addEventListener('pointerup', haut);
  el.addEventListener('pointercancel', annule);
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(t, pincer);
  el.addEventListener('pointerleave', parti);
  el.addEventListener('wheel', roue, { passive: false });
  el.addEventListener('contextmenu', menu);
  addEventListener('keydown', enfonce);
  addEventListener('keyup', relache);
  addEventListener('blur', vide);
  return () => {
    el.removeEventListener('pointerdown', bas);
    el.removeEventListener('pointermove', bouge);
    el.removeEventListener('pointerup', haut);
    el.removeEventListener('pointercancel', annule);
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.removeEventListener(t, pincer);
    el.removeEventListener('pointerleave', parti);
    el.removeEventListener('wheel', roue);
    el.removeEventListener('contextmenu', menu);
    removeEventListener('keydown', enfonce);
    removeEventListener('keyup', relache);
    removeEventListener('blur', vide);
  };
}
