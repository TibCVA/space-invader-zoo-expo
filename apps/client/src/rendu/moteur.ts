/** Le moteur : un seul canevas, une scène active à la fois, une cadence tenue. */
import * as THREE from 'three';
import { communs, vue } from './communs.js';
import { Finesse } from './finesse.js';
import { lisserOmbres } from './ombres.js';
import { PostTraitement, type Etalonnage } from './post.js';
import { QUALITES, estTactile, qualiteAutomatique, qualiteChoisie, nomCarteGraphique, retenirTropLourd, type Qualite } from './qualite.js';

export interface Tableau {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** simple décor derrière un menu : on l'arrête si la machine peine */
  readonly flanerie?: boolean;
  /** quelqu'un marche ou frappe : son ombre se refait à chaque image */
  readonly mouvement?: boolean;
  /** avance d'une image ; `dt` en secondes, borné */
  animer(dt: number, temps: number): void;
  taille?(l: number, h: number): void;
  /** une répétition commence, ou finit : on sort, puis on range, ce que la scène ne montrera que plus tard ; rend ce qui se dessine même hors du champ */
  repeter?(debut: boolean): readonly THREE.Object3D[];
  activer?(post: PostTraitement): void;
  liberer(): void;
}

export class Moteur {
  readonly rendu: THREE.WebGLRenderer;
  qualite: Qualite;
  post: PostTraitement;
  /** les teintes de l'image avant que la carte n'y mette celles d'un pays */
  private readonly teintes: Pick<Etalonnage, 'ombres' | 'lumieres'>;
  readonly carteGraphique: string;
  tableau: Tableau | null = null;
  ips = 60;
  private finesse = new Finesse();
  /** téléphone mis au niveau haut sans que le joueur l'ait demandé : s'il peine, il en redescend */
  private aLEssai: boolean;
  temps = 0;
  private dernier = 0;
  private cumul = 0;
  private images = 0;
  private boucleId = 0;
  private l = 0;
  private h = 0;
  private fondu: { de: number; vers: number; t: number; duree: number; fin: () => void } | null = null;

  constructor(readonly canevas: HTMLCanvasElement) {
    lisserOmbres();
    this.rendu = new THREE.WebGLRenderer({ canvas: canevas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    const gl = this.rendu.getContext() as WebGL2RenderingContext;
    this.carteGraphique = nomCarteGraphique(gl);
    const choix = qualiteChoisie();
    this.qualite = QUALITES[choix ?? qualiteAutomatique(gl)];
    this.aLEssai = !choix && this.qualite.nom === 'haut' && estTactile();
    this.rendu.shadowMap.enabled = true;
    this.rendu.shadowMap.type = THREE.PCFShadowMap;
    this.rendu.toneMapping = THREE.NoToneMapping;
    this.rendu.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.rendu.info.autoReset = false;
    vue.fondue = this.qualite.msaa > 0;
    this.post = new PostTraitement(this.rendu, this.qualite);
    const { ombres, lumieres } = this.post.etalonnage;
    this.teintes = { ombres, lumieres };
    this.redimensionner();
    addEventListener('resize', this.redimensionner);
    canevas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      /* perdu sous les yeux du joueur : la mémoire a manqué. En arrière-plan, iOS le fait à tout le monde. */
      if (this.aLEssai && !document.hidden) retenirTropLourd();
    });
    canevas.addEventListener('webglcontextrestored', () => location.reload());
    document.addEventListener('visibilitychange', () => {
      this.dernier = 0;
    });
  }

  readonly redimensionner = (): void => {
    const l = Math.max(1, this.canevas.clientWidth || innerWidth);
    const h = Math.max(1, this.canevas.clientHeight || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, this.qualite.dpr) * this.finesse.echelle;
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
    this.treve = 1;
    Object.assign(this.post.etalonnage, this.teintes);
    t.activer?.(this.post);
    const l = this.canevas.clientWidth || innerWidth;
    const h = this.canevas.clientHeight || innerHeight;
    t.camera.aspect = l / h;
    t.camera.updateProjectionMatrix();
    t.taille?.(l, h);
  }

  /** Plus rien à dessiner derrière un rideau opaque : la machine se repose, ou se donne à la scène qui se prépare. */
  reposer(): void {
    /* sans tableau, un voile en cours ne finirait jamais, et l'on attend sa fin */
    if (this.fondu) void this.voiler(this.fondu.vers, 0);
    this.tableau = null;
  }

  /**
   * Répète une scène hors de vue : ses programmes se compilent, ses images montent sur la carte graphique,
   * et rien n'en paraît. Quand on la montrera, elle sera prête. `utile` : la réponse intéresse-t-elle encore ?
   */
  async appreter(t: Tableau, utile: () => boolean = () => true): Promise<void> {
    this.entrevoir(t, () => this.rendu.compile(t.scene, t.camera));
    /* la compilation se fait à côté : on attend qu'elle finisse, sans rien bloquer */
    const limite = performance.now() + 5000;
    const prets = (): boolean => (this.rendu.info.programs ?? []).every((p) => (p as unknown as { isReady(): boolean }).isReady());
    do await new Promise((r) => setTimeout(r, 30));
    while (utile() && !prets() && performance.now() < limite);
    if (utile()) this.entrevoir(t, () => this.post.repeter(t.scene, t.camera));
  }

