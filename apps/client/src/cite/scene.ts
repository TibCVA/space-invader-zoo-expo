/** La cité : la peinture dépliée, ses ouvrages posés sur leurs terrasses, et le petit monde qui y passe. */
import * as THREE from 'three';
import type { BuildingId, FactionId, GameState, TownState } from '@auvergne/engine';
import type { CleEffet } from '../landing/audio-bridge.js';
import { Ambiance } from '../rendu/ambiance.js';
import { morphologie } from '../rendu/bestiaire.js';
import { communs } from '../rendu/communs.js';
import { Creature } from '../rendu/creature.js';
import type { Troupe } from '../rendu/figurine.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules } from '../rendu/particules.js';
import type { PostTraitement } from '../rendu/post.js';
import { brancher, CameraDiorama, pixel } from './camera.js';
import { Diorama, eclairer, type Lumiere } from './diorama.js';
import { Courtine } from './courtine.js';
import { Drapeaux } from './drapeaux.js';
import { Ombres } from './ombres.js';
import { DUREE_CHANTIER, Ouvrage } from './ouvrage.js';
import { carrure, DEFENSES, devantLeMur, modeleDe, panDe, placeDe, type Courtine as Pan, type Place } from './plan.js';

export interface EvenementsCite {
  clic?(id: BuildingId | null): void;
  survol?(id: BuildingId | null): void;
  /** après chaque image : de quoi faire suivre les repères posés sur la cité */
  image?(): void;
  bruit?(b: CleEffet): void;
}

interface Passant {
  f: Troupe;
  ombre: THREE.Mesh;
  pts: THREE.Vector3[];
  long: number[];
  total: number;
  s: number;
  sens: number;
  attente: number;
  allure: number;
}

/** Ce qui doit se tenir debout à un emplacement : un dessin posé, ou un pan de mur tendu. */
interface Piece {
  id: BuildingId;
  dessin: string;
  p: Place;
  rang?: number;
  pan?: Pan;
}

const V = THREE.Vector3;
/** coups de masse par ouvrage */
const COUPS = 6;

/** Vert-de-gris à l'Ermitage, cuivre rouge chez les Fades ; le Granit garde son ardoise. */
const CUIVRES: Partial<Record<FactionId, readonly [number, number, number]>> = { ermitage: [0.45, 1.2, 1.05], fades: [1.75, 0.86, 0.5] };

export class SceneCite implements Tableau {
  readonly scene = new THREE.Scene();
  readonly cam = new CameraDiorama();
  readonly camera = this.cam.camera;
  readonly ambiance: Ambiance;
  readonly particules: Particules;
  evenements: EvenementsCite = {};
  actif = true;
  /** accueil : la caméra flâne toute seule */
  flanerie = false;
  private readonly lumiere: Lumiere = {
    uTeinte: { value: new THREE.Color(1, 1, 1) },
    uJour: { value: new V(-0.6, 0.6, 0.5) },
    uAir: { value: new THREE.Color(0xaebfd2) },
    uFeux: { value: 0 },
    uNuages: { value: 0.3 },
    uBruit: communs.uBruit,
    uT: communs.uT,
    uAspect: { value: 16 / 9 },
  };
  private diorama!: Diorama;
  private readonly ouvrages = new Map<string, Ouvrage>();
  /** profondeur de chaque pied, rendue croissante du bas vers le haut de l'image */
  private etages: { y: number; z: number }[] = [];
  private soldats: { f: Troupe; ombre: THREE.Mesh }[] = [];
  private clefSoldats = '';
  private passants: Passant[] = [];
  private fantomes: Ouvrage[] = [];
  private enChantier = false;
  private fantomeVoulu: BuildingId | null = null;
  private survole: string | null = null;
  /** le dessin touché en dernier : l'étiquette se pose sur lui, même quand l'ouvrage fait le tour de la cité */
  private vise: Ouvrage | null = null;
  private libere = false;
  private ville: TownState;
  private couleur = '#c9a24a';
  private readonly debranche: () => void;
  private bascule: Promise<void> | null = null;

