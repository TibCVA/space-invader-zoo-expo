/** Le réalisateur : il choisit, dans toute une bataille, les quelques coups que la caméra va voir de près. */
import { SPELLS } from '@auvergne/content';
import { unitDef } from '@auvergne/engine';
import type { CombatLogEntry, CombatState } from '@auvergne/engine';

export type GrandCoup = 'final' | 'breche' | 'legende' | 'sort' | 'enorme';

/** Cinq par bataille, dont un gardé pour la fin ; entre deux, on laisse jouer. */
const [MAX, REPOS] = [5, 7];
/** Ce que doit emporter un coup énorme, en part de toute l'armée d'en face. */
const ENORME = 0.2;
/** À partir de quel cercle un sort se regarde de près. */
const HAUT_CERCLE = 6;

const nombre = (e: CombatLogEntry, k: string): number => Number(e.detail?.[k] ?? 0);
const vie = (c: CombatState, camp: 0 | 1): number => c.units.reduce((n, u) => n + (u.alive && u.side === camp ? u.count * unitDef(u).hp : 0), 0);

export class Realisateur {
  private pris = 0;
  private attente = 0;
  private readonly vues = new Set<string>();

  /** Une action commence. */
  tourner(): void {
    this.attente--;
  }

  /** Accorde ou non le plan demandé ; `qui` : la créature de légende qu'on n'a pas encore vue frapper. */
  accorder(coup: GrandCoup | null, qui = ''): boolean {
    if (!coup || (coup !== 'final' && (this.attente > 0 || this.pris >= MAX - 1))) return false;
    this.pris++;
    this.attente = REPOS;
    this.vues.add(qui);
    return true;
  }

  /** Ce qu'une attaque ou un sort a de mémorable. `fin` : c'est le coup qui clôt la bataille. */
  juger(e: CombatLogEntry, avant: CombatState, fin: boolean): { coup: GrandCoup | null; qui?: string } {
    if (fin) return { coup: 'final' };
    if (e.kind === 'sort') return { coup: nombre(e, 'cout') && (SPELLS[String(e.detail?.['sort'])]?.level ?? 0) >= HAUT_CERCLE ? 'sort' : null };
    const trouver = (k: string) => avant.units.find((u) => u.uid === e.detail?.[k]);
    const c = trouver('cible');
    if (c && nombre(e, 'degats') >= vie(avant, c.side) * ENORME && avant.units.length > 4) return { coup: 'enorme' };
    const a = trouver('attaquant') ?? trouver('unite');
    if (a && unitDef(a).tier === 7 && !this.vues.has(a.uid)) return { coup: 'legende', qui: a.uid };
    return { coup: null };
  }
}

/** La ligne qui achève le camp vaincu : la dernière attaque, ou le dernier sort, avant la fin. */
export function coupDeGrace(lignes: readonly CombatLogEntry[], apres: CombatState): CombatLogEntry | null {
  return apres.finished ? (lignes.filter((e) => (e.kind === 'attaque' || e.kind === 'sort') && nombre(e, 'degats') > 0).at(-1) ?? null) : null;
}
