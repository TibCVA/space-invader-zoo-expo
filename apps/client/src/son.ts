/** Le son : une façade posée tout de suite, le vrai moteur chargé au premier besoin. */
import { fournirMoteurAudio, type MoteurAudio } from './landing/audio-bridge.js';

let audioBranche = false;
let moteurAudioReel: MoteurAudio | null = null;
let chargementAudio: Promise<MoteurAudio | null> | null = null;

/**
 * Charge le module audio, une seule fois. Le spécificateur est écrit en clair :
 * le bundler en fait un fragment, et l'adresse résolue est la bonne en
 * production. Aucun `AudioContext` n'est créé — `AudioEngine.get()` attend
 * `init()`, lui-même déclenché par le premier geste du joueur.
 */
async function chargerAudio(): Promise<MoteurAudio | null> {
  chargementAudio ??= import('./audio/index.js')
    .then((module): MoteurAudio | null => {
      moteurAudioReel = module.AudioEngine.get();
      return moteurAudioReel;
    })
    .catch((): null => {
      /* Le jeu doit rester parfaitement jouable en silence. */
      chargementAudio = null;
      return null;
    });
  return chargementAudio;
}

/** Exécute l'ordre tout de suite si le moteur est là, sinon dès qu'il arrive. */
function differer(ordre: (moteur: MoteurAudio) => void): void {
  if (moteurAudioReel) {
    try {
      ordre(moteurAudioReel);
    } catch {
      /* Un son raté n'interrompt jamais une interaction. */
    }
    return;
  }
  void chargerAudio().then((moteur) => {
    if (!moteur) return;
    try {
      ordre(moteur);
    } catch {
      /* Sans conséquence. */
    }
  });
}

/**
 * Façade posée **synchroniquement** sur le pont audio de la page d'accueil.
 *
 * Le pont a trois canaux : moteur injecté, `globalThis.AuvergneAudio`, puis —
 * en dernier ressort — un import à spécificateur calculé que le bundler laisse
 * tel quel. Ce troisième canaux échoue en production (`GET /audio/index.js`
 * → 404 dans le journal de la console). Injecter cette façade dès la première
 * ligne de `amorcer()` ferme la course : le pont prend toujours le canal n°1,
 * et le vrai module n'est téléchargé qu'au premier son demandé.
 */
const FACADE_AUDIO: MoteurAudio = {
  get ready(): boolean {
    return moteurAudioReel?.ready ?? false;
  },
  async init(): Promise<void> {
    const moteur = await chargerAudio();
    if (moteur) await moteur.init();
  },
  setBus(bus, volume): void {
    differer((m) => m.setBus(bus, volume));
  },
  playTheme(theme, region): void {
    differer((m) => m.playTheme(theme, region));
  },
  stopTheme(fadeMs): void {
    differer((m) => m.stopTheme(fadeMs));
  },
  sfx(key, options): void {
    differer((m) => m.sfx(key, options));
  },
  ambience(decor): void {
    differer((m) => m.ambience(decor));
  },
  setRegion(region): void {
    differer((m) => m.setRegion(region));
  },
  setIntensity(palier, force): void {
    differer((m) => m.setIntensity(palier, force));
  },
};

/** Branche la façade audio sur le pont de la page d'accueil. Idempotent. */
export function brancherAudio(): void {
  if (audioBranche) return;
  audioBranche = true;
  fournirMoteurAudio(FACADE_AUDIO);
}

