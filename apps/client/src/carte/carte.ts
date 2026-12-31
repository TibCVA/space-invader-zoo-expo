/**
 * La carte de la partie, un étage à la fois. Chaque étage a sa scène, faite comme une carte ordinaire (`etages.ts`) ;
 * celle du dessous ne se dresse que le jour où l'on y descend. Vu d'ici, une case est toujours celle du moteur : la
 * régie et les fiches n'ont pas à savoir à quel étage l'on est.
 */
import { etageDe, type EtatDuLieu, type GameState, type HeroUid, type MapCoord, type ObjectUid, type PlayerId, type TownUid, type WorldMap } from '@auvergne/engine';
import type * as THREE from 'three';
import type { Ambiance } from '../rendu/ambiance.js';
import type { Moteur } from '../rendu/moteur.js';
import { SceneAventure, type Cible, type EvenementsCarte, type Marche } from './aventure.js';
import { decaler, ligneDe, mondeDeLEtage, partieDeLEtage, type Etage } from './etages.js';

export interface EvenementsEtages extends EvenementsCarte {
  /** on a changé d'étage */
  etage?: (e: Etage) => void;
  /** un étage se dresse pour la première fois : où l'on en est, puis rien */
  creuser?: (e: Etage, k: number | null) => void;
}

/** Le temps de voir le tableau de la descente, même sur une machine rapide (ms). */
const PLONGEON = 2400;

export class Carte {
  evenements: EvenementsEtages = {};
  private readonly scenes: [SceneAventure?, SceneAventure?] = [];
  private g: GameState | null = null;
  private vu: PlayerId | null = null;
  /** où l'on a vu chaque héros pour la dernière fois : pendant qu'on raconte un tour, le moteur a de l'avance */
  private readonly places = new Map<HeroUid, MapCoord>();
  /** ce que la régie a demandé de montrer : l'autre étage le reprend à son compte */
  private montre: {
    choisi: HeroUid | null;
    chemin: Parameters<SceneAventure['montrerChemin']>;
    portee: number[] | null;
    guets: ReadonlySet<ObjectUid>;
    etats: ReadonlyMap<ObjectUid, EtatDuLieu>;
  } = { choisi: null, chemin: [null], portee: null, guets: new Set(), etats: new Map() };
  private heure = 0.2;
  private rangee = false;

  private constructor(
    private readonly moteur: Moteur,
    private readonly monde: WorldMap,
    public etage: Etage,
  ) {}

  /** `ou` : la première case que l'on regardera. */
  static async creer(moteur: Moteur, monde: WorldMap, avance: (k: number) => void, ou: MapCoord): Promise<Carte> {
    const c = new Carte(moteur, monde, etageDe(monde, ou));
    await c.dresser(c.etage, avance);
    return c;
  }

  private async dresser(e: Etage, avance: (k: number) => void): Promise<SceneAventure> {
    const s = await SceneAventure.creer(this.moteur, mondeDeLEtage(this.monde, e), avance);
    if (this.rangee) {
      s.liberer();
      throw new Error('La carte a été rangée entre-temps.');
    }
    const z = ligneDe(this.monde, e);
    const vraie = (q: Cible): Cible => ({ case: decaler(q.case, z), objet: q.objet && (this.g?.objects[q.objet.uid] ?? null), heros: q.heros && (this.g?.heroes[q.heros.uid] ?? null) });
    s.evenements = {
      clic: (q, b, ou) => this.evenements.clic?.(vraie(q), b, ou),
      survol: (q, x, y) => this.evenements.survol?.(q && vraie(q), x, y),
      pas: (h, t) => this.evenements.pas?.(h, t),
      bruit: (b) => this.evenements.bruit?.(b),
      touche: (o, en) => this.evenements.touche?.(o, en),
    };
    this.scenes[e] = s;
    return s;
  }

  /** L'étage que l'on regarde : c'est lui que le moteur de rendu met en scène. */
  get ici(): SceneAventure {
    return this.scenes[this.etage]!;
  }
  get aDeuxEtages(): boolean {
    return this.monde.dessous !== undefined;
  }
  /** Cette case est-elle à l'étage que l'on regarde ? */
  sousLesYeux(at: Pick<MapCoord, 'row'>): boolean {
    return etageDe(this.monde, at) === this.etage;
  }
  /** Une case du moteur, sur la scène de cet étage. */
  local<C extends MapCoord>(c: C, e = this.etage): C {
    return decaler(c, -ligneDe(this.monde, e));
  }

  /* ───────────────── D'un étage à l'autre ───────────────── */

  private passage: Promise<unknown> = Promise.resolve();
  /** Change d'étage, et se pose sur `vers`. Un seul passage à la fois ; `false` : l'étage n'a pas pu se dresser. */
  aller(e: Etage, vers?: MapCoord, etat = this.g): Promise<boolean> {
    const p = this.passage.then(() => this.changer(e, vers, etat));
    this.passage = p.catch(() => false);
    return p;
  }

