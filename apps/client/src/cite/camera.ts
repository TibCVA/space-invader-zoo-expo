/**
 * La caméra des cités peintes. Elle garde l'axe du peintre et décentre son
 * objectif : au repos l'image est exacte, et chaque glissement ou approche
 * déplace vraiment l'œil, si bien que les plans coulissent les uns sur les autres.
 */
import * as THREE from 'three';
import { vue } from '../rendu/communs.js';

export const PLONGEE = 0.35;
export const CHAMP = 40;
const T = Math.tan((CHAMP * Math.PI) / 360);
export const OEIL = new THREE.Vector3(0, 40, 0);
export const AXE = new THREE.Vector3(0, -Math.sin(PLONGEE), -Math.cos(PLONGEE));
export const HAUT = new THREE.Vector3(0, Math.cos(PLONGEE), -Math.sin(PLONGEE));

/** Point du monde vu à `u, v` (0..1, v vers le haut) de la peinture, à la profondeur `z`. */
export function deplier(u: number, v: number, z: number, aspect: number, vers = new THREE.Vector3()): THREE.Vector3 {
  return vers.copy(OEIL).addScaledVector(AXE, z).addScaledVector(HAUT, (v * 2 - 1) * T * z).setX((u * 2 - 1) * T * aspect * z);
}

/** Taille dans le monde d'un pixel de peinture à la profondeur `z`. */
export const pixel = (z: number, h: number): number => (2 * T * z) / h;

const douce = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);

export class CameraDiorama {
  readonly camera = new THREE.PerspectiveCamera(CHAMP, 1, 0.5, 600);
  /** centre du cadre, en tangentes du peintre, et grossissement */
  x = 0;
  y = 0;
  s = 1;
  private vx = 0;
  private vy = 0;
  private vs = 1;
  readonly max = 2.6;
  private ex = 0;
  private ey = 0;
  private a = 16 / 9;
  private peinture = 16 / 9;
  private pivot = 28;
  /** ce qu'on peut voir sous la peinture, et au-dessus (son bord se prolonge en miroir), en part de sa hauteur */
  private dessous = 0;
  private dessus = 0;
  private h = 900;
  private vol: { x: number; y: number; s: number; x1: number; y1: number; s1: number; t: number; d: number } | null = null;

  constructor() {
    this.camera.position.copy(OEIL);
    this.camera.up.copy(HAUT);
    this.camera.lookAt(OEIL.clone().add(AXE));
  }

  regler(peinture: number, pivot: number, dessous = 0, dessus = 0): void {
    this.peinture = peinture;
    this.pivot = pivot;
    this.dessous = dessous;
    this.dessus = dessus;
  }

  cadre(a: number, h: number): void {
    this.a = a;
    this.h = h;
    this.borner();
  }

  /** demi-hauteur visible au grossissement 1 */
  private get base(): number {
    return Math.min(T, (this.peinture * T) / this.a) * 0.985;
  }
  /** champ vertical apparent, pour la taille des grains */
  get champ(): number {
    return (Math.atan(this.base / this.s) * 360) / Math.PI;
  }

  private borner(): void {
    const t = this.base / this.vs;
    const mx = Math.max(0, this.peinture * T - t * this.a);
    const my = Math.max(0, T - t);
    this.vx = THREE.MathUtils.clamp(this.vx, -mx, mx);
    this.vy = THREE.MathUtils.clamp(this.vy, -my - this.dessous * 2 * T, my + this.dessus * 2 * T);
  }

  /** `u, v` de la peinture vers tangentes */
  viser(u: number, v: number, s: number, duree = 0): void {
    this.vx = (u * 2 - 1) * T * this.peinture;
    this.vy = (v * 2 - 1) * T;
    this.vs = THREE.MathUtils.clamp(s, 1, this.max);
    this.borner();
    this.ex = this.ey = 0;
    if (duree > 0) this.vol = { x: this.x, y: this.y, s: this.s, x1: this.vx, y1: this.vy, s1: this.vs, t: 0, d: duree };
    else {
      this.vol = null;
      this.x = this.vx;
      this.y = this.vy;
      this.s = this.vs;
    }
  }

  glisser(dx: number, dy: number): void {
    this.vol = null;
    const k = (2 * this.base) / this.s / this.h;
    this.vx = this.x - dx * k;
    this.vy = this.y + dy * k;
    this.borner();
    this.ex = this.vx - this.x;
    this.ey = this.vy - this.y;
    this.x = this.vx;
    this.y = this.vy;
  }

  /** `nx, ny` : point de l'écran (−1..1) qui doit rester sous le doigt. */
  zoomer(f: number, nx = 0, ny = 0): void {
    this.vol = null;
    const avant = this.vs;
    this.vs = THREE.MathUtils.clamp(avant * f, 1, this.max);
    const d = this.base * (1 / avant - 1 / this.vs);
    this.vx += nx * this.a * d;
    this.vy += ny * d;
    this.borner();
  }

