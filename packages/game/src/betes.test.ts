/** Les bêtes d'En-Bas : la carte et le contenu disent la même force, et les cinq monstres se battent à leur prix. */
import { ARTIFACTS, CREATURES } from '@auvergne/content';
import { armyPower, autoResolve, startCombat, type ArmyStack, type HeroInstance } from '@auvergne/engine';
import { makeHero, makeState } from '@auvergne/engine/combat/testkit';
import { FAUNE, FORCE_DES_BETES } from '@auvergne/map/dessous/betes';
import { describe, expect, it } from 'vitest';
import { bootstrapEngine } from './index.js';

bootstrapEngine();

const PARTS = [0.26, 0.2, 0.16, 0.13, 0.1, 0.08, 0.07];
const compter = (creature: string, force: number): ArmyStack => ({ creature, count: Math.max(1, Math.round(force / CREATURES[creature]!.power)) });

function victoires(monstre: string, bandes: readonly string[], rapport: number): number {
  const reste = 32000;
  const garde = [{ creature: monstre, count: 1 }, ...[0.4, 0.26, 0.18, 0.16].map((p, k) => compter(bandes[k % 3]!, reste * p))];
  let gagnees = 0;
  for (let g = 0; g < 8; g++) {
    const clan = g % 2 ? 'granit' : 'ermitage';
    const state = makeState(100 + g * 77, 'eclaircie');
    state.heroes['H1'] = makeHero('H1', 'P1', { def: g % 2 ? 'thibaut' : 'agathe', level: 9, vaillance: 6, garde: 5, mystique: 4, savoir: 4, mana: 40, manaMax: 40, skills: [], spells: [], artifacts: {} } as Partial<HeroInstance>);
    startCombat(state, {
      attacker: { player: 'P1', hero: 'H1', army: PARTS.map((p, k) => compter(`${clan}_t${7 - k}_up`, armyPower(garde) * rapport * p)) },
      defender: { player: null, hero: null, town: null, army: garde.map((x) => ({ ...x })) },
      terrain: 'lande', region: 'cheminees', siege: false,
    });
    autoResolve(state);
    if (state.combat!.winner === 0) gagnees++;
  }
  return gagnees;
}

describe('les bêtes d’En-Bas', () => {
  it('la carte compte leur force comme le contenu', () => {
    expect(FORCE_DES_BETES).toEqual(Object.fromEntries(Object.values(CREATURES).filter((c) => c.faction === 'neutre').map((c) => [c.id, c.power])));
  });

  it('un monstre seul ne se soigne pas entièrement à chaque tour : personne ne le battrait', () => {
    for (const c of Object.values(CREATURES)) if (c.unique) expect(c.abilities.map((a) => a.kind), c.id).not.toContain('regenerate');
  });

  it('chaque grand trésor promet une relique qui existe', () => {
    for (const id of ['battoir_dor', 'ruban_de_la_ronde', 'lampe_qui_luit', 'ecaille_du_silure', 'braise_eternelle']) expect(ARTIFACTS[id], id).toBeDefined();
  });

  it.each(Object.values(FAUNE).map((f) => [f.monstre, f.bandes] as const))('%s : on perd à deux contre trois, on gagne à quatre contre trois', (monstre, bandes) => {
    expect(victoires(monstre, bandes, 0.62)).toBeLessThanOrEqual(2);
    expect(victoires(monstre, bandes, 1.35)).toBeGreaterThanOrEqual(7);
  });
});
