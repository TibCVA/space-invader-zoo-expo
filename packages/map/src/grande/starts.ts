/** Départs et bourgs neutres de la grande carte. Les cinq maisons, leurs cités et les combinaisons ne changent pas. */
import type { StartKey, StartPosition } from '@auvergne/engine';
import { START_KEYS, START_POSITIONS as ORIGINE, NEUTRAL_CENTERS as BOURGS, type NeutralCenter as BourgOrigine } from '../starts.js';
import { anchorCell, type AnchorKey } from './anchors.js';

export { START_KEYS, START_SETS } from '../starts.js';

export const START_POSITIONS: Readonly<Record<StartKey, StartPosition>> = Object.fromEntries(
  START_KEYS.map((k) => [k, { ...ORIGINE[k], at: anchorCell(k) }]),
) as Record<StartKey, StartPosition>;

export interface NeutralCenter extends Omit<BourgOrigine, 'anchor'> {
  anchor: AnchorKey;
}

/** Neuf bourgs neutres : un ou deux à portée de chaque capitale, les autres au cœur du pays. */
export const NEUTRAL_CENTERS: readonly NeutralCenter[] = [
  ...BOURGS,
  { anchor: 'les_salles', townUid: 'T_les_salles', name: 'Les Salles', region: 'chatellenie_cervieres', vocation: 'halles et octroi du fil d’or' },
  { anchor: 'cornillon', townUid: 'T_cornillon', name: 'Cornillon', region: 'futaies_viscomtat', vocation: 'bois de charpente et charbon' },
  { anchor: 'chatelard', townUid: 'T_chatelard', name: 'Le Châtelard', region: 'pays_noiretable', vocation: 'seigle, moutons et guet' },
  { anchor: 'chambonie', townUid: 'T_chambonie', name: 'La Chambonie', region: 'marche_renaudie', vocation: 'estives et sapinières' },
  { anchor: 'clavelieres', townUid: 'T_clavelieres', name: 'Les Clavelières', region: 'vollore_pamole', vocation: 'clous, moulins et verrous' },
];
