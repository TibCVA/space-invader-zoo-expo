/** Les bruits des lieux. Tant que le moteur sonore ignore un nom, son plus proche voisin le remplace. */
import { jouerEffet, type CleEffet } from '../landing/audio-bridge.js';

const REPLI = {
  porte: 'clic_lourd', grille: 'construction', coffre: 'piece', masse: 'construction', galop: 'pas_terre', explosion: 'impact',
  faveur: 'sort', soin: 'sort', spectre: 'borne', flamme: 'sort', givre: 'sort', vague: 'sort', ronces: 'sort', clameur: 'recrutement',
} as const satisfies Record<string, CleEffet>;
export type Bruit = keyof typeof REPLI | CleEffet;

let connus: ReadonlySet<string> | null = null;
/** Le moteur sonore sait-il jouer ce bruit ? */
export const connait = (b: Bruit): boolean => connus?.has(b) ?? false;

export function bruit(b: Bruit): void {
  if (!connus) {
    connus = new Set();
    void import('../audio/index.js').then((m) => (connus = new Set(m.SFX_KEYS))).catch(() => undefined);
  }
  jouerEffet(connait(b) ? (b as CleEffet) : (REPLI[b as keyof typeof REPLI] ?? (b as CleEffet)));
}
