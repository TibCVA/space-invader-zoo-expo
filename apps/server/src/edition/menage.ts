/** Ce que la page « Privacy » promet d'effacer, effacé. Chaque durée écrite là-bas est une constante d'ici. */
import type pg from 'pg';
import { TABLE_DES_MESURES } from './mesures.js';

export const DUREES = { salon: 14, finie: 60, oubli: 180, mesures: 760 } as const;
const avant = (jours: number): string => `now() - interval '${String(jours)} days'`;
const vivant = `EXISTS (SELECT 1 FROM partie_joueurs j WHERE j.identite = x.identite)`;

export const ORDRES: readonly string[] = [
  `DELETE FROM parties WHERE statut = 'salon' AND maj_le < ${avant(DUREES.salon)}`,
  `DELETE FROM parties WHERE statut = 'terminee' AND terminee_le < ${avant(DUREES.finie)}`,
  `DELETE FROM parties WHERE maj_le < ${avant(DUREES.oubli)}`,
  /* qui ne joue qu'en ligne n'écrit pas dans `players` : sa partie compte aussi pour une présence */
  `DELETE FROM players p WHERE p.last_seen_at < ${avant(DUREES.oubli)} AND NOT EXISTS (SELECT 1 FROM partie_joueurs j WHERE j.identite = p.id)`,
  `DELETE FROM joueurs n WHERE n.maj_le < ${avant(DUREES.oubli)}
     AND NOT EXISTS (SELECT 1 FROM resultats r WHERE r.joueur = n.id AND r.finie_le > ${avant(DUREES.oubli)})
     AND NOT EXISTS (SELECT 1 FROM joueur_appareils x WHERE x.joueur = n.id AND (${vivant} OR EXISTS (SELECT 1 FROM players p WHERE p.id = x.identite)))`,
  /* l'adresse de rappel d'un appareil qu'on ne connaît plus */
  `DELETE FROM notes n WHERE n.cle LIKE 'postes:%' AND n.updated_at < ${avant(DUREES.oubli)}
     AND NOT EXISTS (SELECT 1 FROM players p WHERE n.cle = 'postes:' || p.id) AND NOT EXISTS (SELECT 1 FROM partie_joueurs j WHERE n.cle = 'postes:' || j.identite)`,
  `DELETE FROM mesures WHERE jour < ${avant(DUREES.mesures)}`,
];

export async function faireLeMenage(bassin: Pick<pg.Pool, 'query'>): Promise<number> {
  await bassin.query(TABLE_DES_MESURES);
  let n = 0;
  for (const o of ORDRES) n += (await bassin.query(o)).rowCount ?? 0;
  return n;
}
