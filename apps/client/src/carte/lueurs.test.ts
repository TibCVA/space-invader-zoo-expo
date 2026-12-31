import { describe, expect, it } from 'vitest';
import type { EtatDuLieu, MapObject, StatutDuLieu } from '@auvergne/engine';
import { promesse } from './lueurs.js';

const o = (kind: MapObject['kind']): MapObject => ({ uid: 'o1', kind, at: { col: 1, row: 1 }, entrance: { col: 1, row: 1 }, footprint: [], owner: null, data: {} }) as unknown as MapObject;
const e = (statut: StatutDuLieu): EtatDuLieu => ({ statut, de: null, garde: false, pour: 'maison', retour: null, motif: null, autre: null });

describe('ce qui scintille sur la carte', () => {
  it('dit par sa couleur ce qu’on peut en attendre', () => {
    for (const [kind, rang] of [['ressource', 'ramasser'], ['auberge', 'visiter'], ['garde', 'combattre'], ['artefact', 'merveille'], ['sceau', 'merveille']] as const) expect(promesse(o(kind), e('a_faire'))?.rang).toBe(rang);
  });

  it('ne brille que s’il reste à y faire, et moins quand il faut se battre ou qu’il manque quelque chose', () => {
    expect(promesse(o('mine'), e('a_faire'))?.force).toBe(1);
    for (const s of ['garde', 'a_rival'] as const) expect(promesse(o('mine'), e(s))?.force).toBe(0.8);
    expect(promesse(o('ecole'), e('empeche'))?.force).toBe(0.45);
    for (const s of ['a_moi', 'passage', 'revient', 'fait'] as const) expect(promesse(o('mine'), e(s))).toBeNull();
    expect(promesse(o('mine'), null)).toBeNull();
  });
});
