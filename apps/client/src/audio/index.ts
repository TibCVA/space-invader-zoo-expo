/**
 * Moteur audio — façade publique.
 *
 * Contrat imposé par `docs/02-API.md`. La musique (`musique.ts`), la nature
 * (`ambience.ts`) et les bruits du monde (`prises.ts`) sont enregistrés ; l'interface
 * et les replis sont synthétisés en WebAudio.
 *
 * Trois garanties tenues par cette classe :
 *  1. **Aucune exception ne remonte à l'appelant.** Si WebAudio est absent,
 *     refusé ou en panne, le moteur bascule en mode silencieux et toutes les
 *     méthodes deviennent des sans-effet. L'interface n'a jamais à s'en soucier.
 *  2. **Le son s'ouvre sur un geste.** Rien n'est créé à l'import du module ;
 *     `init()` est à rappeler à chaque clic ou touche. Thème, ambiance et
 *     intensité demandés avant sont mémorisés puis appliqués ; un effet, lui,
 *     n'a de sens que sur le moment : il est perdu.
 *  3. **Tout se tait proprement en arrière-plan.** Passage d'onglet, mise en
 *     veille, appel : la sortie descend en fondu, la planification s'arrête, et
 *     tout reprend au retour, au plus tard au premier geste.
 */

import {
  BUS_NAMES,
  DEFAULT_VOLUMES,
  STORAGE_KEY,
  createAudioGraph,
  isAudioSupported,
  loadVolumes,
  saveVolumes,
  type AudioGraph,
  type BusName,
  type BusVolumes,
} from './context.js';
import { AmbienceController, type Decor, type Nappe } from './ambience.js';
import { Musique, type CleTheme } from './musique.js';
import { PUBLIQUE } from '../edition/index.js';
import { DE_MELEE, DE_SIEGE } from './prises.js';
import { SfxPlayer, type OptionsEffet, type SfxKey } from './sfx.js';
import type { Intensity } from './themes.js';
import type { RegionId } from '@auvergne/engine';

export type { OptionsEffet, SfxKey } from './sfx.js';
export type { Decor, Nappe, Passage } from './ambience.js';
export type { CleTheme } from './musique.js';
export type { BusName, BusVolumes } from './context.js';
export type { Intensity, ThemeKey, ThemeDef, RegionColour } from './themes.js';
export { THEMES, THEME_KEYS, REGION_COLOURS } from './themes.js';
export { SFX_KEYS, SFX_LABELS } from './sfx.js';
export { STORAGE_KEY, DEFAULT_VOLUMES } from './context.js';
export {
  MODES,
  MODE_LABELS,
  CADENCES,
  RHYTHMS,
  generateMelody,
  scale,
  chord,
  progression,
} from './theory.js';
export { INSTRUMENT_NAMES, INSTRUMENT_LABELS } from './instruments.js';

interface PendingState {
  theme: CleTheme | null;
  region: RegionId | undefined;
  ambience: Decor | null;
  intensity: Intensity;
}

/**
 * Moteur audio du jeu. Instance unique, obtenue par `AudioEngine.get()`.
 */
