/** Les sept ouvrages d'exception : chacun fait enfin quelque chose, et seulement dans les parties neuves. */
import { BUILDINGS } from '@auvergne/content';
import { aLePouvoir, applyCommand, createGame, heroStats, marketBp, ouvrirLaGuilde, tientLePouvoir, type CombatState, type GameState, type Pouvoir, type TownState } from '@auvergne/engine';
import { describe, expect, it } from 'vitest';

import { brancher, carteNumero } from './cartes.js';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';

const carte = carteNumero(6);
brancher(carte);
const monde = carte.buildWorld(7);
const partie = (regles: number): { s: GameState; cite: TownState } => {
  const s = createGame({ ...buildSetup({ ...DEFAULT_OPTIONS, carte: 6, seed: 7 }), regles, victory: 'derniere_banniere' }, monde);
  return { s, cite: s.towns[s.players.P1!.towns[0]!]! };
};
const OUVRAGES: Record<Pouvoir, string> = {
  caravanserail: 'caravanserail', capitaine_de_place: 'capitaine', porte_farges: 'granit_porte_farges', serment_des_comtes: 'granit_capitole',
  scriptorium: 'ermitage_scriptorium', mur_de_racines: 'ermitage_mur_racines', coeur_des_bois_noirs: 'ermitage_capitole',
  porte_eau: 'fades_porte_eau', palais_de_la_cascade: 'fades_capitole',
};

describe('les ouvrages d’exception', () => {
  it('chaque pouvoir du contenu est connu du moteur, et réservé aux parties neuves', () => {
    const duContenu = Object.values(BUILDINGS).flatMap((b) => b.grants.flatMap((g) => (g.kind === 'special' ? [[g.key, b.id]] : [])));
    expect(Object.fromEntries(duContenu)).toEqual(OUVRAGES);
    for (const [pouvoir, ouvrage] of Object.entries(OUVRAGES) as [Pouvoir, string][]) {
      for (const [regles, attendu] of [[4, true], [3, false]] as const) {
        const { s, cite } = partie(regles);
        expect(tientLePouvoir(s, 'P1', pouvoir)).toBe(false);
        cite.built.push(ouvrage);
        expect(aLePouvoir(s, cite, pouvoir), `${pouvoir} règles ${regles}`).toBe(attendu);
        expect(tientLePouvoir(s, 'P1', pouvoir)).toBe(attendu);
        expect(tientLePouvoir(s, 'P2', pouvoir)).toBe(false);
      }
    }
  });

  it('Caravansérail, Serment et Scriptorium servent la bannière et la guilde', () => {
    const { s, cite } = partie(4);
    const change = marketBp(s, 'P1');
    cite.built.push('caravanserail');
    expect(marketBp(s, 'P1')).toBe(change + 1000);

    const heros = s.heroes[s.players.P1!.heroes[0]!]!;
    heros.inTown = null;
    const moral = heroStats(s, heros).morale;
    cite.built.push('granit_capitole');
    expect(heroStats(s, heros).morale).toBe(moral + 1);

    cite.built.push('guilde_1');
    ouvrirLaGuilde(s, cite);
    expect(cite.spells).toHaveLength(3);
    cite.built.push('ermitage_scriptorium');
    ouvrirLaGuilde(s, cite);
    expect(cite.spells).toHaveLength(4);
  });

  it('au siège : capitaine de place, herse et seconde haie', () => {
    /* L'autre capitaine frappe à la porte de P1, dont la garnison n'a pas de héros. */
    const siege = (built: string[], faction: TownState['faction']): CombatState => {
      const { s, cite } = partie(4);
      s.turn = 30;
      cite.faction = faction;
      cite.built = ['palissade', 'rempart', ...built];
      cite.garrison = cite.garrison.map((_, i) => (i ? null : { creature: 'granit_t1', count: 30 }));
      for (const h of Object.values(s.heroes)) if (h.inTown === cite.uid) h.inTown = null;
      cite.visitingHero = null;
      const h = s.heroes[s.players.P2!.heroes[0]!]!;
      const marche = h.at;
      h.inTown = null;
      const pas = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([c, r]) => ({ col: cite.at.col + c!, row: cite.at.row + r! }));
      s.activePlayer = 'P2';
      s.players.P2!.fog.fill(2);
      for (const at of pas) {
        h.at = at;
        h.movement = h.movementMax = 3000;
        const r = applyCommand(s, { type: 'MoveHero', hero: h.uid, to: cite.at }, monde);
        if (r.ok && r.state.combat) return r.state.combat;
      }
      throw new Error(`Pas de siège, parti de ${marche.col},${marche.row}`);
    };
    const porte = (c: ReturnType<typeof siege>): number => c.obstacles.find((o) => o.kind === 'porte')!.hpMax!;
    const haies = (c: ReturnType<typeof siege>): number => c.obstacles.filter((o) => o.kind === 'ronce').length;
    const [nu, farges, racines] = [siege(['tours'], 'granit'), siege(['granit_porte_farges'], 'granit'), siege(['ermitage_mur_racines'], 'ermitage')];
    expect(haies(nu)).toBe(0);
    expect(porte(farges)).toBeGreaterThanOrEqual(porte(nu) * 2);
    expect(haies(racines)).toBe(2 * haies(siege(['tours'], 'ermitage')));
    const [sans, avec] = [siege([], 'granit'), siege(['capitaine'], 'granit')].map((c) => c.camps![1].defenseBp);
    expect(avec! - sans!).toBe(2000);
  });
});
