/** Les compagnies aux aguets : à un pas d'une troupe plus forte que la sienne, un héros se fait attaquer. */
import { aguets, applyCommand, armyPower, champDeMarche, computePath, createGame, objectAtCell, quiGuette, type GameState, type HeroInstance, type MapCoord, type MapObject } from '@auvergne/engine';
import { describe, expect, it } from 'vitest';

import { brancher, carteNumero } from './cartes.js';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';

const carte = carteNumero(6);
brancher(carte);
const monde = carte.buildWorld(7);
const i = (c: MapCoord): number => c.row * monde.cols + c.col;

/** Un héros à deux pas d'une compagnie, et une case libre à son contact. */
function face(numero: number, force: number): { s: GameState; h: HeroInstance; loup: MapObject; contact: MapCoord } {
  const s = createGame({ ...buildSetup({ ...DEFAULT_OPTIONS, carte: 6, seed: 7 }), regles: numero }, monde);
  const h = s.heroes[s.players.P1!.heroes[0]!]!;
  h.inTown = null;
  h.movement = h.movementMax = 9000;
  s.players.P1!.fog.fill(2);
  for (const loup of Object.values(s.objects).filter((o) => o.kind === 'garde')) {
    const { col, row } = loup.entrance;
    loup.guard = [{ creature: 'ermitage_t3', count: 1 }];
    const libre = (c: MapCoord): boolean => !objectAtCell(s, monde, c) && computePath(monde, s, { ...h, uid: `essai ${i(c)}` }, c) !== null && !quiGuette(monde, s, h, c);
    const contact = { col, row: row + 1 };
    const loin = { col, row: row + 2 };
    if (![contact, loin].every(libre)) continue;
    h.at = loin;
    loup.guard = [{ creature: 'ermitage_t3', count: Math.max(1, Math.ceil((armyPower(h.army) * force) / armyPower([{ creature: 'ermitage_t3', count: 1 }]))) }];
    return { s, h, loup, contact };
  }
  throw new Error('aucune compagnie à découvert');
}
const marcher = (s: GameState, h: HeroInstance, to: MapCoord): ReturnType<typeof applyCommand> => applyCommand(s, { type: 'MoveHero', hero: h.uid, to }, monde);

describe('les compagnies aux aguets', () => {
  it('plus forte, elle attaque à un pas ; la bataille gagnée la fait disparaître', () => {
    const { s, h, loup, contact } = face(4, 3);
    const r = marcher(s, h, contact);
    if (!r.ok) throw new Error(String(r.error));
    const apres = r.state;
    expect(apres.combat?.garde ?? apres.heroes[h.uid]!.rencontre).toContain(loup.uid);
    expect(apres.heroes[h.uid]!.at).toEqual(contact);
    if (!apres.combat) return;
    for (const u of apres.combat.units) if (u.side === 1) u.count = 1;
    const fin = applyCommand(apres, { type: 'AutoResolveCombat' }, monde);
    if (!fin.ok) throw new Error(String(fin.error));
    expect(fin.state.objects[loup.uid]!.guard ?? []).toHaveLength(0);
  });

  it('on peut toujours aller droit sur elle', () => {
    const { s, h, loup } = face(4, 3);
    expect(champDeMarche(monde, s, h, s.players.P1!.fog)[i(loup.entrance)]).toBeGreaterThan(0);
    const r = marcher(s, h, loup.entrance);
    if (!r.ok) throw new Error(String(r.error));
    expect(r.state.heroes[h.uid]!.at).toEqual(loup.entrance);
    expect(r.state.combat !== null || r.state.heroes[h.uid]!.rencontre !== undefined).toBe(true);
  });

  it('plus faible, elle regarde passer ; et les parties d’avant ne changent pas', () => {
    for (const [regles, force] of [[4, 0.2], [3, 3]] as const) {
      const { s, h, contact } = face(regles, force);
      const r = marcher(s, h, contact);
      if (!r.ok) throw new Error(String(r.error));
      expect(r.state.combat, `règles ${regles}`).toBeNull();
      expect(r.state.heroes[h.uid]!.at).toEqual(contact);
    }
  });

  it('la marche contourne ses abords, et le sol atteignable dit la même chose', () => {
    const { s, h, loup } = face(4, 3);
    const guettees = aguets(monde, s, h);
    const champ = champDeMarche(monde, s, h, s.players.P1!.fog);
    let vus = 0;
    for (let k = 0; k < champ.length; k += 7) {
      const to = { col: k % monde.cols, row: Math.floor(k / monde.cols) };
      if (champ[k]! <= 0 || Math.abs(to.col - loup.at.col) > 14 || Math.abs(to.row - loup.at.row) > 14) continue;
      const trajet = computePath(monde, s, h, to);
      expect(trajet).not.toBeNull();
      for (const c of trajet!.path.slice(0, -1)) expect(guettees.has(i(c))).toBe(false);
      vus++;
    }
    expect(vus).toBeGreaterThan(20);
  });

  it('découverte en route, elle arrête la marche au lieu de surprendre', () => {
    const { s, h, loup, contact } = face(4, 3);
    s.players.P1!.fog[i(loup.entrance)] = 0;
    h.at = { col: contact.col, row: contact.row + 1 };
    const r = marcher(s, h, contact);
    /* elle se montre avant le dernier pas, ou au moment même : jamais de bataille qu'on n'a pas choisie */
    if (r.ok) expect(r.state.combat).toBeNull();
  });
});