  animer(dt: number): void {
    if (this.vol) {
      const v = this.vol;
      v.t = Math.min(1, v.t + dt / v.d);
      const k = douce(v.t);
      this.x = v.x + (v.x1 - v.x) * k;
      this.y = v.y + (v.y1 - v.y) * k;
      this.s = v.s + (v.s1 - v.s) * k;
      if (v.t >= 1) this.vol = null;
    } else {
      if (Math.abs(this.ex) + Math.abs(this.ey) > 1e-5) {
        this.vx += this.ex;
        this.vy += this.ey;
        this.borner();
        const f = Math.exp(-dt * 7);
        this.ex *= f;
        this.ey *= f;
      }
      const a = 1 - Math.exp(-dt * 10);
      this.x += (this.vx - this.x) * a;
      this.y += (this.vy - this.y) * a;
      this.s += (this.vs - this.s) * a;
    }
    this.poser();
  }

  poser(): void {
    const c = this.camera;
    vue.azimut = vue.dresse = 0;
    const z = this.pivot;
    const q = 0.22 * (1 - 1 / this.s);
    const px = (this.x / (T * this.peinture)) * 1.5;
    const py = (this.y / T) * 0.5;
    /* l'œil : décalé dans son plan, avancé vers le sujet */
    const ox = px + q * this.x * z;
    const oy = py + q * this.y * z;
    c.position.copy(OEIL).addScaledVector(AXE, q * z).addScaledVector(HAUT, oy);
    c.position.x += ox;
    c.updateMatrixWorld();
    const d = z * (1 - q);
    const t = (this.base / this.s) / (1 - q);
    const cx = (this.x * z - ox) / d;
    const cy = (this.y * z - oy) / d;
    const n = c.near;
    c.projectionMatrix.makePerspective((cx - t * this.a) * n, (cx + t * this.a) * n, (cy + t) * n, (cy - t) * n, n, c.far, c.coordinateSystem);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
}

export interface Gestes {
  clic(x: number, y: number): void;
  survol(x: number, y: number): void;
  quitter(): void;
}

/** Souris et doigts : tirer, pincer, roue. */
export function brancher(el: HTMLElement, cam: CameraDiorama, g: Gestes, actif: () => boolean): () => void {
  const pts = new Map<number, { x: number; y: number }>();
  let depart: { x: number; y: number; id: number } | null = null;
  let glisse = false;
  let ecart = 0;
  const ndc = (x: number, y: number): [number, number] => {
    const r = el.getBoundingClientRect();
    return [((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2];
  };
  const bas = (e: PointerEvent): void => {
    if (!actif()) return;
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      depart = { x: e.clientX, y: e.clientY, id: e.pointerId };
      glisse = false;
    } else {
      glisse = true;
      const [a, b] = [...pts.values()];
      ecart = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  };
  const bouge = (e: PointerEvent): void => {
    if (!actif()) return;
    const p = pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') g.survol(e.clientX, e.clientY);
      return;
    }
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    p.x = e.clientX;
    p.y = e.clientY;
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (ecart > 0) cam.zoomer(d / ecart, ...ndc((a!.x + b!.x) / 2, (a!.y + b!.y) / 2));
      ecart = d;
      return;
    }
    if (!depart) return;
    if (!glisse && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > (e.pointerType === 'mouse' ? 5 : 11)) {
      glisse = true;
      el.style.cursor = 'grabbing';
      g.quitter();
    }
    if (glisse) cam.glisser(dx, dy);
  };
  const haut = (e: PointerEvent): void => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return;
    el.style.cursor = '';
    if (depart && !glisse && e.type === 'pointerup') g.clic(e.clientX, e.clientY);
    depart = null;
  };
  const roue = (e: WheelEvent): void => {
    if (!actif()) return;
    e.preventDefault();
    cam.zoomer(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 22 : e.deltaY)) * 0.0034), ...ndc(e.clientX, e.clientY));
  };
  const menu = (e: Event): void => e.preventDefault();
  const parti = (): void => g.quitter();
  const l: [string, (e: never) => void][] = [['pointerdown', bas], ['pointermove', bouge], ['pointerup', haut], ['pointercancel', haut], ['pointerleave', parti], ['contextmenu', menu]];
  for (const [n, f] of l) el.addEventListener(n, f as EventListener);
  el.addEventListener('wheel', roue, { passive: false });
  return () => {
    for (const [n, f] of l) el.removeEventListener(n, f as EventListener);
    el.removeEventListener('wheel', roue);
  };
}
