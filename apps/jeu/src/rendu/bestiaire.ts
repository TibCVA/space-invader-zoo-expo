/** Morphologies : une ligne par créature. Hauteurs en cases de combat (1 case = 1 unité). */
import type { Morphologie } from './figurine.js';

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
};

export function morphologie(id: string): Morphologie {
  const base = B[id.replace(/_up$/, '')] ?? { allure: 'bipede', hauteur: 1.4 };
  return id.endsWith('_up') ? { ...base, hauteur: base.hauteur * 1.07, ...(id === 'ermitage_t7_up' ? { allure: 'aile', vol: 0.35 } : {}), ...(id === 'granit_t2_up' ? { allure: 'robe' } : {}) } : base;
}
