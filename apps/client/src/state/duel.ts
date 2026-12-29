/**
 * Une bataille entre deux cousins, chacun devant son écran : ce que le serveur en dit, tel que l'interface le lit.
 * Rien hors ligne, où l'ordinateur mène seul le camp d'en face.
 */
import { activeUnit, type CombatAction, type CombatState } from '@auvergne/engine';
import { DEFENSE, type PartyDefense } from '@auvergne/protocol';
import { magasin } from '../ui/magasin.js';

export interface Duel {
  combat: string;
  /** mon camp : 0 j'attaque, 1 on m'attaque */
  camp: 0 | 1;
  etat: PartyDefense['etat'];
  /** le prénom de l'autre */
  autre: string;
  /** l'attaqué est devant son écran */
  present: boolean;
  /** depuis quand on attend, à l'horloge d'ici */
  depuis: number;
}

export const duel = magasin<{ d: Duel | null }>({ d: null });

/** L'attaqué mène ses troupes en personne ; sinon ses capitaines s'en chargent, sur l'écran de l'attaquant. */
export const enPersonne = (d: Duel | null): boolean => d !== null && (d.etat === 'range' || d.etat === 'tient');

/** Un peu plus que le serveur, dont l'horloge fait foi : partir trop tôt, c'est se faire refuser l'ordre. */
const MARGE = 1_200;
/** Combien de temps l'attaquant doit encore laisser à l'attaqué, en millisecondes ; 0, il peut y aller. */
export function patience(d: Duel, maintenant = Date.now()): number {
  const delai = d.etat === 'appel' ? (d.present ? DEFENSE.appelMs : 0) : d.etat === 'range' ? DEFENSE.rangementMs : d.etat === 'tient' ? DEFENSE.coupMs : 0;
  return delai === 0 ? 0 : Math.max(0, d.depuis + delai + MARGE - maintenant);
}

/** J'attaque et je viens de donner un ordre : les délais repartent d'ici, sans attendre que le serveur le dise. */
export function noterMonOrdre(avant: CombatState, a: CombatAction): void {
  const { d } = duel.lire();
  if (!d || d.camp !== 0 || !enPersonne(d) || a.kind === 'place' || a.kind === 'aim') return;
  const relais = !avant.placement && activeUnit(avant)?.side === 1;
  duel.poser({ d: { ...d, etat: relais ? 'appel' : 'tient', depuis: Date.now() } });
}
