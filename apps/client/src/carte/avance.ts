/**
 * Prendre de l'avance. Pendant que le joueur lit le menu, on va chercher ce que
 * la carte demandera de toute façon, avec les fonctions mêmes qui le chargent :
 * « Jouer » trouve tout sur place. Rien de neuf à l'écran, rien de plus en
 * mémoire que ce que la carte y mettra. Une panne ici ne dit rien : la carte
 * redemandera elle-même ce qui manque.
 */
import * as THREE from 'three';
import './aventure.js';
import { HERO_LIST } from '@auvergne/content';
import type { FactionId } from '@auvergne/engine';
import { cavalier } from '../rendu/bestiaire.js';
import { devancerForme } from '../rendu/creature.js';
import { geometrieBatie, matiereBatie, NOMS_BATIS } from '../rendu/batisse.js';
import { peinture } from '../rendu/figurine.js';
import { devancerLoup } from '../rendu/refonte/figures.js';
import { loupEnJeu } from '../rendu/refonte/loup.js';
import type { Qualite } from '../rendu/qualite.js';
import { chargerFeuillage } from './foret.js';
import { chargerSols } from './terrain.js';

/** Les modèles qu'on ne croise pas en début de partie : ils viendront à leur heure. */
const RARES = /^(monument-.*|signe-.*|obstacle-.*|demeure|ressource|tente-clef|garde-frontiere|coffre-couvercle|moulin-0-roue|catapulte(-bras)?|taverne|cite-(guilde|marche)|hotel-ville-\d|granit-porte-farges|ermitage-scriptorium|.*-(demeure-[67]|capitole|enceinte-\d|donjon|repaire))$/;
const BETES = ['granit', 'ermitage'].flatMap((clan) => [1, 2, 3, 4, 5, 6, 7].map((n) => `${clan}_t${n}`));
/** Les cavaliers communs, tant qu'il reste un héros sans le sien. */
const COMMUNS = HERO_LIST.filter((h) => h.faction !== 'fades').map((h) => cavalier(h.id, h.faction === 'ermitage' ? 'ermitage' : 'granit', false).nom).filter((n) => !HERO_LIST.some((h) => n === `heros_${h.id}`));

export async function devancerLaCarte(q: Qualite): Promise<void> {
  /* ce qui retient le rideau, puis les lieux, puis leurs gardes */
  await Promise.allSettled([chargerSols(q), chargerFeuillage(q)]);
  await Promise.allSettled([matiereBatie(), ...NOMS_BATIS.filter((n) => !RARES.test(n)).map(geometrieBatie)]);
  await Promise.allSettled([...[...BETES, ...new Set(COMMUNS)].map((n) => peinture(n)), ...BETES.map((n) => (loupEnJeu(n) ? devancerLoup() : devancerForme(n)))]);
}

/** La carte est là, le joueur l'explore : on approche sa cité et le premier champ de bataille. */
export async function devancerLaSuite(q: Qualite, clan: FactionId, portrait: boolean, heure: number): Promise<void> {
  const [{ chargerNature }, { toilesDe }] = await Promise.all([import('../combat/decor.js'), import('../cite/diorama.js'), import('../combat/scene.js'), import('../cite/scene.js')]);
  const { ciels, masque, profondeur } = toilesDe(clan, portrait, heure);
  const images = new THREE.ImageLoader();
  await Promise.allSettled([chargerNature(q), ...NOMS_BATIS.filter((n) => n.startsWith('obstacle-')).map(geometrieBatie), ...[...ciels, masque, profondeur].map((u) => images.loadAsync(u))]);
}
