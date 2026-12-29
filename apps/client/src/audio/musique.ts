/**
 * La musique enregistrée : `public/son/musique/`, sources et licences dans docs/SONS.md.
 *
 * Un morceau arrive en entier mais comprimé (un Mo), puis un élément `<audio>` le
 * décode au fil de la lecture : trois minutes décodées d'un bloc prendraient
 * soixante-dix Mo. Deux platines se relaient pour les fondus. Elles naissent et se
 * débloquent dans un geste du joueur : Safari n'accorde ensuite `play()` qu'à un
 * élément qu'un geste a déjà lancé.
 *
 * Quand un morceau manque, ou tarde sur un mauvais réseau, le compositeur joue à sa
 * place et s'efface dès que l'enregistrement arrive.
 */

import { Composer } from './composer.js';
import type { AudioGraph } from './context.js';
import type { Intensity, ThemeKey } from './themes.js';
import type { RegionId } from '@auvergne/engine';

export const MORCEAUX = ['chemins', 'barde', 'moissons', 'festin', 'ermitage', 'bataille', 'siege', 'guet', 'victoire', 'defaite'] as const;
export type Morceau = (typeof MORCEAUX)[number];

/** Les thèmes du compositeur, et le siège, qu'il joue comme une bataille. */
export type CleTheme = ThemeKey | 'siege';

interface Programme {
  readonly morceaux: readonly Morceau[];
  /** Silence entre deux morceaux, en secondes ; négatif, ils se chevauchent ; absent, on ne joue qu'une fois. */
  readonly pause?: readonly [number, number];
}

export const PROGRAMMES: Readonly<Record<CleTheme, Programme>> = {
  accueil: { morceaux: ['chemins'], pause: [8, 12] },
  aventure: { morceaux: ['chemins', 'barde', 'moissons'], pause: [25, 55] },
  cite_granit: { morceaux: ['festin'], pause: [12, 20] },
  cite_ermitage: { morceaux: ['ermitage'], pause: [12, 20] },
  cite_fades: { morceaux: ['ermitage'], pause: [12, 20] },
  combat: { morceaux: ['bataille'], pause: [-2.6, -2.6] },
  siege: { morceaux: ['siege'], pause: [-1.8, -1.8] },
  victoire: { morceaux: ['victoire'] },
  defaite: { morceaux: ['defaite'] },
};

/** Ce qu'on joue d'abord dans chaque pays : le luth aux bois et aux cols, les moissons à la plaine, le barde aux bourgs. */
const PREFERE: Readonly<Record<RegionId, Morceau>> = {
  hauts_arconsat: 'moissons',
  vallee_durolle: 'barde',
  lac_sagnes: 'chemins',
  maison_tresor: 'barde',
  chatellenie_cervieres: 'barde',
  futaies_viscomtat: 'chemins',
  coeur_bois_noirs: 'chemins',
  pays_noiretable: 'moissons',
  hermitage_peyrotine: 'chemins',
  vollore_pamole: 'moissons',
  marche_renaudie: 'barde',
  grande_chaussee: 'moissons',
  gour_des_fades: 'ermitage',
  cavernes_vaure: 'barde',
  filon_luisant: 'chemins',
  mer_sans_soleil: 'ermitage',
  cheminees: 'chemins',
};

/** Porte les enregistrements (-18 LUFS) à hauteur des bruits du jeu. */
const GAIN = 5;
/** Au-delà, le compositeur prend la relève en attendant. */
const PATIENCE_MS = 6000;
/** L'air du guet ne revient pas plus souvent. */
const REPOS_DU_GUET = 240;
/** Morceaux comprimés gardés en mémoire ; les autres reviennent du cache du navigateur. */
const GARDES = 3;
/** Un cinquantième de seconde de silence, pour débloquer une platine. */
const SILENCE = `data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAAAACA${'gICA'.repeat(53)}`;

interface Platine {
  readonly el: HTMLAudioElement;
  readonly gain: GainNode;
  morceau: Morceau | null;
  /** Où ce morceau commence, en secondes. */
  depart: number;
  /** Vrai dès qu'elle a joué : elle n'a plus besoin d'un geste. */
  ouverte: boolean;
  /** Fin prévue du fondu de sortie, à l'horloge du contexte. */
  libre: number;
}

