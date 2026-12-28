/**
 * Le pays qu'on entend : `public/son/nature/`, sources et licences dans docs/SONS.md.
 *
 * Un décor, ce sont des nappes, boucles qu'on dose et qui se fondent l'une dans l'autre,
 * et des passages, bruits qu'on n'entend que de loin en loin : une chouette, une cloche.
 * Tout se télécharge et se décode à la demande, à 24 kHz, et peu de fichiers restent en
 * mémoire. Un fichier perdu se tait.
 */

import type { AudioGraph } from './context.js';

/** Longueur exacte de chaque boucle, en secondes ; le fichier déborde de part et d'autre. */
export const NAPPES = { foret: 24, nuit: 24, prairie: 24, monts: 24, ruisseau: 24, etang: 18, pluie: 18, bourg: 24, melee: 18 } as const;
export type Nappe = keyof typeof NAPPES;

/** Variantes de chaque passage. */
export const PASSAGES = {
  chouette: 2,
  hibou: 1,
  loup: 1,
  alouette: 1,
  corbeau: 2,
  coq: 1,
  cloches: 2,
  troupeau: 2,
  estive: 1,
  forge: 2,
  moulin: 1,
  grincement: 1,
  tambours: 1,
} as const;
export type Passage = keyof typeof PASSAGES;

export interface Decor {
  /** Doses de 0 à 1. */
  readonly nappes: Readonly<Partial<Record<Nappe, number>>>;
  readonly passages?: readonly Passage[];
  /** Silence entre deux passages, en secondes. */
  readonly attente?: readonly [number, number];
}

export function fichiersDuPassage(p: Passage): string[] {
  const n = PASSAGES[p];
  return n === 1 ? [p] : Array.from({ length: n }, (_, i) => `${p}-${i + 1}`);
}

const TAUX = 24000;
/** On n'entre pas dans la boucle au ras du fichier : certains décodeurs laissent un silence en tête. */
const ENTREE = 0.12;
/** Les nappes sont à -26 LUFS, les passages à -16 : les uns et les autres se tiennent sous la musique. */
const GAIN_NAPPE = 5.5;
const GAIN_PASSAGE = 1.4;
const ATTENTE: readonly [number, number] = [16, 40];
const TAMPONS_GARDES = 6;

interface Voix {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

export class AmbienceController {
  private decor: Decor | null = null;
  private clef = 'null';
  private readonly voix = new Map<Nappe, Voix>();
  private readonly tampons = new Map<string, Promise<AudioBuffer | null>>();
  private decodeur: BaseAudioContext | null = null;
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private dernier: string | null = null;

  constructor(private readonly graph: AudioGraph) {}

  /** Nappes voulues en ce moment. */
  get nappes(): Nappe[] {
    return Object.keys(this.decor?.nappes ?? {}) as Nappe[];
  }

  /** Fond le décor en cours dans un autre ; `null` fait le silence. Redire le même décor ne coûte rien. */
  regler(decor: Decor | null, fondu = 3): void {
    const clef = JSON.stringify(decor);
    if (clef === this.clef) return;
    this.clef = clef;
    this.decor = decor;
    if (this.graph.volumes().ambiance > 0) this.appliquer(fondu);
  }

  /** Le curseur du joueur : à zéro, rien ne joue ni ne se télécharge. */
  volume(v: number): void {
    if (v === 0) {
      for (const [nappe, voix] of this.voix) this.eteindre(nappe, voix, 0.1);
      this.taire();
    } else if (this.voix.size === 0) this.appliquer(1);
  }

  /** Les nappes se figent avec le contexte ; seuls les passages ont un minuteur. */
  suspend(): void {
    this.taire();
  }

  resume(): void {
    if (this.graph.volumes().ambiance > 0) this.guetter();
  }

  dispose(): void {
    this.taire();
    this.decor = null;
    for (const [nappe, v] of this.voix) this.eteindre(nappe, v, 0);
    this.tampons.clear();
  }

  /* ---------------------------------------------------------------- */