  private constructor(
    readonly moteur: Moteur,
    t: TownState,
    readonly heure: number,
  ) {
    this.ville = t;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, 256);
    this.ambiance.dome.visible = false;
    this.ambiance.soleil.castShadow = false;
    this.particules = new Particules(1600, moteur.qualite.particules);
    this.particules.points.renderOrder = 50;
    this.scene.add(this.particules.points);
    this.scene.background = new THREE.Color(0x05070a);
    eclairer(this.lumiere, t.faction, heure);
    this.debranche = brancher(
      moteur.canevas,
      this.cam,
      {
        clic: (x, y) => this.evenements.clic?.(this.cibler(x, y)),
        survol: (x, y) => this.viserAu(this.cibler(x, y)),
        quitter: () => this.viserAu(null),
      },
      () => this.actif && !this.flanerie && moteur.tableau === this,
    );
  }

  get faction(): FactionId {
    return this.ville.faction;
  }

  static async creer(moteur: Moteur, t: TownState, g: GameState | null, heure = 0.3): Promise<SceneCite> {
    const s = new SceneCite(moteur, t, THREE.MathUtils.clamp(heure, 0, 1));
    s.ambiance.heure = s.heure;
    s.ambiance.meteo = g?.weather.current ?? 'eclaircie';
    s.couleur = (t.owner && g?.players[t.owner]?.color) || '#c9a24a';
    await s.monter(moteur.canevas.clientWidth < moteur.canevas.clientHeight);
    s.taille(moteur.canevas.clientWidth, moteur.canevas.clientHeight);
    s.entree();
    return s;
  }

  /** Dresse le décor dans le bon sens, puis tout ce qui s'y pose. */
  private async monter(portrait: boolean): Promise<void> {
    const q = this.moteur.qualite;
    const d = await Diorama.creer(this.faction, portrait, this.heure, this.lumiere, { anisotropie: q.anisotropie, fin: q.nom === 'haut' || q.nom === 'ultra' });
    if (this.libere) return d.liberer();
    this.diorama?.liberer();
    this.diorama = d;
    this.lumiere.uAspect.value = d.aspect;
    for (const o of this.ouvrages.values()) o.liberer();
    this.ouvrages.clear();
    this.clefSoldats = '';
    this.sonder();
    this.cam.regler(d.aspect, this.etages[Math.floor(this.etages.length / 2)]?.z ?? 28, portrait ? 0 : 0.062, this.diorama.plan.leve && !portrait ? 0.066 : 0);
    this.scene.add(d.groupe);
    await this.synchroniser(this.ville);
    void this.peupler();
  }

  /** Sur un téléphone couché, l'image est déjà rognée en haut : on n'y descend pas. */
  private get repos(): number {
    const { repos = 0, leve = 0 } = this.diorama.plan;
    return 0.5 + (this.camera.aspect < 1.95 ? -repos : leve);
  }

  /** Arrivée : on s'approche un peu de la place. */
  private entree(): void {
    this.cam.viser(0.5, this.repos, 1);
    this.cam.poser();
  }

  activer(post: PostTraitement): void {
    communs.uAirPortee.value = 900;
    Object.assign(post.etalonnage, { saturation: 1.04, contraste: 1, halo: 0.45, vignette: 0.2, maquette: 0, peinture: 1, occlusion: false, exposition: 1 + this.lumiere.uFeux.value * 0.22 });
    this.ambiance.appliquer();
    communs.uGivre.value = communs.uNuages.value = communs.uTorche.value.w = communs.uBrasier.value = 0;
  }

  /* ───────────────── Bâtiments ───────────────── */

  /** Deux pieds à la même hauteur d'image sont à la même distance : on lisse la carte de profondeur dans ce sens. */
  private sonder(): void {
    const d = this.diorama;
    const l = [...Object.values(d.plan.places), ...d.plan.murs.map((m) => m.p), ...d.plan.courtines.flatMap((c) => c.pts.map(([x, y, w]) => ({ x, y, w })))].map((p) => ({ y: p.y, z: d.point(p.x, p.y - p.w * 0.06).z })).sort((a, b) => a.y - b.y);
    const blocs: { z: number; n: number }[] = [];
    for (const e of l) {
      blocs.push({ z: e.z, n: 1 });
      while (blocs.length > 1 && blocs[blocs.length - 1]!.z > blocs[blocs.length - 2]!.z) {
        const b = blocs.pop()!;
        const a = blocs[blocs.length - 1]!;
        a.z = (a.z * a.n + b.z * b.n) / (a.n + b.n);
        a.n += b.n;
      }
    }
    let i = 0;
    for (const b of blocs) for (let k = 0; k < b.n; k++) l[i]!.z = b.z - i++ * 0.012;
    this.etages = l;
  }

  private etage(y: number): number {
    const l = this.etages;
    let i = 0;
    while (i < l.length - 1 && l[i + 1]!.y <= y) i++;
    return l[i]!.z;
  }

  /** Un mur court sur la crête : là où le terrain avance, il avance avec lui, mais jamais au point de passer devant un ouvrage qui le précède entre `x0` et `x1`. */
  private devant(x: number, y: number, h: number, z: number, rang: number, x0: number, x1: number): number {
    for (const [i, j] of [[0, 0], [-0.3, 0.3], [0.3, 0.3], [0, 0.6]] as const) z = Math.min(z, this.diorama.point(x + i * h, y - j * h).z * 0.97);
    return Math.max(z, ...devantLeMur(this.diorama.plan, rang, x0, x1).map((p) => this.etage(p.y) * 1.004));
  }

  /** Un seul bâtiment par emplacement : le dernier de sa lignée. Les murs suivent leur niveau. */
  private debout(t: TownState): Map<string, Piece> {
    const out = new Map<string, Piece>();
    const plan = this.diorama.plan;
    const rang = (id: string): number => (/_capitole$/.test(id) ? 9 : /_amelioration_/.test(id) ? 5 : Number(id.match(/^(?:hotel_ville|guilde)_(\d)$/)?.[1] ?? 0));
    for (const id of t.built) {
      const clef = placeDe(id);
      const p = clef ? plan.places[clef] : null;
      if (!clef || !p) continue;
      const deja = out.get(clef);
      if (!deja || rang(id) >= rang(deja.id)) out.set(clef, { id, dessin: modeleDe(id), p });
    }
    const n = Math.max(-1, ...t.built.map((b) => DEFENSES.indexOf(b)));
    if (n < 0) return out;
    const id = DEFENSES[n]!;
    const racines = out.has('ermitage_mur_racines');
    const porte = racines || out.has('granit_porte_farges') || out.has('fades_porte_eau');
    plan.murs.forEach((m, i) => {
      if (n < m.des || n > (m.jusque ?? 9) || (porte && /^(tours|palissade)$/.test(m.dessin)) || (m.racines && !racines)) return;
      out.set(`mur-${i}`, { id, dessin: m.dessin, p: m.p, rang: m.rang });
    });
    plan.courtines.forEach((c, i) => {
      if (n < c.des || n > (c.jusque ?? 9)) return;
      const [a, b] = [c.pts[0]!, c.pts[c.pts.length - 1]!];
      out.set(`pan-${i}`, { id, dessin: panDe(this.faction, n), p: { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: a[2] }, rang: c.pts.reduce((m, q) => m + q[1], 0) / c.pts.length, pan: c });
    });
    return out;
  }

  private async dresser({ id, dessin, p, rang = p.y, pan }: Piece, opacite = 1): Promise<Ouvrage> {
    const { plan } = this.diorama;
    const commun = { lumiere: this.lumiere, pied: new THREE.Vector2(p.x / plan.l, 1 - p.y / plan.h), rang: rang * 0.001 + (opacite < 1 ? 5 : 0), opacite };
    if (pan) {
      const angles = pan.pts.map(([x, y, h], i) => {
        const [a, b] = [pan.pts[i - 1]?.[0] ?? x, pan.pts[i + 1]?.[0] ?? x];
        const q = this.diorama.point(x, y, this.devant(x, y, h, this.etage(y), rang, Math.min(a, x, b), Math.max(a, x, b)));
        return { p: q.p, h: h * pixel(q.z, plan.h) };
      });
      return Courtine.tendre(id, dessin, angles, { ...commun, eau: pan.eau });
    }
    const { p: pos, z } = this.diorama.point(p.x, p.y, DEFENSES.includes(id) ? this.devant(p.x, p.y, p.w, this.etage(rang), rang, p.x - p.w * 0.3, p.x + p.w * 0.3) : this.etage(rang));
    const o = await Ouvrage.dresser(id, dessin, { ...commun, large: p.w * carrure(id) * pixel(z, plan.h), cuivre: DEFENSES.includes(id) ? CUIVRES[this.faction] : undefined, clair: this.faction === 'fades' && !dessin.startsWith('fades') ? 1.45 : 1 });
    o.groupe.position.copy(pos);
    return o;
  }

  /** Met la cité à l'image de son état ; rend les ouvrages qui viennent d'y paraître. */
  async synchroniser(t: TownState): Promise<Ouvrage[]> {
    this.ville = t;
    if (!this.diorama) return [];
    const d = this.diorama;
    const voulus = this.debout(t);
    const pareil = (clef: string, v: Piece): boolean => {
      const o = this.ouvrages.get(clef);
      /* une tour déjà debout ne se rebâtit pas : elle prend le nom du nouveau niveau */
      if (o?.dessin === v.dessin && DEFENSES.includes(v.id)) o.id = v.id;
      return o?.id === v.id;
    };
    /* ce qui s'en va reste debout tant que le nouveau n'est pas prêt */
    const partants = [...this.ouvrages].filter(([clef]) => !voulus.has(clef));
    const neufs = await Promise.all(
      [...voulus].map(async ([clef, v]) => {
        if (pareil(clef, v)) return [];
        const o = await this.dresser(v).catch(() => null);
        if (!o) return [];
        if (this.libere || this.diorama !== d || pareil(clef, v)) {
          o.liberer();
          return [];
        }
        this.ouvrages.get(clef)?.liberer();
        this.scene.add(o.groupe);
        o.groupe.updateMatrixWorld(true);
        this.ouvrages.set(clef, o);
        return [o];
      }),
    );
    for (const [clef, o] of partants)
      if (this.ouvrages.get(clef) === o) {
        o.liberer();
        this.ouvrages.delete(clef);
      }
    this.ombrer();
    void this.ranger(t);
    return neufs.flat();
  }

  private readonly ombres = new Ombres();
  private drapeaux: Drapeaux | null = null;
  /** Les ombres de l'enceinte et les couleurs du maître suivent ce qui est debout. */
  private ombrer(): void {
    this.scene.add(this.ombres.groupe);
    const enceinte = [...this.ouvrages.values()].filter((o) => DEFENSES.includes(o.id));
    this.ombres.refaire(enceinte);
    this.drapeaux ??= new Drapeaux(this.lumiere, this.couleur);
    this.scene.add(this.drapeaux.mesh);
    /* le chantier fini, la citadelle plante une bannière sur son donjon, et le château sur toutes ses tours */
    const debout = enceinte.some((o) => o.naissance > 0) ? [] : enceinte.filter((o) => o.groupe.visible);
    this.drapeaux.hisser(this.ville.built.includes('chateau') ? debout : debout.filter((o) => o.dessin.startsWith('donjon-')));
  }

  /* ───────────────── Le petit monde ───────────────── */

  private pastille(l: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, l * 0.42), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor=vec4(.01,.012,.02,smoothstep(1.,.2,length(vUv))*.6); }' }));
    m.rotation.x = -0.35;
    m.position.set(l * 0.06, 0.02, -0.02);
    m.renderOrder = 5;
    return m;
  }

  /** La garnison prend l'air devant les murs. */
  private async ranger(t: TownState): Promise<void> {
    const piles = t.garrison.filter((s) => s && s.count > 0).map((s) => s!.creature);
    const clef = piles.join();
    if (clef === this.clefSoldats) return;
    this.clefSoldats = clef;
    for (const { f, ombre } of this.soldats.splice(0)) {
      ombre.geometry.dispose();
      (ombre.material as THREE.Material).dispose();
      f.liberer();
    }
    const d = this.diorama;
    const { taille, en } = d.plan.garnison;
    await Promise.all(
      piles.slice(0, en.length).map(async (nom, i) => {
        const [x, y] = en[i]!;
        const { p, z } = d.point(x, y);
        const m = morphologie(nom);
        const f = await Creature.creer(nom, { ...m, hauteur: taille * pixel(z, d.plan.h) * Math.min(1.5, Math.max(0.85, m.hauteur)) }, true).catch(() => null);
        if (!f) return;
        if (this.libere || this.clefSoldats !== clef || this.diorama !== d) return f.liberer();
        f.livree(this.couleur);
        f.peindre(this.lumiere.uTeinte.value);
        f.groupe.position.copy(p);
        f.orienter(i % 2 ? -1 : 1);
        const ombre = this.pastille(f.hauteur * 0.95);
        f.groupe.add(ombre);
        this.scene.add(f.groupe);
        this.soldats.push({ f, ombre });
      }),
    );
  }

  /** Des gens du bourg vont et viennent sur les chemins. */
  private async peupler(): Promise<void> {
    const d = this.diorama;
    for (const p of this.passants.splice(0)) {
      p.ombre.geometry.dispose();
      p.f.liberer();
    }
    const nom = `${this.faction}_t1`;
    const actifs = Math.min(d.plan.sentiers.length, 1 + Math.floor(this.ville.built.length / 4));
    await Promise.all(
      d.plan.sentiers.slice(0, actifs).map(async (s, i) => {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k < s.pts.length - 1; k++)
          for (let j = 0; j < 6; j++) {
            const [a, b] = [s.pts[k]!, s.pts[k + 1]!];
            pts.push(d.point(a[0] + ((b[0] - a[0]) * j) / 6, a[1] + ((b[1] - a[1]) * j) / 6).p);
          }
        const fin = s.pts[s.pts.length - 1]!;
        pts.push(d.point(fin[0], fin[1]).p);
        const long = [0];
        for (let k = 1; k < pts.length; k++) long.push(long[k - 1]! + pts[k]!.distanceTo(pts[k - 1]!));
        const h = s.taille * pixel(d.point(s.pts[0]![0], s.pts[0]![1]).z, d.plan.h);
        const f = await Creature.creer(nom, { ...morphologie(nom), hauteur: h }, true).catch(() => null);
        if (!f) return;
        if (this.libere || this.diorama !== d) return f.liberer();
        f.livree(this.couleur);
        f.peindre(this.lumiere.uTeinte.value);
        f.galoper(h * 0.42);
        const ombre = this.pastille(h * 0.9);
        f.groupe.add(ombre);
        this.scene.add(f.groupe);
        const total = long[long.length - 1]!;
        this.passants.push({ f, ombre, pts, long, total, s: total * ((i * 0.37) % 1), sens: i % 2 ? -1 : 1, attente: i * 1.3, allure: h * 0.42 });
      }),
    );
  }

  private promener(p: Passant, dt: number): void {
    if (p.attente > 0) {
      p.attente -= dt;
      p.f.marche = false;
    } else {
      p.f.marche = true;
      p.s += p.sens * p.allure * dt;
      if (p.s <= 0 || p.s >= p.total) {
        p.s = Math.min(p.total, Math.max(0, p.s));
        p.sens *= -1;
        p.attente = 2 + Math.random() * 5;
      }
    }
    let i = 1;
    while (i < p.long.length - 1 && p.long[i]! < p.s) i++;
    const [a, b] = [p.pts[i - 1]!, p.pts[i]!];
    p.f.groupe.position.lerpVectors(a, b, (p.s - p.long[i - 1]!) / Math.max(1e-6, p.long[i]! - p.long[i - 1]!));
    p.f.orienter((b.x - a.x) * p.sens > 0 ? 1 : -1);
    p.f.animer(dt);
  }

  /* ───────────────── Chantiers ───────────────── */

  /** Ce qui change dans l'image d'un état de la cité à l'autre. */
  private nouveautes(avant: TownState, apres: TownState): Map<string, Piece> {
    const a = this.debout(avant);
    return new Map([...this.debout(apres)].filter(([clef, v]) => a.get(clef)?.dessin !== v.dessin));
  }

  /** L'ouvrage sort de terre sous les yeux du joueur. */
  async batir(id: BuildingId, g: GameState): Promise<void> {
    const t = g.towns[this.ville.uid];
    if (!t || this.libere) return;
    this.enChantier = true;
    this.previsualiser(null);
    this.enChantier = false;
    await this.synchroniser(t);
    const pieces = this.nouveautes({ ...t, built: t.built.filter((x) => x !== id) }, t);
    const neufs = [...pieces.keys()].flatMap((clef) => this.ouvrages.get(clef) ?? []);
    /* parti pendant que l'ouvrage chargeait : plus personne ne dessine ce chantier */
    if (!neufs.length || this.libere) return;
    this.cadrer([...pieces.values()], 0, 2.2);
    for (const x of neufs) {
      x.naissance = DUREE_CHANTIER;
      x.bati = 0;
    }
    this.ombrer();
    this.hate = 1;
    await new Promise<void>((fin) => (this.travaux = { neufs, t: 0, coups: 0, fin }));
    /* le temps d'admirer, puis la vue reprend de la hauteur */
    setTimeout(() => this.reculer(), 900);
  }

  private travaux: { neufs: Ouvrage[]; t: number; coups: number; fin: () => void } | null = null;
  /** un clic presse les maçons */
  private hate = 1;
  presser(): void {
    this.hate = 3;
  }

  /** Coups de masse en cadence, poussière au pied, étincelles sur le front ; à la fin, l'ouvrage éclate de neuf. */
  private maconner(dt: number): void {
    const c = this.travaux;
    if (!c) return;
    c.t += dt;
    const k = c.t / DUREE_CHANTIER;
    if (k < 1 && k * COUPS > c.coups) {
      this.evenements.bruit?.('masse');
      for (const x of c.neufs) {
        const l = x.large;
        const p = x.pied(c.coups % 2 ? 0.26 : -0.26).add(new V(0, 0.05 * l, 0.12 * l));
        this.particules.emettre({ grain: 'poussiere', en: p, nombre: 9, couleur: 0x8f8778, rayon: l * 0.22, vitesse: l * 0.24, gravite: 0.1, duree: 0.8, taille: l * 0.2 });
        this.particules.emettre({ grain: 'etincelle', en: p.setY(p.y + l * 0.62 * k), nombre: c.neufs.length > 3 ? 14 : 34, couleur: 0xff9030, couleur2: 0xffc470, rayon: l * 0.05, vitesse: l * 0.55, vers: new V(0, l * 0.3, 0), gravite: -l * 1.5, duree: 0.6, taille: l * 0.022 });
      }
      c.coups++;
    }
    if (k < 1) return;
    this.travaux = null;
    for (const x of c.neufs) [x.naissance, x.bati] = [0, 1];
    if (c.neufs.some((x) => DEFENSES.includes(x.id))) {
      this.ombrer();
      this.drapeaux?.derouler();
    }
    for (const x of c.neufs) {
      const l = x.large;
      const p = x.pied(0).add(new V(0, l * 0.4, l * 0.12));
      this.particules.emettre({ grain: 'eclat', en: p, nombre: 60, couleur: 0xe89a30, couleur2: 0xffdf9a, rayon: l * 0.3, vitesse: l * 0.6, vers: new V(0, l * 0.2, 0), gravite: -l * 0.7, duree: 1.1, taille: l * 0.06 });
      this.particules.emettre({ grain: 'poussiere', en: p.setY(p.y - l * 0.36), nombre: 22, couleur: 0x9a9080, rayon: l * 0.4, vitesse: l * 0.45, gravite: 0.1, duree: 1, taille: l * 0.2 });
    }
    this.evenements.bruit?.('explosion');
    c.fin();
  }

  private reculer(): void {
    if (!this.libere && this.fantomeVoulu === null) this.cam.viser(0.5, this.repos, 1, 1.1);
  }

  /** Amène un chantier au centre de l'image, d'assez loin pour qu'il y tienne ; `haut` le remonte d'autant d'écrans. */
  private cadrer(pieces: Piece[], haut: number, pres: number): void {
    const { l, h } = this.diorama.plan;
    const pts = pieces.flatMap(({ p, pan }) => (pan ? pan.pts.flatMap(([x, y, w]) => [[x, y], [x, y - w]]) : [[p.x - p.w * 0.3, p.y], [p.x + p.w * 0.3, p.y - p.w * 0.8]]) as [number, number][]);
    if (!pts.length) return;
    const [x0, x1] = [Math.min(...pts.map((q) => q[0])) / l, Math.max(...pts.map((q) => q[0])) / l];
    const [y0, y1] = [Math.min(...pts.map((q) => q[1])) / h, Math.max(...pts.map((q) => q[1])) / h];
    const s = Math.max(1, Math.min(Math.max(pres, this.cam.s), 0.86 / (x1 - x0), 0.8 / (y1 - y0)));
    this.cam.viser((x0 + x1) / 2, 1 - (y0 + y1) / 2 - haut / s, s, 0.85);
  }

  /** Avant d'ouvrir la bourse : l'ouvrage apparaît en transparence à sa place, et une enceinte montre tout ce qu'elle change. */
  previsualiser(id: BuildingId | null): void {
    if (this.fantomeVoulu === id) return;
    this.fantomeVoulu = id;
    for (const f of this.fantomes.splice(0)) f.liberer();
    for (const o of this.ouvrages.values()) o.groupe.visible = true;
    this.ombrer();
    if (!id) {
      if (!this.enChantier) this.reculer();
      return;
    }
    const apres = { ...this.ville, built: [...this.ville.built, id] };
    const pieces = this.nouveautes(this.ville, apres);
    /* un peu haut dans l'image : la fiche occupe le bas */
    this.cadrer([...pieces.values()], 0.2, 1.5);
    void Promise.all([...pieces.values()].map((v) => this.dresser(v, 0.8).catch(() => null))).then((l) => {
      for (const o of l) {
        if (!o) continue;
        if (this.fantomeVoulu !== id || this.libere) {
          o.liberer();
          continue;
        }
        this.fantomes.push(o);
        this.scene.add(o.groupe);
      }
      if (this.fantomeVoulu !== id || this.libere || !DEFENSES.includes(id)) return;
      /* ce que le nouveau mur remplace s'efface derrière lui */
      const reste = this.debout(apres);
      for (const [clef, o] of this.ouvrages) o.groupe.visible = !pieces.has(clef) && reste.has(clef);
      this.ombrer();
    });
  }

  /* ───────────────── Visée ───────────────── */

  /** Au doigt, on pardonne : on cherche aussi tout autour du point touché. */
  private cibler(x: number, y: number): BuildingId | null {
    const id = this.sous(x, y);
    if (id || !matchMedia('(pointer: coarse)').matches) return id;
    for (const r of [10, 20]) for (let a = 0; a < 6.28; a += 0.785) {
      const q = this.sous(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (q) return q;
    }
    return null;
  }

  private sous(x: number, y: number): BuildingId | null {
    const r = this.moteur.canevas.getBoundingClientRect();
    const o = this.camera.position.clone();
    const ray = new THREE.Ray(o, new V(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).unproject(this.camera).sub(o).normalize());
    /* du plus proche au plus lointain : le premier dessin touché l'emporte */
    const l = [...this.ouvrages.values()].sort((a, b) => a.groupe.position.y - b.groupe.position.y || b.groupe.position.z - a.groupe.position.z);
    l.sort((a, b) => o.distanceTo(a.groupe.position) - o.distanceTo(b.groupe.position));
    this.vise = l.find((q) => q.touche(ray)) ?? null;
    return this.vise?.id ?? null;
  }

  private viserAu(id: BuildingId | null): void {
    if (this.survole === id) return;
    this.survole = id;
    for (const o of this.ouvrages.values()) o.allume = o.id === id;
    this.moteur.canevas.style.cursor = id ? 'pointer' : '';
    this.evenements.survol?.(id);
  }

  /** Où poser l'étiquette d'un bâtiment, à l'écran. */
  ancre(id: BuildingId): { x: number; y: number } | null {
    const o = this.vise?.id === id ? this.vise : [...this.ouvrages.values()].find((x) => x.id === id);
    if (!o) return null;
    const p = o.sommet(0.02).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.moteur.canevas.clientWidth, y: Math.max(78, ((1 - p.y) / 2) * this.moteur.canevas.clientHeight) };
  }

  /** Point de l'écran où planter le panneau d'un chantier à venir. */
  chantier(id: BuildingId): { x: number; y: number } | null {
    const { plan } = this.diorama;
    /* une enceinte se bâtit à son angle le plus en vue */
    const [x, y, w] = plan.courtines[0]!.pts[1]!;
    const p = plan.places[placeDe(id) ?? ''] ?? (DEFENSES.includes(id) ? { x, y, w } : null);
    if (!p) return null;
    const occupe = this.ouvrages.has(placeDe(id) ?? '');
    const q = this.diorama.point(p.x, p.y - p.w * (occupe ? 0.62 : 0.24), this.etage(p.y)).p.project(this.camera);
    return { x: ((q.x + 1) / 2) * this.moteur.canevas.clientWidth, y: ((1 - q.y) / 2) * this.moteur.canevas.clientHeight };
  }

  /* ───────────────── Boucle ───────────────── */

  taille(l: number, h: number): void {
    const portrait = l < h;
    if (this.diorama && portrait !== this.diorama.portrait && !this.bascule)
      this.bascule = this.monter(portrait).then(
        () => {
          this.bascule = null;
          if (this.libere) return;
          /* recadre, et recommence si le téléphone a encore tourné entre-temps */
          this.taille(this.moteur.canevas.clientWidth, this.moteur.canevas.clientHeight);
          this.entree();
        },
        () => void (this.bascule = null),
      );
    /* le moteur ne donne ses proportions à la caméra qu'en montrant la scène ; l'entrée en a besoin avant */
    this.camera.aspect = l / h;
    this.cam.cadre(l / h, h);
    this.cam.poser();
  }

  private readonly hasard = { fumee: 0, vie: 0 };

  animer(dt: number, temps: number): void {
    if (this.flanerie) this.cam.viser(0.52 + Math.sin(temps * 0.05) * 0.16, 0.5 + Math.sin(temps * 0.037) * 0.12, 1.32 + Math.sin(temps * 0.043) * 0.16);
    this.cam.animer(dt);
    this.particules.taille(this.moteur.rendu.domElement.height, this.cam.champ);
    this.maconner(dt * this.hate);
    for (const o of this.ouvrages.values()) o.animer(o.naissance > 0 ? dt * this.hate : dt);
    for (const f of this.fantomes) {
      f.animer(dt);
      f.opacite = 0.72 + Math.sin(temps * 3) * 0.1;
    }
    this.drapeaux?.animer(dt);
    for (const p of this.passants) this.promener(p, dt);
    for (const { f } of this.soldats) f.animer(dt);
    this.fumer(dt);
    this.particules.envoyer();
    this.evenements.image?.();
  }

  /** Cheminées, feuilles qui tombent, lucioles du soir. */
  private fumer(dt: number): void {
    const plan = this.diorama.plan;
    const h = this.hasard;
    h.fumee += dt * 5;
    while (h.fumee > 1) {
      h.fumee--;
      const actives = [...this.ouvrages].filter(([c]) => plan.places[c]?.fumee);
      const i = Math.floor(Math.random() * (actives.length + plan.cheminees.length));
      if (i < actives.length) {
        const o = actives[i]![1];
        const p = o.sommet(-0.1).add(new V(o.large * 0.14, 0, 0));
        this.particules.emettre({ grain: 'fumee', en: p, nombre: 1, couleur: 0x8d8a86, rayon: o.large * 0.01, vitesse: 0.05, vers: new V(o.large * 0.06, o.large * 0.17, 0), duree: 3.2, taille: o.large * 0.1 });
      } else if (plan.cheminees[i - actives.length]) {
        const [x, y] = plan.cheminees[i - actives.length]!;
        const { p, z } = this.diorama.point(x, y);
        const u = pixel(z, plan.h) * 60;
        this.particules.emettre({ grain: 'fumee', en: p.addScaledVector(new V(0, 0.34, 0.94), 0.8), nombre: 1, couleur: 0x86847f, rayon: 0.04, vitesse: 0.05, vers: new V(u * 0.12, u * 0.45, 0), duree: 3.4, taille: u * 0.22 });
      }
    }
    h.vie += dt * (this.faction === 'granit' ? 1.6 : 5);
    while (h.vie > 1) {
      h.vie--;
      const [x, y] = [Math.random() * plan.l, (0.25 + Math.random() * 0.7) * plan.h];
      const { p, z } = this.diorama.point(x, y);
      const u = pixel(z, plan.h);
      const soir = this.lumiere.uFeux.value;
      /* sous terre, des spores luisent et montent ; rien ne tombe d'un arbre */
      if (this.faction === 'fades') this.particules.emettre({ grain: 'magie', en: p.addScaledVector(new V(0, 0.34, 0.94), 1), nombre: 1, couleur: Math.random() < 0.6 ? 0x9a6fd0 : 0x6fb4d8, couleur2: 0x3a2a60, rayon: 0.2, vitesse: 0.1, vers: new V(0.05, 0.16, 0), duree: 4.5, taille: u * 6 });
      else if (this.faction === 'ermitage' && Math.random() < 0.35 + soir * 0.6) this.particules.emettre({ grain: 'magie', en: p.addScaledVector(new V(0, 0.34, 0.94), 1), nombre: 1, couleur: 0x7f9440, couleur2: 0x9c8640, rayon: 0.2, vitesse: 0.16, vers: new V(0.1, 0.12, 0), duree: 3.6, taille: u * (5 + soir * 3) });
      else this.particules.emettre({ grain: 'feuille', en: p.add(new V(0, u * 90, 0)), nombre: 1, couleur: this.faction === 'ermitage' ? 0x4d6a24 : 0x7a4a1c, couleur2: 0x9a6a22, rayon: 0.2, vitesse: 0.12, vers: new V(0.5, -0.42, 0), duree: 4, taille: u * 7 });
    }
  }

  liberer(): void {
    this.libere = true;
    this.travaux?.fin();
    this.debranche();
    for (const o of this.ouvrages.values()) o.liberer();
    for (const f of this.fantomes) f.liberer();
    this.ombres.liberer();
    this.drapeaux?.liberer();
    for (const p of [...this.soldats, ...this.passants]) {
      p.ombre.geometry.dispose();
      p.f.liberer();
    }
    this.diorama?.liberer();
    this.particules.liberer();
    this.ambiance.liberer();
    this.moteur.canevas.style.cursor = '';
  }
}