  private async changer(e: Etage, vers: MapCoord | undefined, etat: GameState | null): Promise<boolean> {
    if (e === this.etage || this.rangee || !this.aDeuxEtages) return !this.rangee;
    const avant = this.ici;
    const enScene = this.moteur.tableau === avant;
    const neuf = !this.scenes[e];
    if (enScene) await this.moteur.voiler(1, 0.32);
    try {
      if (neuf) {
        const debut = performance.now();
        this.evenements.creuser?.(e, 0.03);
        /* le tableau de la descente se peint avant que la machine ne soit prise tout entière */
        await new Promise((r) => setTimeout(r, 60));
        if (enScene && this.moteur.tableau === avant) this.moteur.reposer();
        await this.dresser(e, (k) => this.evenements.creuser?.(e, k * 0.9));
        this.regler(e, vers, etat);
        await (await import('../rendu/modeles.js')).modelesPrets(5000);
        await this.moteur.appreter(this.scenes[e]!);
        this.evenements.creuser?.(e, 1);
        await new Promise((r) => setTimeout(r, Math.max(0, PLONGEON - (performance.now() - debut))));
      } else this.regler(e, vers, etat);
      if (this.rangee) return false;
      avant.acheverLesMarches();
      this.etage = e;
      /* on a pu partir ailleurs (une bataille, une cité) pendant que l'étage se dressait */
      if (enScene && (this.moteur.tableau === avant || this.moteur.tableau === null)) this.moteur.montrer(this.ici);
      this.evenements.etage?.(e);
      return true;
    } catch (x) {
      if (this.rangee) return false;
      if (enScene && this.moteur.tableau === null) this.moteur.montrer(avant);
      throw x;
    } finally {
      if (neuf) this.evenements.creuser?.(e, null);
      if (enScene && !this.rangee) void this.moteur.voiler(0, 0.5);
    }
  }

  /** Met une scène à jour de tout ce qu'elle a manqué. */
  private regler(e: Etage, vers: MapCoord | undefined, etat: GameState | null): void {
    const s = this.scenes[e]!;
    const { choisi, chemin, portee, guets, etats } = this.montre;
    if (etat && this.vu) s.synchroniser(partieDeLEtage(etat, this.monde, e), this.vu, true);
    s.reglerHeure(this.heure, true);
    s.choisir(choisi);
    s.montrerGuets(guets);
    s.montrerEtats(etats);
    this.tracer(s, e, chemin);
    this.border(s, e, portee);
    const ou = vers && this.local(vers, e);
    if (ou) s.cam.placer(ou.col + 0.5, ou.row + 0.5, this.ici.cam.recul);
  }

  /* ───────────────── Le regard ───────────────── */

  /** Ce que vise la caméra, en cases du moteur. */
  get regard(): { x: number; z: number } {
    const { x, z } = this.ici.cam.cible;
    return { x, z: z + ligneDe(this.monde, this.etage) };
  }
  get recul(): number {
    return this.ici.cam.recul;
  }
  /** Pose la caméra à cet endroit de l'étage que l'on regarde. */
  placer(x: number, z: number, recul?: number): void {
    this.ici.cam.placer(x, z - ligneDe(this.monde, this.etage), recul);
  }
  /** Y va en volant ; à l'autre étage, on y passe d'abord. */
  async voler(x: number, z: number, recul?: number, duree?: number): Promise<void> {
    const at = { col: Math.floor(x), row: Math.floor(z) };
    if (!this.sousLesYeux(at) && !(await this.aller(etageDe(this.monde, at), at).catch(() => false))) return;
    await this.ici.cam.voler(x, z - ligneDe(this.monde, this.etage), recul, duree);
  }
  /** La caméra est-elle déjà sur cette case, ou en chemin vers elle ? */
  tient(at: MapCoord): boolean {
    const c = this.local(at);
    return this.sousLesYeux(at) && this.ici.cam.tient(c.col + 0.5, c.row + 0.5);
  }
  interrompre(): void {
    this.ici.cam.interrompre();
  }
  get cam(): SceneAventure['cam'] {
    return this.ici.cam;
  }
  get ambiance(): Ambiance {
    return this.ici.ambiance;
  }
  get miniParchemin(): HTMLCanvasElement {
    return this.ici.miniParchemin;
  }
  /** Où se dessine cette case, dans la scène que l'on regarde. */
  point(c: MapCoord): THREE.Vector3 {
    return this.ici.point(this.local(c));
  }
  ecran(p: THREE.Vector3): { x: number; y: number } | null {
    return this.ici.ecran(p);
  }
  enVue(): ReturnType<SceneAventure['enVue']> {
    return this.ici.enVue();
  }
  degager(at: MapCoord, sous: DOMRect): void {
    if (this.sousLesYeux(at)) this.ici.degager(this.local(at), sous);
  }

  /* ───────────────── La partie ───────────────── */

  synchroniser(g: GameState, vu: PlayerId, immediat = false): void {
    this.g = g;
    this.vu = vu;
    this.places.clear();
    for (const h of Object.values(g.heroes)) this.places.set(h.uid, h.at);
    this.ici.synchroniser(partieDeLEtage(g, this.monde, this.etage), vu, immediat);
  }

