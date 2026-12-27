/** Le moteur : un seul canevas, une scène active à la fois, une cadence tenue. */
import * as THREE from 'three';
import { communs } from './communs.js';
import { PostTraitement } from './post.js';
import { QUALITES, qualiteAutomatique, qualiteChoisie, nomCarteGraphique, type Qualite } from './qualite.js';

export interface Tableau {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** simple décor derrière un menu : on l'arrête si la machine peine */
  readonly flanerie?: boolean;
  /** avance d'une image ; `dt` en secondes, borné */
  animer(dt: number, temps: number): void;
  taille?(l: number, h: number): void;
  activer?(post: PostTraitement): void;
  liberer(): void;
}

export class Moteur {
  readonly rendu: THREE.WebGLRenderer;
  readonly qualite: Qualite;
  readonly post: PostTraitement;
  readonly carteGraphique: string;
  tableau: Tableau | null = null;
  ips = 60;
  /** facteur de résolution dynamique */
  echelle = 1;
  temps = 0;
  private dernier = 0;
  private cumul = 0;
  private images = 0;
  private stable = 0;
  private boucleId = 0;
  private l = 0;
  private h = 0;
  private fondu: { de: number; vers: number; t: number; duree: number; fin: () => void } | null = null;

  constructor(readonly canevas: HTMLCanvasElement) {
    this.rendu = new THREE.WebGLRenderer({ canvas: canevas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    const gl = this.rendu.getContext() as WebGL2RenderingContext;
    this.carteGraphique = nomCarteGraphique(gl);
    this.qualite = QUALITES[qualiteChoisie() ?? qualiteAutomatique(gl)];
    this.rendu.shadowMap.enabled = true;
    this.rendu.shadowMap.type = THREE.PCFShadowMap;
    this.rendu.toneMapping = THREE.NoToneMapping;
    this.rendu.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.rendu.info.autoReset = false;
    this.post = new PostTraitement(this.rendu, this.qualite);
    this.redimensionner();
    addEventListener('resize', this.redimensionner);
    canevas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canevas.addEventListener('webglcontextrestored', () => location.reload());
    document.addEventListener('visibilitychange', () => {
      this.dernier = 0;
    });
  }

  readonly redimensionner = (): void => {
    const l = Math.max(1, this.canevas.clientWidth || innerWidth);
    const h = Math.max(1, this.canevas.clientHeight || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, this.qualite.dpr) * this.echelle;
    /* plafond absolu : au-delà de ~3,2 Mpx le post-traitement coûte plus qu'il ne montre */
    const k = Math.min(1, Math.sqrt(3.6e6 / (l * h * dpr * dpr)));
    this.l = Math.round(l * dpr * k);
    this.h = Math.round(h * dpr * k);
    this.rendu.setPixelRatio(1);
    this.rendu.setSize(this.l, this.h, false);
    this.post.taille(this.l, this.h);
    this.fige = null;
    if (this.tableau) {
      this.tableau.camera.aspect = l / h;
      this.tableau.camera.updateProjectionMatrix();
      this.tableau.taille?.(l, h);
    }
  };

  montrer(t: Tableau): void {
    this.tableau = t;
    t.activer?.(this.post);
    const l = this.canevas.clientWidth || innerWidth;
    const h = this.canevas.clientHeight || innerHeight;
    t.camera.aspect = l / h;
    t.camera.updateProjectionMatrix();
    t.taille?.(l, h);
  }

  /** Voile l'image (0 = clair, 1 = voilé) en `duree` secondes. */
  voiler(vers: number, duree = 0.35): Promise<void> {
    return new Promise((fin) => {
      this.fondu?.fin();
      this.fondu = { de: this.post.etalonnage.voile, vers, t: 0, duree: Math.max(0.001, duree), fin };
    });
  }

  demarrer(): void {
    if (this.boucleId) return;
    const boucle = (ms: number): void => {
      this.boucleId = requestAnimationFrame(boucle);
      const brut = this.dernier ? (ms - this.dernier) / 1000 : 0.016;
      this.dernier = ms;
      this.image(Math.min(0.1, brut), brut);
    };
    this.boucleId = requestAnimationFrame(boucle);
  }

  arreter(): void {
    cancelAnimationFrame(this.boucleId);
    this.boucleId = 0;
  }

  /** Une image dessinée sur n : les vérifications automatiques, sans carte graphique, en ont besoin. */
  cadence = 1;
  private rang = 0;
  private ombre = false;

  image(dt: number, brut = dt): void {
    const t = this.tableau;
    if (!t) return;
    this.temps += dt;
    communs.uT.value = this.temps;
    if (this.fondu) {
      const f = this.fondu;
      f.t += dt;
      const k = Math.min(1, f.t / f.duree);
      this.post.etalonnage.voile = f.de + (f.vers - f.de) * k * k * (3 - 2 * k);
      if (k >= 1) {
        this.fondu = null;
        f.fin();
      }
    }
    if (this.fige === t && !this.fondu) return;
    t.animer(dt, this.temps);
    if (this.cadence > 1 && ++this.rang % this.cadence) return;
    /* mesurer d'abord : changer de résolution vide le canevas, il faut redessiner aussitôt */
    this.mesurer(brut);
    /* sur téléphone et petite carte graphique, les ombres se refont une image sur deux : l'œil n'y voit rien, la moitié du travail part */
    this.rendu.shadowMap.autoUpdate = this.qualite.ombres > 1536 || (this.ombre = !this.ombre);
    this.rendu.info.reset();
    this.post.rendre(t.scene, t.camera, this.temps);
  }

  /** Le décor du menu, arrêté sur sa dernière image parce que la machine peinait : le menu, lui, répond. */
  private fige: Tableau | null = null;
  private peine = 0;
  private acoup = false;

  /** Résolution dynamique : on baisse d'un cran si l'image peine, on remonte quand elle respire. */
  private mesurer(brut: number): void {
    /* un à-coup isolé (une scène qu'on charge) ne dit rien ; deux de suite, si */
    const isole = brut > 0.5 && !this.acoup;
    this.acoup = brut > 0.5;
    if (isole) return;
    this.cumul += brut;
    this.images++;
    if (this.cumul < 1) return;
    this.ips = this.images / this.cumul;
    this.cumul = 0;
    this.images = 0;
    this.peine = this.ips < 8 ? this.peine + 1 : 0;
    if (this.peine >= 2 && this.tableau?.flanerie) this.fige = this.tableau;
    if (this.qualite.nom === 'eco') return;
    if (this.ips < 48 && this.echelle > 0.6) {
      this.stable = 0;
      this.echelle = Math.max(0.6, this.echelle - 0.12);
      this.redimensionner();
    } else if (this.ips > 57 && this.echelle < 1) {
      if (++this.stable > 12) {
        this.stable = 0;
        this.echelle = Math.min(1, this.echelle + 0.1);
        this.redimensionner();
      }
    } else this.stable = 0;
  }
}
