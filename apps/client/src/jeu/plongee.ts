/**
 * De la carte au champ de bataille sans quitter le pays : la vue fond sur le lieu du combat, se fige,
 * et la bataille se lève derrière cette dernière image. Sans carte sous les yeux, ou pour qui a demandé
 * moins de mouvement, le voile de toujours.
 */
import type { MapCoord } from '@auvergne/engine';
import type { SceneAventure } from '../carte/aventure.js';
import type { Moteur } from '../rendu/moteur.js';

const DESCENTE = 0.75;
const FONDU = 0.25;
/** au-delà, on ne traverse pas le pays : on se pose d'abord au-dessus */
const LOIN = 14;

/** Rend de quoi lever le rideau, une fois la bataille en place dessous ; `duree` : celle du voile, s'il a servi. */
export async function plonger(moteur: Moteur, carte: SceneAventure | null, ici: MapCoord): Promise<(duree: number) => Promise<void>> {
  const depart = moteur.tableau;
  if (!carte || depart !== carte || document.documentElement.dataset['animations'] === 'reduites') {
    await moteur.voiler(1, 0.4);
    /* parti entre-temps : c'est l'accueil qui est à l'écran */
    if (moteur.tableau === depart) moteur.reposer();
    return (duree) => moteur.voiler(0, duree);
  }
  const { cam } = carte;
  const { recul } = cam;
  const [x, z] = [ici.col + 0.5, ici.row + 0.5];
  const passer = (): void => cam.interrompre();
  addEventListener('pointerdown', passer, true);
  if (Math.hypot(cam.cible.x - x, cam.cible.z - z) > LOIN) cam.placer(x, z, recul);
  /* une machine lente, ou une partie quittée en plein vol : on n'attend pas la fin du voyage */
  await Promise.race([cam.voler(x, z, cam.min * 0.7, DESCENTE), new Promise((r) => setTimeout(r, DESCENTE * 2000))]);
  removeEventListener('pointerdown', passer, true);
  cam.interrompre();
  if (moteur.tableau !== carte) return (duree) => moteur.voiler(0, duree);
  const calque = figer(moteur);
  moteur.reposer();
  cam.placer(x, z, recul);
  return async () => {
    /* une image de la bataille est peinte avant que le calque ne s'efface */
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const fin = { opacity: 0, transform: 'scale(1.12)' };
    await calque.animate([{ opacity: 1, transform: 'none' }, fin], { duration: FONDU * 1000, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => undefined);
    calque.remove();
  };
}

/** La dernière image de la carte, posée sur le canevas et sous l'interface ; un peu moins fine, elle ne fait que passer. */
function figer(moteur: Moteur): HTMLCanvasElement {
  const c = moteur.canevas;
  const calque = document.createElement('canvas');
  const k = Math.min(1, 900 / Math.max(c.width, c.height));
  calque.width = Math.round(c.width * k);
  calque.height = Math.round(c.height * k);
  calque.className = 'plongee';
  calque.setAttribute('aria-hidden', 'true');
  /* le canevas s'efface dès l'image rendue : on la reprend dans le même souffle */
  moteur.image(0);
  calque.getContext('2d')?.drawImage(c, 0, 0, calque.width, calque.height);
  c.after(calque);
  return calque;
}
