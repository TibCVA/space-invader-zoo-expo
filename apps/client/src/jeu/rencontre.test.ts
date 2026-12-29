/** Qui parle, et ce que la vignette en dit : la fenêtre des rencontres et les récits de la grande carte. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { applyCommand, createGame, visitObject, type GameState, type HeroInstance, type MapObject, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import type { Annonce } from './recits.js';
import { setupDePapier } from '../online/serveur-de-papier.js';

vi.mock('../carte/aventure.js', () => ({ SceneAventure: {} }));
vi.mock('../combat/scene.js', () => ({ SceneCombat: {} }));
vi.mock('../cite/scene.js', () => ({ SceneCite: {}, vitrine: () => ({}) }));
vi.mock('../landing/audio-bridge.js', () => ({ demarrerTheme: () => undefined, jouerEffet: () => undefined, reglerAmbiance: () => undefined, reglerTension: () => undefined, taireTheme: () => undefined }));

const { interlocuteur } = await import('./rencontre.js');
const { dureeAnnonce, raconter } = await import('./recits.js');

let world: WorldMap;
let base: GameState;
beforeAll(() => {
  bootstrapEngine();
  const setup = setupDePapier();
  world = buildWorld(setup.seed);
  base = createGame(setup, world);
});
const chef = (g: GameState): HeroInstance => g.heroes[g.players[g.activePlayer]!.heroes[0]!]!;

describe('la fenêtre des rencontres', () => {
  it('ne se pose pas devant un héros tombé, que le moteur empêcherait de répondre', () => {
    const g = structuredClone(base);
    const h = chef(g);
    h.rencontre = 'grand_livre';
    expect(interlocuteur(g, g.activePlayer, h.uid)?.d.titre).toBe('Le Grand Livre');
    h.downUntilTurn = g.turn + 3;
    expect(applyCommand(g, { type: 'AnswerEncounter', hero: h.uid, choice: 0 }, world).ok).toBe(false);
    expect(interlocuteur(g, g.activePlayer, h.uid)).toBeNull();
    /* un autre des siens, debout, peut parler pendant ce temps */
    const second = { ...structuredClone(h), uid: 'H_second', downUntilTurn: 0, rencontre: 'coffre:1500' };
    g.heroes[second.uid] = second;
    g.players[g.activePlayer]!.heroes.push(second.uid);
    expect(interlocuteur(g, g.activePlayer, h.uid)?.h.uid).toBe('H_second');
  });
});

describe('les vignettes de la douane et des repaires', () => {
  const partie = (): GameState => Object.assign(structuredClone(base), { mapVersion: '5.0.0-essai' });
  const poser = (g: GameState, uid: string, kind: MapObject['kind'], data: Record<string, unknown>): MapObject => {
    const at = { ...chef(g).at };
    return (g.objects[uid] = { uid, kind, at, footprint: [], entrance: at, owner: null, data });
  };
  const dire = (g: GameState, o: MapObject): Annonce => {
    const evs = visitObject(g, world, chef(g), o);
    const vignettes = evs.flatMap((_, i) => raconter(evs, i, g, g.activePlayer) ?? []);
    expect(vignettes).toHaveLength(1);
    return vignettes[0]!;
  };

  it('titrent sur ce qui vient de se passer : grille fermée, laissez-passer, pièce trouvée', () => {
    const g = partie();
    const depot = poser(g, 'O_d', 'garde_frontiere', { couleur: 'azur', name: 'Dépôt des saisies azur', bureau: 'au bureau de Mousset', ecus: 3000, artifact: 'carte_du_senechal' });
    const bureau = poser(g, 'O_b', 'tente_clef', { couleur: 'azur', name: 'Bureau de Mousset' });
    const refus = dire(g, depot);
    expect([refus.titre, refus.texte.includes('au bureau de Mousset')]).toEqual(['Dépôt des saisies azur : grille fermée', true]);
    expect(dire(g, bureau).titre).toBe('Laissez-passer azur');
    const ouvert = dire(g, depot);
    expect(ouvert.titre).toMatch(/^Trouvé : /);
    expect([ouvert.image, ouvert.delta]).toEqual([expect.stringContaining('artefact.webp'), { ecus: 3000 }]);
    /* dans l'ordre : le garde pousse la grille, puis l'on regarde ce qu'il y avait derrière */
    expect(ouvert.texte).toMatch(/pousse la grille/);
    /* le nom est au titre : on ne le lit pas deux fois */
    expect([ouvert.relique, ouvert.texte.includes('Carte du sénéchal')]).toEqual(['carte_du_senechal', false]);
    const repaire = dire(g, poser(g, 'O_r', 'banque', { name: 'Repaire', ecus: 2000, artifact: 'sceptre_des_comtes' }));
    expect(repaire.titre).toMatch(/^Trouvé : /);
    expect(repaire.delta?.ecus).toBe(2000);
    expect(repaire.texte).toMatch(/2000 écus/);
    expect(repaire.relique).toBe('sceptre_des_comtes');
  });
});

it('une vignette reste le temps de la lire', () => {
  const duree = (texte: string, longue = false): number => dureeAnnonce({ clef: 0, titre: 'Trouvé', texte, image: null, longue });
  expect(duree('+500 écus')).toBe(2600);
  expect(duree('Le garde lit le laissez-passer à l’endroit, puis à l’envers.', true)).toBe(4400);
  expect(duree('mot '.repeat(40), true)).toBeGreaterThan(7000);
  expect(duree('mot '.repeat(400), true)).toBe(10_000);
});