  private appliquer(fondu: number): void {
    for (const [nappe, v] of this.voix) if (!this.dose(nappe)) this.eteindre(nappe, v, fondu);
    for (const nappe of this.nappes) {
      const v = this.voix.get(nappe);
      if (v) this.doser(v, this.dose(nappe), fondu);
      else void this.allumer(nappe, fondu);
    }
    if (!this.minuteur || !this.decor?.passages?.length) this.guetter();
  }

  private dose(nappe: Nappe): number {
    return (this.decor?.nappes[nappe] ?? 0) * GAIN_NAPPE;
  }

  private doser({ gain }: Voix, vise: number, fondu: number): void {
    const t = this.graph.now();
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(vise, t + fondu);
  }

  private async allumer(nappe: Nappe, fondu: number): Promise<void> {
    const tampon = await this.chercher(nappe);
    if (!tampon || this.voix.has(nappe) || !this.dose(nappe) || this.graph.volumes().ambiance === 0) return;
    const { ctx } = this.graph;
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    source.loop = true;
    source.loopStart = ENTREE;
    source.loopEnd = ENTREE + NAPPES[nappe];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.graph.dry.ambiance);
    /* jamais au même endroit : on ne reconnaît pas l'oiseau du début */
    source.start(0, ENTREE + Math.random() * NAPPES[nappe]);
    const v = { source, gain };
    this.voix.set(nappe, v);
    this.doser(v, this.dose(nappe), fondu);
  }

  private eteindre(nappe: Nappe, v: Voix, fondu: number): void {
    this.voix.delete(nappe);
    this.doser(v, 0, fondu);
    v.source.stop(this.graph.now() + fondu + 0.05);
    v.source.onended = () => v.gain.disconnect();
  }

  private taire(): void {
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = null;
  }

  /** Arme le prochain passage. */
  private guetter(): void {
    this.taire();
    if (!this.decor?.passages?.length) return;
    const [a, b] = this.decor.attente ?? ATTENTE;
    this.minuteur = setTimeout(() => {
      void this.passer();
      this.guetter();
    }, (a + Math.random() * (b - a)) * 1000);
  }

  private async passer(): Promise<void> {
    const choix = (this.decor?.passages ?? []).flatMap(fichiersDuPassage);
    const autres = choix.length > 1 ? choix.filter((c) => c !== this.dernier) : choix;
    const nom = autres[Math.floor(Math.random() * autres.length)];
    const tampon = nom && (await this.chercher(nom));
    if (!tampon || !this.minuteur || this.graph.ctx.state !== 'running') return;
    this.dernier = nom;
    const { ctx } = this.graph;
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    const gain = ctx.createGain();
    gain.gain.value = GAIN_PASSAGE * (0.55 + Math.random() * 0.45);
    const cote = ctx.createStereoPanner();
    cote.pan.value = Math.random() * 1.6 - 0.8;
    const lointain = ctx.createGain();
    lointain.gain.value = 0.05;
    source.connect(gain);
    gain.connect(cote);
    cote.connect(this.graph.dry.ambiance);
    cote.connect(lointain);
    lointain.connect(this.graph.wet.ambiance);
    source.start();
    source.onended = () => {
      cote.disconnect();
      lointain.disconnect();
    };
  }

  private chercher(nom: string): Promise<AudioBuffer | null> {
    const connu = this.tampons.get(nom);
    const promesse = connu ?? this.telecharger(nom);
    this.tampons.delete(nom);
    this.tampons.set(nom, promesse);
    for (const vieux of [...this.tampons.keys()].slice(0, -TAMPONS_GARDES)) if (!this.voix.has(vieux as Nappe)) this.tampons.delete(vieux);
    return promesse;
  }

  private async telecharger(nom: string): Promise<AudioBuffer | null> {
    try {
      const r = await fetch(`/son/nature/${nom}.mp3`, { priority: 'low' });
      if (!r.ok) throw new Error(String(r.status));
      const octets = await r.arrayBuffer();
      this.decodeur ??= typeof OfflineAudioContext === 'undefined' ? this.graph.ctx : new OfflineAudioContext(1, 1, TAUX);
      return await this.decodeur.decodeAudioData(octets);
    } catch {
      this.tampons.delete(nom);
      return null;
    }
  }
}
