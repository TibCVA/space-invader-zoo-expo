/** Morphologies : une ligne par créature. Hauteurs en cases de combat (1 case = 1 unité). */
import type { FactionId, HeroId } from '@auvergne/engine';
import { ANATOMIES } from './anatomie.js';
import type { Attitude, Morphologie } from './figurine.js';

const B: Record<string, Morphologie> = {
  granit_t1: { allure: 'bipede', hauteur: 1.35 },
  granit_t2: { allure: 'bipede', hauteur: 1.42 },
  granit_t3: { allure: 'bipede', hauteur: 1.42 },
  granit_t4: { allure: 'robe', hauteur: 1.42 },
  granit_t5: { allure: 'quadrupede', hauteur: 1.3 },
  granit_t6: { allure: 'cavalier', hauteur: 2.1 },
  granit_t7: { allure: 'aile', hauteur: 1.95 },
  ermitage_t1: { allure: 'robe', hauteur: 1.38 },
  ermitage_t2: { allure: 'rapace', hauteur: 1.15 },
  ermitage_t3: { allure: 'quadrupede', hauteur: 1.25 },
  ermitage_t4: { allure: 'bipede', hauteur: 1.48 },
  ermitage_t5: { allure: 'quadrupede', hauteur: 2 },
  ermitage_t6: { allure: 'colosse', hauteur: 2.25 },
  ermitage_t7: { allure: 'serpent', hauteur: 2.3 },
  fades_t1: { allure: 'bipede', hauteur: 1.28 },
  fades_t2: { allure: 'bipede', hauteur: 1.42 },
  fades_t3: { allure: 'robe', hauteur: 1.42 },
  fades_t4: { allure: 'bipede', hauteur: 1.58 },
  fades_t5: { allure: 'quadrupede', hauteur: 1.85 },
  fades_t6: { allure: 'cavalier', hauteur: 2.15 },
  fades_t7: { allure: 'quadrupede', hauteur: 2.45 },
  bete_souffle: { allure: 'quadrupede', hauteur: 0.95 },
  bete_chien: { allure: 'quadrupede', hauteur: 1.3 },
  bete_mouton: { allure: 'quadrupede', hauteur: 1.35 },
  bete_serpent: { allure: 'serpent', hauteur: 1.75, vol: 0 },
  bete_ecrevisse: { allure: 'colosse', hauteur: 2.1 },
  bete_cepe: { allure: 'colosse', hauteur: 2.5 },
  bete_contremaitre: { allure: 'colosse', hauteur: 2.5 },
  bete_silure: { allure: 'colosse', hauteur: 2.1 },
  bete_belier: { allure: 'quadrupede', hauteur: 2.1 },
};

export function morphologie(id: string): Morphologie {
  const base = B[id.replace(/_up$/, '')] ?? { allure: 'bipede', hauteur: 1.4 };
  return id.endsWith('_up') ? { ...base, hauteur: base.hauteur * 1.07, ...(id === 'ermitage_t7_up' ? { allure: 'aile', vol: 0.35 } : {}), ...(id === 'granit_t2_up' ? { allure: 'robe' } : {}) } : base;
}

/** Les attitudes peintes d'une créature : on lit la liste des mesures, on ne demande jamais un dessin qui n'existe pas. */
export const attitudesDe = (id: string): Attitude[] => (['garde', 'frappe', 'chute'] as const).filter((a) => `${id}_${a}` in ANATOMIES);

/** La taille de chaque cavalier, un cheval ordinaire valant 1 : la bête, plus ce qu'on brandit au-dessus d'elle. */
export const MONTURES: Record<HeroId, number> = {
  paul: 1.04, // grand destrier noir
  thibaut: 1.1, // cheval de trait, longue mire
  loic: 0.92, // mulet chargé de sel
  matthieu: 1.05, // un grappin au bout de sa corde
  clotilde: 1.05, // jument au grand galop
  caroline: 1.03,
  thomas: 1, // bouquetin géant
  georges: 1.05, // cheval de trait bardé
  auguste: 1.01,
  josephine: 1, // bœuf de Salers
  anastasia: 1.03,
  mathilde: 0.9, // âne et ses deux paniers
  agathe: 1, // cerf, et la chouette au poing
  roxane: 1,
  jean: 0.95, // loup géant
  alice: 0.92, // sanglier
  ines: 0.95, // poney, haut bourdon
  gustave: 1.06, // taureau de pierre
  come: 1.15, // cheval maigre, girouette au bout d'une perche
  lise: 1.02, // cheval d'eau
  jules: 0.98,
  liancade: 0.96, // louve rousse, tête basse
  morel: 0.92, // blaireau
  fadou: 0.92, // renard géant
  vaure: 1.06, // grand bouc blanc, long sceptre
  grelotin: 0.96, // lapin blanc en plein bond
  brezonne: 1.05, // cheval de chasse, épieu
  darbonne: 0.92, // taupe colossale
  durolle: 0.92, // loutre géante
};

/** La figure prêtée à qui n'a pas la sienne, et sa hauteur sur la carte. */
const PRETEE: Record<FactionId, readonly [string, number]> = { granit: ['granit_t6_up', 1.66], ermitage: ['heros_ermitage', 1.56], fades: ['fades_t6', 1.66] };
/** La figure d'un héros monté : la sienne si elle est peinte, sinon celle de son clan. */
export function cavalier(heros: HeroId, clan: FactionId, enBataille: boolean): { nom: string; morpho: Morphologie } {
  const nom = `heros_${heros}`;
  const hauteur = nom in ANATOMIES ? (enBataille ? 1.36 : 1.62) * (MONTURES[heros] ?? 1) : enBataille ? 1.36 : PRETEE[clan][1];
  return { nom: nom in ANATOMIES ? nom : PRETEE[clan][0], morpho: { allure: 'cavalier', hauteur } };
}