  /** `centrer` : on va le voir, même à l'autre étage. */
  choisir(uid: HeroUid | null, centrer = false): void {
    this.montre.choisi = uid;
    const at = uid && centrer ? this.places.get(uid) : null;
    if (!at || this.sousLesYeux(at)) return this.ici.choisir(uid, centrer);
    this.ici.choisir(uid);
    void this.aller(etageDe(this.monde, at), at).catch(() => undefined);
  }

  /** Des pas que personne n'a vus : le pion est déjà au bout. */
  deplacer(uid: HeroUid, c: MapCoord): void {
    this.places.set(uid, c);
    if (this.sousLesYeux(c)) this.ici.deplacer(uid, this.local(c));
    else void this.ici.engloutir(uid);
  }

  /** Fait marcher un héros sous nos yeux ; celui qu'on suit nous emmène à l'autre étage. */
  async marcher(uid: HeroUid, chemin: readonly MapCoord[], o: Marche = { suivre: true }): Promise<void> {
    const fin = chemin.at(-1);
    if (!fin) return;
    const depuis = this.places.get(uid) ?? fin;
    const [de, a] = [etageDe(this.monde, depuis), etageDe(this.monde, fin)];
    if (o.suivre && de !== this.etage) {
      /* on regardait ailleurs : on le rejoint d'abord là où il était */
      if (!(await this.aller(de, depuis).catch(() => false))) return;
      this.ici.deplacer(uid, this.local(depuis));
    }
    this.places.set(uid, fin);
    if (de === a) {
      if (a !== this.etage) return;
      const { apres } = o;
      return this.ici.marcher(uid, chemin.map((c) => this.local(c)), apres ? { ...o, apres: partieDeLEtage(apres, this.monde, a) } : o);
    }
    if (de === this.etage) await this.ici.engloutir(uid);
    if (!o.suivre || !(await this.aller(a, fin, o.apres ?? this.g).catch(() => false))) return;
    await this.ici.surgir(uid);
  }

  saluer(uid: ObjectUid): void {
    this.ici.saluer(uid);
  }
  /** On fond sur la porte d'une cité ; si elle est à l'autre étage, on n'y est pas encore. */
  plonger(uid: TownUid): Promise<void> {
    return this.ici.plonger(uid);
  }

  set magie(teinte: number | null) {
    this.ici.magie = teinte;
  }
  incanter(uid: HeroUid, couleur: number, cible?: MapCoord): void {
    this.ici.incanter(uid, couleur, cible && this.sousLesYeux(cible) ? this.local(cible) : undefined);
  }

  acheverLesMarches(): void {
    this.ici.acheverLesMarches();
  }
  presserLePas(): void {
    this.ici.presserLePas();
  }
  get enChute(): boolean {
    return this.ici.enChute;
  }

  /* ───────────────── Chemins et portée ───────────────── */

  montrerChemin(...c: Parameters<SceneAventure['montrerChemin']>): void {
    this.montre.chemin = c;
    this.tracer(this.ici, this.etage, c);
  }
  private tracer(s: SceneAventure, e: Etage, [chemin, ...reste]: Parameters<SceneAventure['montrerChemin']>): void {
    s.montrerChemin(chemin?.length && etageDe(this.monde, chemin[0]!) === e ? chemin.map((c) => this.local(c, e)) : null, ...reste);
  }

  montrerPortee(cases: Iterable<number> | null): void {
    this.montre.portee = cases && [...cases];
    this.border(this.ici, this.etage, this.montre.portee);
  }
  private border(s: SceneAventure, e: Etage, cases: readonly number[] | null): void {
    if (!cases) return s.montrerPortee(null);
    const { cols, rows } = mondeDeLEtage(this.monde, e);
    const [d, n] = [ligneDe(this.monde, e) * cols, cols * rows];
    const l = d || this.aDeuxEtages ? cases.flatMap((i) => (i >= d && i < d + n ? [i - d] : [])) : cases;
    s.montrerPortee(l.length ? l : null);
  }

  montrerGuets(l: ReadonlySet<ObjectUid>): void {
    this.montre.guets = l;
    this.ici.montrerGuets(l);
  }

  montrerEtats(l: ReadonlyMap<ObjectUid, EtatDuLieu>): void {
    this.montre.etats = l;
    this.ici.montrerEtats(l);
  }

  /* ───────────────── Les heures ───────────────── */

  get heureVoulue(): number {
    return this.heure;
  }
  reglerHeure(h: number, immediat = false): void {
    this.heure = h;
    this.ici.reglerHeure(h, immediat);
  }
  nuit(): Promise<void> {
    return this.ici.nuit();
  }
  aube(): Promise<void> {
    this.heure = 0.16;
    return this.ici.aube();
  }

  liberer(): void {
    this.rangee = true;
    for (const s of this.scenes) s?.liberer();
  }
}
