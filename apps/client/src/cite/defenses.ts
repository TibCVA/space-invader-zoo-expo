/** Ce qu'un ouvrage de défense change vraiment le jour du siège, chiffré par les règles du moteur. */
import { BUILDINGS } from '@auvergne/content';
import { COMBAT_TUNING, townFortification, type BuildingId, type TownState } from '@auvergne/engine';

type Bourg = Pick<TownState, 'built' | 'faction'>;

const place = (built: readonly string[]): { walls: number; towers: number } => townFortification({ built } as unknown as TownState);
/** Deux tours au plus : au-delà, elles tirent et tiennent comme trois ou comme quatre. Les parties les plus anciennes en dressent vraiment quatre. */
const tours = (n: number, avant: number, deux: boolean): string => {
  if (deux && n > 2) return avant >= 2 ? `tours plus fortes de ${Math.round((n / avant - 1) * 100)} %` : `2 tours qui tirent comme ${n}`;
  return (n > 1 ? `${n} tours qui tirent` : '1 tour qui tire') + (avant ? ` au lieu ${avant > 1 ? `de ${avant}` : 'd’une'}` : '');
};

/**
 * Une ligne. À bâtir : ce qui s'ajoute à ce que la cité `t` a déjà (sans elle, à ce que l'ouvrage
 * demande d'abord) ; vide si elle a déjà mieux. Déjà bâti : ce qui attend l'assiégeant.
 */
export function apportDeDefense(id: BuildingId, t?: Bourg, deuxTours = true): string {
  const g = BUILDINGS[id]?.grants.find((x) => x.kind === 'defense');
  if (g?.kind !== 'defense') return '';
  const debout = Boolean(t?.built.includes(id));
  const avant = debout ? { walls: 0, towers: 0 } : place(t?.built ?? BUILDINGS[id]!.requires);
  const dit: string[] = [];
  if (!avant.walls) dit.push(g.walls > 1 ? 'mur de pierre à enfoncer' : debout ? 'palissade à enfoncer' : 'un mur de bois à enfoncer avant d’entrer');
  else if (g.walls > avant.walls) {
    const [a, b] = [avant.walls, g.walls].map((n) => COMBAT_TUNING.wallTierBp[n - 1]!) as [number, number];
    dit.push(`mur plus solide de ${Math.round((b / a - 1) * 100)} %`);
  }
  if (g.walls > 1 && avant.walls < 2) dit.push(t?.faction === 'ermitage' ? 'haie d’épines qui blesse' : 'fossé qui blesse');
  if (g.towers > avant.towers) dit.push(tours(g.towers, avant.towers, deuxTours));
  const l = dit.join(', ');
  return l && l[0]!.toUpperCase() + l.slice(1);
}
