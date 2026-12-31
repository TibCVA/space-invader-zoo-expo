/**
 * AGIR SUR PLACE — la revisite de HMM3 (la barre Espace), injouable jusqu'ici.
 *
 * `HeroInteract` n'était émise nulle part. Les interactions AU PASSAGE
 * marchent toutes seules (`core/movement.ts` les déclenche à chaque pas) ;
 * ce qui manquait, c'est agir SANS bouger : le héros campé sur l'auberge
 * quand la semaine tourne, le moulin sous ses pieds au lundi.
 *
 * Le bouton ne s'offre que là où il donne quelque chose : un lieu fini, ou qui
 * ne revient que lundi, n'invite plus à rien. Le moteur reste juge du fond.
 */
import { etatDuLieu, heroStats, sameCoord } from '@auvergne/engine';
import type { EtatDuLieu, GameState, HeroInstance, MapObject, WorldMap } from '@auvergne/engine';

export interface Revisite {
  readonly possible: boolean;
  /** pourquoi le bouton ne se montre pas — pour les gardes, pas pour l'écran */
  readonly raison: 'ok' | 'ailleurs' | 'epuise' | 'garde' | 'personne' | 'fait';
}

/** On y retourne même sans rien y gagner de neuf : des capitaines à engager, du mana à reprendre, un prix à relire. */
function encoreUtile(game: GameState, h: HeroInstance, o: MapObject, e: EtatDuLieu | null): boolean {
  if (o.kind === 'auberge' || o.kind === 'temple') return true;
  if (o.kind === 'sanctuaire') return h.mana < heroStats(game, h).manaMax;
  return e?.statut === 'empeche' && (o.kind === 'ecole' || o.kind === 'cartographe' || o.kind === 'marche_noir' || o.kind === 'quete');
}

export function revisiteDe(
  game: GameState,
  heros: HeroInstance | null,
  objet: MapObject,
  monde: WorldMap,
): Revisite {
  if (!heros) return { possible: false, raison: 'personne' };
  if (!sameCoord(heros.at, objet.entrance)) return { possible: false, raison: 'ailleurs' };
  if (objet.spent) return { possible: false, raison: 'epuise' };
  if (objet.guard && objet.guard.length > 0) return { possible: false, raison: 'garde' };
  const e = etatDuLieu(game, monde, objet, heros.owner, heros);
  const donne = e?.statut === 'a_faire' || e?.statut === 'a_rival' || e?.statut === 'passage';
  if (!donne && !encoreUtile(game, heros, objet, e)) return { possible: false, raison: 'fait' };
  return { possible: true, raison: 'ok' };
}
