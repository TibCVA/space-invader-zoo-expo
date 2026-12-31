/**
 * Qui porte une bannière sur la carte, et laquelle. Une seule règle, pour que la carte, la minicarte et les fiches
 * répondent la même chose.
 */
import type { GameState, MapObject, MapObjectKind, PlayerId, SealId } from '@auvergne/engine';

/** Les seuls genres de lieu que le moteur donne à quelqu'un (`packages/engine/src/world/objects.ts`). */
export const PAVOISABLE: ReadonlySet<MapObjectKind> = new Set<MapObjectKind>(['ville', 'village', 'mine', 'demeure', 'belvedere', 'sceau', 'maison_tresor']);

/**
 * La bannière que porte un lieu, ou `null` s'il est neutre. Le registre des cités passe avant l'objet de carte :
 * une prise, un siège ou une révolte n'écrivent que `town.owner`, et l'objet garderait la couleur d'avant.
 */
export function proprietaireLieu(etat: GameState | null, objet: MapObject): PlayerId | null {
  if (!PAVOISABLE.has(objet.kind)) return null;
  const vif = etat?.objects?.[objet.uid] ?? objet;
  const cite = etat?.towns?.[vif.data?.townUid as string];
  if (cite) return cite.owner ?? null;
  if (vif.owner) return vif.owner;
  return vif.kind === 'sceau' ? (etat?.seals?.[vif.data?.seal as SealId]?.owner ?? null) : null;
}

/** Rang héraldique d'une bannière, de 1 à 5 ; un identifiant inattendu retombe sur 1. */
export function rangBanniere(id: PlayerId): 1 | 2 | 3 | 4 | 5 {
  const n = Number.parseInt(String(id).replace(/^P/i, ''), 10);
  return n >= 1 && n <= 5 ? (n as 1 | 2 | 3 | 4 | 5) : 1;
}
