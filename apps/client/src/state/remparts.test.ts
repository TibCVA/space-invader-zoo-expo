/** Un siège subi, joué dans le vrai magasin : l'ordinateur attend, le défenseur se bat, une partie rouverte au milieu repart. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { chooseCombatAction, createGame, linkEngineModules, type GameSetup, type GameState, type PlayerId, type WorldMap } from '@auvergne/engine';
import { deserializeState, serializeState } from '@auvergne/protocol';
import { bootstrapEngine } from '@auvergne/game';
import * as soiree from '@auvergne/map/soiree/index';
import { chargerPartie, defenseurAttendu, dispatch, getState, passerLAppareil, reinitialiser } from './store.js';

const [loic, paul, alice] = ['P1', 'P2', 'P3'] as [PlayerId, PlayerId, PlayerId];
const setup: GameSetup = {
  seed: 7,
  mapVersion: soiree.MAP_VERSION,
  contentVersion: '',
  duration: 'eclair',
  victory: 'derniere_banniere',
  players: [
    { id: loic, name: 'Loïc', faction: 'granit', kind: 'ia', aiProfile: 'agressif', start: 'arconsat', hero: 'thibaut' },
    { id: paul, name: 'Paul', faction: 'ermitage', kind: 'humain', start: 'viscomtat', hero: 'agathe' },
    { id: alice, name: 'Alice', faction: 'ermitage', kind: 'humain', start: 'cervieres', hero: 'lise' },
  ],
};
let world: WorldMap;
beforeAll(() => {
  bootstrapEngine();
  linkEngineModules({ map: soiree });
  world = { ...soiree.buildWorld(7), version: soiree.MAP_VERSION };
});
afterEach(() => reinitialiser());

/** Au trentième jour, Loïc a la main et campe, en force, au pied de la cité de Paul. */
function auPiedDesMurs(garnison = 60): GameState {
  const g = createGame(setup, world);
  g.turn = 30;
  g.activePlayer = loic;
  g.turnOrder = [loic, paul, alice];
  const [eux, nous] = [loic, paul].map((p) => g.heroes[g.players[p]!.heroes[0]!]!);
  const cite = g.towns[g.players[paul]!.towns[0]!]!;
  const chemin = { col: cite.at.col, row: cite.at.row + 2 };
  if (eux!.inTown) g.towns[eux!.inTown]!.visitingHero = null;
  Object.assign(eux!, { inTown: null, at: chemin });
  eux!.army = [{ creature: 'granit_t3', count: 200 }, null, null, null, null, null, null];
  nous!.army = [{ creature: 'ermitage_t3', count: 40 }, null, null, null, null, null, null];
  cite.garrison = [{ creature: 'ermitage_t2', count: garnison }, null, null, null, null, null, null];
  g.players[loic]!.fog.fill(2);
  return g;
}

const jeu = (): GameState => getState().game!;
const attendre = async (quoi: () => boolean): Promise<void> => {
  const fin = Date.now() + 25_000;
  while (!quoi()) {
    if (Date.now() > fin) throw new Error(`rien n’a bougé : jour ${jeu().turn}, la main à ${jeu().activePlayer}, ${jeu().phase}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};
const siege = async (): Promise<void> => {
  chargerPartie({ state: auPiedDesMurs(), world, setup, localPlayer: paul });
  await attendre(() => jeu().phase === 'combat');
};
/** Joue la bataille coup par coup, les deux camps menés comme le fait l'écran. */
const seBattre = (coups = Infinity): void => {
  for (let i = 0; i < coups && jeu().combat; i++) {
    const r = dispatch({ type: 'CombatAction', action: chooseCombatAction(jeu(), jeu().combat!)! });
    expect(r.ok, r.error).toBe(true);
  }
};
/** L'ordinateur peut attaquer encore, ailleurs : chacun se défend à son tour, jusqu'à ce qu'il rende la main. */
const finirSaJournee = async (): Promise<number> => {
  let batailles = 0;
  while (jeu().activePlayer === loic) {
    await attendre(() => jeu().phase === 'combat' || jeu().activePlayer !== loic);
    if (!jeu().combat) break;
    batailles++;
    passerLAppareil(defenseurAttendu(jeu(), setup)!);
    seBattre();
  }
  return batailles;
};
const fermerEtRouvrir = (): void => {
  const garde = serializeState(jeu());
  reinitialiser();
  chargerPartie({ state: deserializeState(garde), world, setup, localPlayer: alice });
};

describe('un siège subi', () => {
  it('l’ordinateur attend, le défenseur joue la bataille pendant le tour d’un autre, puis la journée continue', async () => {
    await siege();
    expect(defenseurAttendu(jeu(), setup)).toBe(paul);
    expect([jeu().turn, jeu().activePlayer]).toEqual([30, loic]);
    expect(dispatch({ type: 'EndTurn' }).error).toContain('La main est à Loïc');
    /* « les batailles qui comptent » : trois fois par jour et par joueur, au plus */
    expect(await finirSaJournee()).toBeLessThanOrEqual(6);
    expect([jeu().turn, jeu().phase, jeu().activePlayer]).toEqual([30, 'aventure', paul]);
  }, 90_000);

  it('laisser faire les capitaines rend aussi la main', async () => {
    await siege();
    const cite = jeu().combat!.defender.town!;
    expect(dispatch({ type: 'AutoResolveCombat' }).ok).toBe(true);
    expect(jeu().towns[cite]!.owner).toBe(loic);
    await finirSaJournee();
    expect(jeu().activePlayer).toBe(paul);
  }, 90_000);

  it.each([
    ['avant le placement', 0],
    ['après', 3],
  ])('une partie fermée au milieu du siège, %s, se rouvre devant le défenseur et va au bout', async (_quand, coups) => {
    await siege();
    expect(Boolean(jeu().combat!.placement)).toBe(true);
    seBattre(coups);
    const avant = jeu().hash;
    fermerEtRouvrir();
    expect(jeu().hash).toBe(avant);
    expect(Boolean(jeu().combat!.placement)).toBe(coups === 0);
    expect(getState().localPlayer).toBe(paul);
    await finirSaJournee();
    expect([jeu().turn, jeu().phase, jeu().activePlayer]).toEqual([30, 'aventure', paul]);
  }, 90_000);
});
