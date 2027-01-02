/**
 * La démo s'ouvre sur un siège, pas sur la carte : c'est lui qu'on va chercher pendant que l'inconnu lit l'accueil,
 * avec les fonctions mêmes qui le chargeront (comme carte/avance.ts pour la carte). Une panne ici ne dit rien.
 */
import '../combat/scene.js';
import { chargerNature } from '../combat/decor.js';
import { chargerFeuillage } from '../carte/foret.js';
import { chargerSols } from '../carte/terrain.js';
import { geometrieBatie, matiereBatie } from '../rendu/batisse.js';
import { cavalier } from '../rendu/bestiaire.js';
import { devancerForme } from '../rendu/creature.js';
import { peinture } from '../rendu/figurine.js';
import type { Qualite } from '../rendu/qualite.js';
import { devancerLoup } from '../rendu/refonte/figures.js';
import { loupEnJeu } from '../rendu/refonte/loup.js';
import { ARMEES } from '../state/siege.js';

const TROUPES = [...ARMEES.thomas, ...ARMEES.agathe].map(([c]) => c);
const CHEF = cavalier('thomas', 'granit', true).nom;
/** La cité derrière son mur, la machine, et ce qui borde ce champ-là. */
const BATIS = ['hotel-ville-1', 'cite-taverne', 'cite-marche', 'cite-maison-1', 'cite-maison-2', 'cite-maison-3', 'auberge', 'catapulte', 'catapulte-bras', 'obstacle-fougeres', 'souche-1', 'hetre-2', 'signe-souche'];

/** `presse` : on a déjà cliqué, tout part ensemble ; sinon, rang par rang, sans gêner l'accueil. */
export async function devancerLeSiege(q: Qualite, presse: boolean): Promise<void> {
  const rangs: (() => Promise<unknown>[])[] = [
    () => [chargerSols(q), chargerFeuillage(q)],
    () => [matiereBatie(), chargerNature(q), ...BATIS.map(geometrieBatie)],
    () => [...TROUPES.flatMap((n) => [peinture(n, true), loupEnJeu(n) ? devancerLoup() : devancerForme(n)]), peinture(CHEF, true), devancerForme(CHEF)],
  ];
  for (const r of rangs) {
    const la = Promise.allSettled(r());
    if (!presse) await la;
  }
}