export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private graph: AudioGraph | null = null;
  private musique: Musique | null = null;
  private sfxPlayer: SfxPlayer | null = null;
  private ambienceController: AmbienceController | null = null;

  private volumes: BusVolumes = loadVolumes();
  private initPromise: Promise<void> | null = null;
  private silent = false;
  private hidden = false;
  private listenersBound = false;
  private demarre = false;

  private readonly pending: PendingState = {
    theme: null,
    region: undefined,
    ambience: null,
    intensity: 'calme',
  };

  private readonly onVisibility = (): void => {
    try {
      if (typeof document === 'undefined') return;
      const nowHidden = document.visibilityState === 'hidden';
      if (nowHidden === this.hidden) return;
      this.hidden = nowHidden;
      if (nowHidden) this.goBackground();
      else this.goForeground();
    } catch {
      /* rien ne doit remonter */
    }
  };

  private readonly onFocus = (): void => {
    // Certains navigateurs mobiles ne signalent pas la visibilité : le retour
    // du focus sert de second filet.
    if (this.hidden) return;
    this.graph?.resume().catch(() => undefined);
  };

  /** Un appel téléphonique arrête le contexte et la musique ; Safari ne relance que le premier. */
  private readonly onEtat = (): void => {
    if (this.graph?.ctx.state === 'running' && !this.hidden) this.musique?.relancer();
  };

  private constructor() {
    /* usage exclusif par get() */
  }

  /** Instance unique. */
  static get(): AudioEngine {
    if (!AudioEngine.instance) AudioEngine.instance = new AudioEngine();
    return AudioEngine.instance;
  }

  /** Vrai quand le son est réellement disponible et actif. */
  get ready(): boolean {
    return this.graph !== null && !this.silent;
  }

  /** Vrai si WebAudio est indisponible : le moteur se tait sans se plaindre. */
  get silentMode(): boolean {
    return this.silent;
  }

  /** Volumes courants des trois bus, 0–100. */
  getVolumes(): BusVolumes {
    return { ...this.volumes };
  }

  /**
   * Crée l'`AudioContext` et démarre le moteur.
   * **À rappeler à chaque geste du joueur** : c'est le geste qui met le contexte
   * en route, la première fois comme après une coupure du navigateur.
   */
  async init(): Promise<void> {
    if (this.graph) {
      // Avant toute attente : le droit de jouer se perd avec le geste.
      this.musique?.geste();
      await this.graph.resume();
      this.demarrer(this.graph);
      return;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      if (!isAudioSupported()) {
        this.silent = true;
        return;
      }
      let graph: AudioGraph | null = null;
      try {
        graph = await createAudioGraph(this.volumes);
      } catch {
        graph = null;
      }
      if (!graph) {
        this.silent = true;
        return;
      }
      this.graph = graph;
      this.silent = false;
      this.sfxPlayer = new SfxPlayer(graph);
      this.musique = new Musique(graph);
      this.musique.geste();
      this.bindListeners();
      // Sans attendre : hors d'un geste, `resume()` reste en suspens, et `init()`
      // doit pouvoir être rappelé par le geste qui le débloquera.
      void graph.resume().then(() => this.demarrer(graph));
    })();

    try {
      await this.initPromise;
    } catch {
      this.silent = true;
    } finally {
      this.initPromise = null;
    }
  }

  /** Une fois le contexte en route : musique, ambiance, enregistrements. Idempotent. */
  private demarrer(graph: AudioGraph): void {
    if (this.demarre || this.graph !== graph || graph.ctx.state !== 'running') return;
    this.demarre = true;
    this.ambienceController = new AmbienceController(graph);
    if (this.volumes.effets > 0) void this.chargerLesPrises();

    // Consignes reçues avant le premier geste.
    if (this.pending.theme) this.musique?.jouer(this.pending.theme, this.pending.region);
    this.musique?.intensifier(this.pending.intensity);
    this.ambienceController.regler(this.pending.ambience);
  }

  /** La démo s'ouvre sur une bataille : ce qu'on y entend passe devant les bruits de la carte. */
  private async chargerLesPrises(): Promise<void> {
    if (PUBLIQUE && this.pending.theme === 'siege') await this.sfxPlayer?.preparer([...DE_SIEGE, ...DE_MELEE]);
    await this.sfxPlayer?.charger();
  }

  /** Règle le volume d'un bus, 0–100. Mémorisé sous `auvergne.audio`. */
  setBus(bus: BusName, volume0to100: number): void {
    if (!BUS_NAMES.includes(bus)) return;
    const value = Math.min(100, Math.max(0, Math.round(volume0to100)));
    this.volumes = { ...this.volumes, [bus]: value };
    if (!this.graph) return saveVolumes(this.volumes);
    this.graph.setBusVolume(bus, value);
    if (!this.demarre) return;
    if (bus === 'musique') this.musique?.doser(value);
    else if (bus === 'ambiance') this.ambienceController?.volume(value);
    else if (value > 0) void this.sfxPlayer?.charger();
  }

  /** Lance un thème. Un pays n'en change pas la musique : il choisit le prochain morceau. */
  playTheme(theme: CleTheme, region: RegionId | undefined = this.pending.region): void {
    this.pending.theme = theme;
    this.pending.region = region;
    if (!this.demarre) return;
    this.musique?.jouer(theme, region);
    if (theme === 'siege' && this.volumes.effets > 0) void this.sfxPlayer?.preparer(DE_SIEGE);
  }

  /** Éteint la musique en fondu. */
  stopTheme(fadeMs = 1600): void {
    this.pending.theme = null;
    this.musique?.arreter(fadeMs / 1000);
  }

  /** Joue un effet. Coût négligeable, jusqu'à douze effets simultanés, gros coups en plus. */
  sfx(key: SfxKey, options?: OptionsEffet): void {
    if (!this.sfxPlayer || this.hidden) return;
    // Avant le premier geste ou pendant un appel, l'horloge du contexte est figée : tout ce
    // qu'on y poserait partirait d'un coup au réveil. L'effet est perdu, jamais mis en attente.
    if (this.graph?.ctx.state !== 'running') return;
    try {
      this.sfxPlayer.play(key, options);
    } catch {
      /* rien ne doit remonter */
    }
  }

  /** Ce qu'on entend du pays : boucles dosées et bruits de passage. `null` fait le silence. */
  ambience(decor: Decor | null): void {
    this.pending.ambience = decor;
    this.ambienceController?.regler(decor);
  }

  /**
   * Palier de la musique : `calme` hors danger, `tension` quand un rival approche,
   * `combat` pendant une bataille, où `force` monte de 0 à 1 avec les pertes.
   */
  setIntensity(intensity: Intensity, force?: number): void {
    this.pending.intensity = intensity;
    if (this.demarre) this.musique?.intensifier(intensity, force);
  }

  /** Le pays qu'on regarde. */
  setRegion(region: RegionId | undefined): void {
    this.pending.region = region;
    this.musique?.situer(region);
  }

  /** Thème en cours, ou `null`. */
  get theme(): CleTheme | null {
    return this.musique?.theme ?? null;
  }

  /** Nappes d'ambiance en cours. */
  get nappes(): Nappe[] {
    return this.ambienceController?.nappes ?? [];
  }

  /**
   * Ferme le moteur et libère le contexte. Utile aux tests et aux pages de
   * démonstration ; le jeu n'en a pas besoin.
   */
  async dispose(): Promise<void> {
    this.unbindListeners();
    try {
      this.musique?.dispose();
      this.ambienceController?.dispose();
    } catch {
      /* rien ne doit remonter */
    }
    this.musique = null;
    this.demarre = false;
    this.sfxPlayer = null;
    this.ambienceController = null;
    const graph = this.graph;
    this.graph = null;
    if (graph) await graph.close();
  }

  /* ---------------------------------------------------------------- */

  private goBackground(): void {
    try {
      this.graph?.mute(260);
      this.musique?.endormir();
      this.ambienceController?.suspend();
      // Le contexte est suspendu après le fondu : rien ne claque.
      setTimeout(() => {
        if (this.hidden) this.graph?.suspend().catch(() => undefined);
      }, 320);
    } catch {
      /* rien ne doit remonter */
    }
  }

  private goForeground(): void {
    try {
      const graph = this.graph;
      if (!graph) return;
      void graph.resume().then(() => {
        if (this.hidden) return;
        graph.unmute(420);
        this.musique?.reveiller();
        this.ambienceController?.resume();
      });
    } catch {
      /* rien ne doit remonter */
    }
  }

  private bindListeners(): void {
    if (this.listenersBound) return;
    try {
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', this.onVisibility);
        this.hidden = document.visibilityState === 'hidden';
      }
      if (this.graph) this.graph.ctx.onstatechange = this.onEtat;
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('focus', this.onFocus);
      }
      this.listenersBound = true;
    } catch {
      /* environnement sans DOM : rien à faire */
    }
  }

  private unbindListeners(): void {
    if (!this.listenersBound) return;
    try {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', this.onFocus);
      }
    } catch {
      /* rien à faire */
    }
    this.listenersBound = false;
  }
}

/** Raccourci pratique pour les vues : `audio().sfx('clic')`. */
export function audio(): AudioEngine {
  return AudioEngine.get();
}

/** Volumes mémorisés, lisibles avant toute initialisation (écran d'options). */
export function storedVolumes(): BusVolumes {
  return loadVolumes();
}

export { DEFAULT_VOLUMES as VOLUMES_PAR_DEFAUT, STORAGE_KEY as CLEF_STOCKAGE_AUDIO };