  /** Le temps d'un geste, la scène est en place, entière ; puis celle du joueur revient. */
  private entrevoir(t: Tableau, geste: () => void): void {
    const avant = this.tableau;
    const etalonnage = { ...this.post.etalonnage };
    const caches: THREE.Object3D[] = [];
    this.montrer(t);
    t.animer(0, this.temps);
    for (const g of t.repeter?.(true) ?? [])
      g.traverse((o) => {
        if (o.frustumCulled) caches.push(o);
        o.frustumCulled = false;
      });
    try {
      geste();
      this.garder();
    } finally {
      for (const o of caches) o.frustumCulled = true;
      t.repeter?.(false);
      Object.assign(this.post.etalonnage, etalonnage);
      this.tableau = null;
      if (avant) this.montrer(avant);
      this.dernier = 0;
    }
  }

  private readonly gardes = new WeakSet<object>();
  private readonly textes = new Set<string>();
  private vus = 0;
  /**
   * Three détruit un programme de dessin avec la dernière matière qui s'en sert : chaque bataille, chaque
   * entrée en cité recompilait donc les siens. On en retient un usage de plus, et la première matière de
   * chaque texte écrit à la main, qui lui donne son numéro : ce qui a servi une fois resservira.
   */
  private garder(): void {
    const l = this.rendu.info.programs ?? [];
    if (l.length === this.vus) return;
    this.vus = l.length;
    for (const p of l as unknown as { usedTimes: number }[]) {
      if (this.gardes.has(p)) continue;
      this.gardes.add(p);
      p.usedTimes++;
    }
    this.tableau?.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (!m?.isShaderMaterial) return;
      const texte = m.vertexShader + m.fragmentShader;
      if (this.textes.has(texte)) return;
      this.textes.add(texte);
      m.dispose = () => undefined;
    });
  }

  /** Voile l'image (0 = clair, 1 = voilé) en `duree` secondes. */
  voiler(vers: number, duree = 0.35): Promise<void> {
    this.fondu?.fin();
    this.fondu = null;
    if (!this.tableau || !duree) {
      this.post.etalonnage.voile = vers;
      return Promise.resolve();
    }
    return new Promise((fin) => {
      this.fondu = { de: this.post.etalonnage.voile, vers, t: 0, duree, fin };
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

  /** Un grand tableau recouvre tout : rien ne bouge ni ne se dessine dessous. */
  couvert = false;

  image(dt: number, brut = dt): void {
    const t = this.tableau;
    if (!t || this.couvert) return;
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
    /* sur téléphone et petite carte graphique, quand rien ne marche, les ombres se refont une image sur deux : l'œil n'y voit rien, la moitié du travail part */
    this.rendu.shadowMap.autoUpdate = this.qualite.ombres > 1536 || t.mouvement || this.finesse.plafond < 45 || (this.ombre = !this.ombre);
    this.rendu.info.reset();
    this.post.rendre(t.scene, t.camera, this.temps);
    this.garder();
  }

  /** Le décor du menu, arrêté sur sa dernière image parce que la machine peinait : le menu, lui, répond. */
  private fige: Tableau | null = null;
  private peine = 0;
  private acoup = false;
  /** secondes pendant lesquelles une scène qui vient de paraître n'est pas jugée */
  private treve = 0;

  /** Résolution dynamique : voir `Finesse`. */
  private mesurer(brut: number): void {
    /* un à-coup isolé (une scène qu'on charge) ne dit rien ; deux de suite, si */
    const isole = brut > 0.15 && !this.acoup;
    this.acoup = brut > 0.15;
    this.treve -= brut;
    if (isole || this.treve > 0) return;
    this.cumul += brut;
    this.images++;
    if (this.cumul < 1) return;
    this.ips = this.images / this.cumul;
    this.cumul = 0;
    this.images = 0;
    this.peine = this.ips < 8 ? this.peine + 1 : 0;
    if (this.peine >= 2 && this.tableau?.flanerie) this.fige = this.tableau;
    if (this.qualite.nom === 'eco') return;
    if (this.finesse.juger(this.ips)) this.redimensionner();
    if (this.aLEssai && this.finesse.essouffle) this.redescendre();
  }

  /** Du niveau haut au moyen, sans relancer : les effets d'image changent tout de suite, les scènes à venir seront plus légères. */
  private redescendre(): void {
    this.aLEssai = false;
    /* 30 images par seconde pile : la batterie s'économise, la puce n'y est pour rien ; on réessaiera une autre fois */
    if (Math.abs(this.finesse.plafond - 30) > 2) retenirTropLourd();
    this.qualite = QUALITES.moyen;
    this.finesse = new Finesse();
    const { etalonnage } = this.post;
    this.post.liberer();
    vue.fondue = this.qualite.msaa > 0;
    this.post = new PostTraitement(this.rendu, this.qualite);
    Object.assign(this.post.etalonnage, etalonnage);
    this.redimensionner();
  }
}