/** La cité de l'accueil : tout y est bâti, personne n'y est chez soi. */
export function vitrine(faction: FactionId): TownState {
  const commun = ['hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3', 'taverne', 'marche', 'halle_sel', 'caravanserail', 'capitaine', 'forge', 'ecuries', 'guilde_1', 'guilde_2', 'guilde_3', 'guilde_4', 'guilde_5', 'palissade', 'rempart', 'tours', 'citadelle', 'chateau'];
  const propres = faction === 'granit' ? ['granit_atelier_fildor', 'granit_porte_farges', 'granit_capitole'] : faction === 'fades' ? ['fades_lavoir', 'fades_champignonniere', 'fades_berceau', 'fades_porte_eau', 'fades_capitole'] : ['ermitage_source', 'ermitage_scriptorium', 'ermitage_clairiere', 'ermitage_mur_racines', 'ermitage_capitole'];
  return { uid: 'vitrine', name: '', faction, owner: 'P1', at: { col: 0, row: 0 }, built: [...commun, ...propres, ...[1, 2, 3, 4, 5, 6, 7].map((i) => `${faction}_demeure_${i}`)], builtThisTurn: false, available: {}, garrison: [], visitingHero: null, garrisonHero: null, spells: [], charter: null, isCapital: true, unrest: 0 };
}