const hasard = ([a, b]: readonly [number, number]): number => a + Math.random() * (b - a);
const dormir = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class Musique {
  private readonly sortie: GainNode;
  private readonly filtre: BiquadFilterNode;
  private platines: Platine[] = [];
  private actuelle: Platine | null = null;
  private compositeur: Composer | null = null;

  private joue: CleTheme | null = null;
  private region: RegionId | undefined;
  private palier: Intensity = 'calme';
  /** Du plus anciennement entendu au dernier. */
  private entendus: Morceau[] = [];
  /** Où la carte s'est tue : elle reprend là au retour d'une cité ou d'une bataille. */
  private marque: { morceau: Morceau; a: number } | null = null;
  private guet = -REPOS_DU_GUET;

  /** Chaque demande périme les précédentes, quel que soit le temps qu'elles prennent. */
  private jeton = 0;
  /** Le morceau demandé, tant qu'il n'est pas arrivé. */
  private vise: Morceau | null = null;
  private force = 1;
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private endormi = false;
  private readonly fichiers = new Map<Morceau, Promise<string | null>>();
  /** Morceaux redemandés après un échec de lecture. */
  private readonly redemandes = new Set<Morceau>();
  private file: Promise<unknown> = Promise.resolve();

  constructor(private readonly graph: AudioGraph) {
    const { ctx } = graph;
    this.sortie = ctx.createGain();
    this.filtre = ctx.createBiquadFilter();
    this.filtre.type = 'lowpass';
    this.filtre.Q.value = 0.5;
    this.filtre.frequency.value = 18000;
    this.sortie.connect(this.filtre);
    this.filtre.connect(graph.dry.musique);
  }

  /** Thème en cours, ou `null`. */
  get theme(): CleTheme | null {
    return this.joue;
  }

  /** À appeler dans chaque geste, sans rien attendre avant : c'est lui qui donne le droit de jouer. */
  geste(): void {
    if (typeof Audio === 'undefined') return;
    if (this.platines.length === 0) {
      for (let i = 0; i < 2; i += 1) {
        const el = new Audio();
        el.preload = 'auto';
        el.disableRemotePlayback = true;
        const gain = this.graph.ctx.createGain();
        gain.gain.value = 0;
        this.graph.ctx.createMediaElementSource(el).connect(gain);
        gain.connect(this.sortie);
        const p: Platine = { el, gain, morceau: null, depart: 0, ouverte: false, libre: 0 };
        el.addEventListener('ended', () => this.fini(p));
        el.addEventListener('timeupdate', () => this.surveiller(p));
        el.addEventListener('error', () => this.illisible(p));
        this.platines.push(p);
        el.src = SILENCE;
      }
    }
    /* le premier geste a pu se perdre pendant que le jeu se chargeait : on réessaie au suivant */
    for (const p of this.platines) if (!p.ouverte && !p.morceau && p.el.paused) p.el.play().then(() => (p.ouverte = true), () => undefined);
    this.relancer();
  }

  /** Remet en route la platine qu'un appel, un autre onglet ou un refus du navigateur a arrêtée. */
  relancer(): void {
    const p = this.actuelle;
    if (p && !this.endormi && p.el.paused && !p.el.ended) p.el.play().catch(() => undefined);
  }

  jouer(theme: CleTheme, region: RegionId | undefined = this.region, fondu = 1.8): void {
    this.region = region;
    if (this.joue === theme) return;
    const avant = this.joue;
    this.joue = theme;
    this.force = 0.3;
    this.teinter(1.5);
    if (this.muet) return;
    /* de l'accueil à la carte, le même luth continue */
    const enCours = this.vise ?? this.actuelle?.morceau;
    if (enCours && PROGRAMMES[theme].morceaux.includes(enCours)) return;
    if (avant === 'aventure') this.marquer();
    this.taire(fondu);
    if (theme === 'aventure' && !this.marque && avant && avant !== 'accueil') return this.attendre(5);
    this.suivant(theme === 'aventure' ? 2 : 0.05);
  }

  arreter(fondu = 1.6): void {
    if (this.joue === 'aventure') this.marquer();
    this.joue = null;
    this.taire(fondu);
  }

  /** Le pays traversé : il décide du prochain morceau, jamais de couper celui qu'on écoute. */
  situer(region: RegionId | undefined): void {
    this.region = region;
    this.compositeur?.setRegion(region);
  }

  /**
   * `tension` sur la carte joue une fois l'air du guet ; `combat` ouvre la musique de
   * bataille à mesure que `force` monte, de 0 à 1.
   */
  intensifier(palier: Intensity, force = 1): void {
    if (palier === this.palier && force === this.force) return;
    const avant = this.palier;
    this.palier = palier;
    this.compositeur?.setIntensity(palier);
    this.force = force;
    this.teinter(3);
    const t = this.graph.now();
    if (palier !== 'tension' || avant !== 'calme' || this.joue !== 'aventure' || this.muet || t - this.guet < REPOS_DU_GUET) return;
    this.guet = t;
    this.marquer();
    this.taire(1.2);
    void this.lancer('guet', 0, 0.05);
  }

  /** Le curseur du joueur : à zéro, rien ne joue ni ne se télécharge. */
  doser(volume: number): void {
    if (volume === 0) this.taire(0.05);
    else if (this.joue && !this.actuelle && !this.minuteur && !this.vise && !this.compositeur?.current) this.suivant(0.4);
  }

  endormir(): void {
    this.endormi = true;
    /* après le fondu de la sortie */
    setTimeout(() => {
      if (this.endormi) for (const p of this.platines) p.el.pause();
    }, 280);
    this.compositeur?.suspend();
    if (this.minuteur) clearTimeout(this.minuteur);
  }

  reveiller(): void {
    this.endormi = false;
    this.relancer();
    this.compositeur?.resume();
    if (this.minuteur) this.attendre(6);
  }

  dispose(): void {
    this.taire(0);
    this.joue = null;
    this.compositeur?.dispose();
    for (const p of this.platines) {
      p.el.pause();
      p.el.removeAttribute('src');
    }
    for (const f of this.fichiers.values()) void f.then((url) => url && URL.revokeObjectURL(url));
    this.fichiers.clear();
  }

  /* ---------------------------------------------------------------- */

  private get muet(): boolean {
    return this.graph.volumes().musique === 0;
  }

  private marquer(): void {
    const p = this.actuelle;
    if (!p?.morceau || p.morceau === 'guet' || p.el.ended) return;
    this.marque = p.el.duration - p.el.currentTime > 20 ? { morceau: p.morceau, a: Math.max(0, p.el.currentTime - 1) } : null;
  }

  /** Éteint tout ce qui joue et périme tout ce qui arrive. */
  private taire(fondu: number): void {
    this.jeton += 1;
    this.vise = null;
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = null;
    for (const p of this.platines) if (!p.el.paused) this.eteindre(p, fondu);
    this.actuelle = null;
    this.compositeur?.stop(fondu * 1000);
  }

  private eteindre(p: Platine, fondu: number): void {
    const t = this.graph.now();
    const g = p.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fondu);
    p.libre = t + fondu;
    const { morceau } = p;
    setTimeout(() => {
      if (p !== this.actuelle && p.morceau === morceau) p.el.pause();
    }, fondu * 1000 + 120);
  }

  private attendre(secondes: number): void {
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => {
      this.minuteur = null;
      this.suivant(0.4);
    }, secondes * 1000);
  }

  /** Reprend où la carte s'était tue, sinon choisit : l'air du pays, puis celui qu'on n'a pas entendu depuis le plus longtemps. */
  private suivant(fondu: number): void {
    if (!this.joue || this.muet) return;
    const { marque } = this;
    if (this.joue === 'aventure' && marque) {
      this.marque = null;
      return void this.lancer(marque.morceau, marque.a, 2);
    }
    const { morceaux } = PROGRAMMES[this.joue];
    const autres = morceaux.length > 1 ? morceaux.filter((m) => m !== this.entendus.at(-1)) : morceaux;
    const prefere = this.region && PREFERE[this.region];
    const age = (m: Morceau): number => this.entendus.indexOf(m);
    const choix = prefere && autres.includes(prefere) ? prefere : [...autres].sort((x, y) => age(x) - age(y) || Math.random() - 0.5)[0];
    void this.lancer(choix as Morceau, 0, fondu);
  }

  private async lancer(morceau: Morceau, a: number, fondu: number): Promise<void> {
    const jeton = (this.jeton += 1);
    const perime = (): boolean => jeton !== this.jeton;
    this.vise = morceau;
    const patience = setTimeout(() => !perime() && this.secourir(), PATIENCE_MS);
    const url = this.platines.length > 0 ? await this.chercher(morceau) : null;
    clearTimeout(patience);
    if (perime()) return;
    if (url === null) {
      this.vise = null;
      return morceau === 'guet' ? this.suivant(2) : this.secourir();
    }
    const p = this.platines.filter((x) => x !== this.actuelle).sort((x, y) => x.libre - y.libre)[0] as Platine;
    /* la platine finit peut-être encore le fondu d'avant : on l'abrège, sans la couper net */
    if (this.graph.now() < p.libre) {
      this.eteindre(p, 0.06);
      await dormir(80);
      if (perime()) return;
    }
    p.el.src = url;
    p.morceau = morceau;
    p.depart = a;
    p.el.onloadedmetadata = a > 0 ? () => void (p.el.currentTime = a) : null;
    this.actuelle = p;
    this.vise = null;
    this.entendus = [...this.entendus.filter((m) => m !== morceau), morceau];
    const t = this.graph.now();
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(0, t);
    p.gain.gain.linearRampToValueAtTime(GAIN, t + Math.max(0.02, fondu));
    this.compositeur?.stop(1800);
    if (this.endormi) return;
    /* refusé hors d'un geste : le prochain geste relancera */
    await p.el.play().then(() => this.redemandes.delete(morceau), () => undefined);
    if (this.joue === 'aventure') for (const m of ['guet', 'bataille'] as const) void this.chercher(m);
  }

  private secourir(): void {
    if (!this.joue) return;
    this.compositeur ??= new Composer(this.graph);
    this.compositeur.setIntensity(this.palier);
    this.compositeur.play(this.joue === 'siege' ? 'combat' : this.joue, this.region);
  }

  /**
   * Fichier abîmé, ou perdu : Safari oublie parfois ceux qu'on garde quand la page dort
   * longtemps. On le redemande une fois ; s'il échoue encore, le compositeur prend la relève.
   */
  private illisible(p: Platine): void {
    const { morceau } = p;
    if (p !== this.actuelle || !morceau) return;
    const a = p.el.currentTime || p.depart;
    this.actuelle = null;
    this.fichiers.delete(morceau);
    if (this.redemandes.has(morceau)) return this.secourir();
    this.redemandes.add(morceau);
    void this.lancer(morceau, a, 0.4);
  }

  /** Les batailles s'enchaînent sans trou : la reprise part pendant que la fin résonne. */
  private surveiller(p: Platine): void {
    if (p !== this.actuelle || !this.joue || this.vise) return;
    const pause = PROGRAMMES[this.joue].pause;
    if (!pause || pause[0] >= 0 || !(p.el.duration - p.el.currentTime < -pause[0])) return;
    this.suivant(0.05);
  }

  private fini(p: Platine): void {
    if (p !== this.actuelle || !p.morceau) return;
    const guet = p.morceau === 'guet';
    this.actuelle = null;
    if (!this.joue) return;
    const { pause } = PROGRAMMES[this.joue];
    if (pause) this.attendre(guet ? 4 : Math.max(0, hasard(pause)));
    else this.joue = null;
  }

  /** Le fichier d'un morceau, comprimé ; un seul téléchargement à la fois. */
  private chercher(morceau: Morceau): Promise<string | null> {
    const connu = this.fichiers.get(morceau);
    if (connu) {
      this.fichiers.delete(morceau);
      this.fichiers.set(morceau, connu);
      return connu;
    }
    const promesse = this.file.then(async () => {
      try {
        const r = await fetch(`/son/musique/${morceau}.mp3`, { priority: 'low' });
        if (!r.ok) throw new Error(String(r.status));
        return URL.createObjectURL(await r.blob());
      } catch {
        this.fichiers.delete(morceau);
        return null;
      }
    });
    this.file = promesse;
    this.fichiers.set(morceau, promesse);
    for (const [vieux, f] of [...this.fichiers].slice(0, -GARDES)) {
      if (this.platines.some((p) => p.morceau === vieux)) continue;
      this.fichiers.delete(vieux);
      void f.then((url) => url && URL.revokeObjectURL(url));
    }
    return promesse;
  }

  /** La bataille s'ouvre sourde et s'éclaircit ; partout ailleurs, la musique est entière. */
  private teinter(duree: number): void {
    const guerre = this.joue === 'combat' || this.joue === 'siege';
    const f = guerre ? Math.min(1, Math.max(0, this.force)) : 1;
    const t = this.graph.now();
    this.filtre.frequency.cancelScheduledValues(t);
    this.sortie.gain.cancelScheduledValues(t);
    this.filtre.frequency.setTargetAtTime(2600 * (18000 / 2600) ** f, t, duree / 3);
    this.sortie.gain.setTargetAtTime(guerre ? 0.72 + 0.4 * f : 1, t, duree / 3);
  }
}
