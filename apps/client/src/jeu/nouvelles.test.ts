/** Les nouvelles des rivaux : rien que du vrai, une par matin, et chacun se tait quand il n'a rien fait. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { annonceSansCite, applyCommand, createGame, startCombat, weatherStory, type GameEvent, type GameSetup, type GameState, type MapObject, type PlayerId, type TownState, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { setupDePapier } from '../online/serveur-de-papier.js';
import { raconter } from './recits.js';
import { actualiser, dejaDit, duRecit, memoireNeuve, nouvelleDuMatin, type Gazette, type Memoire, type Nouvelle } from './nouvelles.js';

let world: WorldMap;
let setup: GameSetup;
let depart: GameState;
let g: GameState;
let m: Memoire;
const moi = 'P1' as PlayerId;
const elle = 'P2' as PlayerId;
beforeAll(() => {
  bootstrapEngine();
  const s = setupDePapier();
  setup = { ...s, players: s.players.map((p) => (p.id === elle ? { ...p, kind: 'ia', aiProfile: 'equilibre' } : p)) };
  world = buildWorld(setup.seed);
  depart = createGame(setup, world);
});
beforeEach(() => {
  g = structuredClone(depart);
  m = memoireNeuve(g, setup, moi, world, false);
});

const matin = (jours = 1, enLigne = false): Gazette | null => {
  g.turn += jours;
  actualiser(m, g, setup, moi, enLigne);
  return nouvelleDuMatin(m, g, setup, moi);
};
const neutres = (): TownState[] => Object.values(g.towns).filter((t) => t.owner === null && !t.isCapital);
const mines = (r: string): MapObject[] => Object.values(g.objects).filter((o) => o.kind === 'mine' && !o.owner && o.data['resource'] === r);

describe('les nouvelles du matin', () => {
  it('ne disent rien quand rien ne s’est passé', () => {
    expect([matin(), matin(), matin()]).toEqual([null, null, null]);
  });

  it('un bourg pris se raconte une fois, au nom de la maison', () => {
    const t = neutres()[0]!;
    t.owner = elle;
    const n = matin()!;
    expect(n).toMatchObject({ acte: 'bourg', maison: elle, chef: 'agathe' });
    expect(n.titre).toMatch(/^Agathe s’installe (à|au|aux) /);
    expect(matin()).toBeNull();
  });

  it('en ligne, le serveur écrit déjà « (ordinateur) » dans le nom : la nouvelle ne le répète pas', () => {
    g.players[elle]!.name = 'Agathe (ordinateur)';
    neutres()[0]!.owner = elle;
    expect(matin(1, true)!.titre).toMatch(/^Agathe s’installe /);
  });

  it('en ligne, un nouveau capitaine se sait par son nom, et ceux du départ ne s’annoncent pas', () => {
    m = memoireNeuve(g, setup, moi, world, true);
    expect(matin(1, true)).toBeNull();
    const h = Object.values(g.heroes).find((x) => x.owner === elle)!;
    g.heroes['H9'] = { ...h, uid: 'H9', def: 'lise' };
    expect(matin(1, true)).toMatchObject({ acte: 'renfort', maison: elle, titre: expect.stringContaining('Lise') as string });
    expect(matin(1, true)).toBeNull();
  });

  it('une par jour au plus, l’important d’abord, et le reste attend son tour', () => {
    neutres()[0]!.owner = elle;
    mines('granit')[0]!.owner = elle;
    g.seals['pamole']!.owner = elle;
    expect(matin()).toMatchObject({ acte: 'sceau', titre: expect.stringMatching(/^Agathe tient le Sceau .*\(\d sur 3\)$/) as string });
    expect(matin()!.acte).toBe('bourg');
    /* la carrière d'avant-hier n'est plus une nouvelle */
    expect(matin()).toBeNull();
  });

  it('les broutilles se font rares après deux semaines, et n’ont jamais d’adresse', () => {
    const l = mines('granit');
    const dits: number[] = [];
    for (let j = 0; j < 27; j++) {
      const o = l[j % l.length]!;
      o.owner = o.owner ? null : elle;
      const n = matin();
      if (!n) continue;
      dits.push(g.turn);
      expect(n.titre).toBe('Agathe ouvre une carrière');
      expect(n.texte).not.toContain(String(o.data['name']));
    }
    expect(dits.filter((t) => t <= 14).length).toBeGreaterThan(dits.filter((t) => t > 14).length);
    expect(dits.filter((t) => t > 14).length).toBeLessThanOrEqual(2);
  });

  it('la guerre des autres : deux ou trois nouvelles par semaine passé les premières', () => {
    g.turn = 20;
    m = memoireNeuve(g, setup, moi, world, false);
    let n = 0;
    for (let j = 0; j < 28; j++) {
      const t = neutres()[0] ?? Object.values(g.towns).find((x) => x.owner === elle && !x.isCapital)!;
      t.owner = t.owner ? null : elle;
      m.attente.push({ acte: 'duel', maison: elle, chez: elle, jour: g.turn + 1 });
      g.seals['pamole']!.owner = j % 2 ? elle : null;
      if (matin()) n++;
    }
    expect(n).toBeGreaterThan(4);
    expect(n).toBeLessThanOrEqual(10);
  });

  it('une phrase ne revient pas avant quatre semaines', () => {
    const [a, b] = neutres();
    const vues = new Map<string, number>();
    for (let j = 0; j < 40; j++) {
      const t = j % 2 ? a! : b!;
      t.owner = t.owner ? null : elle;
      const n = matin();
      if (!n) continue;
      if (vues.size < 6) expect(vues.has(n.texte), n.texte).toBe(false);
      vues.set(n.texte, g.turn);
    }
    expect(vues.size).toBe(6);
  });

  it('un gisement que l’on vous prend se nomme : c’était le vôtre', () => {
    const o = mines('ecus')[0]!;
    o.owner = moi;
    m = memoireNeuve(g, setup, moi, world, false);
    o.owner = elle;
    expect(matin()).toMatchObject({ acte: 'rapine', titre: `Agathe vous prend le ${String(o.data['name'])}` });
  });

  it('une cité perdue pendant que l’appareil était chez un autre se dit au matin ; déjà dite, non', () => {
    const [a, b] = neutres();
    a!.owner = b!.owner = moi;
    m = memoireNeuve(g, setup, moi, world, false);
    a!.owner = b!.owner = elle;
    dejaDit(m, b!.uid, elle);
    expect(matin()!.titre).toBe(`Agathe vous prend ${a!.name}`);
    expect(m.attente).toEqual([]);
  });

  it('ce qui n’est plus vrai ne se raconte pas', () => {
    const [a, b] = neutres();
    const mine = mines('ecus')[0]!;
    const h = Object.values(g.heroes).find((x) => x.owner === elle)!;
    const dit = (n: Partial<Nouvelle>): Gazette | null => {
      m = memoireNeuve(g, setup, moi, world, false);
      m.attente = [{ acte: 'bourg', maison: elle, jour: g.turn, quoi: 'Rien', ...n }];
      return nouvelleDuMatin(m, g, setup, moi);
    };
    /* reprise, puis perdue de nouveau le même jour : elle vous l'a déjà dit en face */
    m.attente = [{ acte: 'bourg', maison: elle, jour: 1, quoi: a!.name, bien: a!.uid, chez: 'P3' as PlayerId }];
    dejaDit(m, a!.uid, elle);
    expect(m.attente).toEqual([]);
    expect(dit({ bien: b!.uid })).toBeNull();
    b!.owner = elle;
    expect(dit({ bien: b!.uid })).not.toBeNull();
    /* le filon est revenu chez vous */
    expect(dit({ acte: 'rapine', bien: mine.uid, chez: moi })).toBeNull();
    /* le capitaine tout juste engagé est déjà rentré à pied ; un inconnu loin des yeux, non */
    h.downUntilTurn = g.turn + 2;
    expect(dit({ acte: 'renfort', bien: h.uid })).toBeNull();
    h.downUntilTurn = g.turn + 1000;
    expect(dit({ acte: 'renfort', bien: h.uid })).not.toBeNull();
    /* plus un toit : on ne se vante plus, sauf auprès de sa victime */
    g.players[elle]!.towns = [];
    mine.owner = elle;
    expect(dit({ acte: 'repaire' })).toBeNull();
    expect(dit({ acte: 'gisement', bien: mine.uid })).toBeNull();
    expect(dit({ acte: 'rapine', bien: mine.uid, chez: moi })).not.toBeNull();
  });

  it('on ne prête rien à une vraie personne', () => {
    neutres()[0]!.owner = elle;
    const vrai = { ...setup, players: setup.players.map((p) => ({ ...p, kind: 'humain' as const })) };
    g.turn++;
    actualiser(m, g, vrai, moi, false);
    expect(nouvelleDuMatin(m, g, vrai, moi)).toBeNull();
  });

  it('en ligne, seul ce qui est public fait une nouvelle', () => {
    m = memoireNeuve(g, setup, moi, world, true);
    mines('granit')[0]!.owner = elle;
    expect(matin(1, true)).toBeNull();
    neutres()[0]!.owner = elle;
    expect(matin(1, true)!.acte).toBe('bourg');
  });

  it('une sauvegarde plus ancienne rouverte ne raconte pas le futur', () => {
    neutres()[0]!.owner = elle;
    expect(matin(6)).not.toBeNull();
    g = structuredClone(depart);
    g.turn = 3;
    expect(matin()).toBeNull();
    neutres()[1]!.owner = elle;
    expect(matin()!.acte).toBe('bourg');
  });
});

describe('ce qui n’attend pas le matin', () => {
  const avis: GameEvent = { type: 'Notice', severity: 'danger', portee: 'publique', player: null, text: 'La même chose, en officiel.' } as GameEvent;
  const dire = (e: GameEvent, biens: string[] = []) => {
    const evs = [e, { ...avis }];
    return evs.map((_, i) => raconter(evs, i, g, moi, { setup, biens: new Set(biens) }));
  };
  it('votre cité ou votre Sceau perdus, c’est le voleur qui l’annonce, une seule fois', () => {
    const t = neutres()[0]!;
    t.owner = g.seals['pamole']!.owner = elle;
    const [a, doublon] = dire({ type: 'TownCaptured', town: t.uid, by: elle }, [t.uid]);
    expect(a).toMatchObject({ titre: `Agathe vous prend ${t.name}`, image: '/img/portraits/agathe.webp' });
    expect(doublon).toBeNull();
    const [s, encore] = dire({ type: 'SealTaken', seal: 'pamole', by: elle }, ['pamole']);
    expect(s!.titre).toMatch(/^Agathe vous prend le Sceau/);
    expect(encore).toBeNull();
  });
  it('une cité prise et reprise dans la foulée : seul le dernier venu s’annonce', () => {
    const t = neutres()[0]!;
    t.owner = moi;
    expect(dire({ type: 'TownCaptured', town: t.uid, by: elle }, [t.uid])[0]).toBeNull();
  });
  it('la maison qu’on dit sans toit en a repris un, ou n’est plus : la ligne se tait', () => {
    const p = g.players[elle]!;
    const ligne = (text: string) => raconter([{ ...avis, severity: 'warn', text } as GameEvent], 0, g, moi);
    const chute = annonceSansCite(g, p.name);
    expect(ligne(chute)).toBeNull();
    p.towns = [];
    expect(ligne(chute)?.texte).toBe(chute);
    expect(ligne(`${p.name} lève un Sceau.`)).not.toBeNull();
    p.alive = false;
    expect(ligne(`${p.name} lève un Sceau.`)).toBeNull();
    expect(ligne(`${p.name}tte lève un Sceau.`)).not.toBeNull();
  });
  it('ce qui n’était pas à vous attendra les nouvelles', () => {
    expect(dire({ type: 'TownCaptured', town: neutres()[0]!.uid, by: elle })).toEqual([null, null]);
    expect(dire({ type: 'SealTaken', seal: 'pamole', by: elle })).toEqual([null, null]);
  });
  it('le même temps qu’hier ne prend pas la place d’une nouvelle', () => {
    const matinee = (text: string) => raconter([{ type: 'WeatherChanged', current: 'givre', forecast: ['givre', 'givre'] }, { ...avis, severity: 'info', text } as GameEvent], 0, g, moi);
    expect(matinee('Demain, givre. Après-demain, givre.')).toBeNull();
    expect(matinee(`${weatherStory('givre')} Demain, givre.`)?.titre).toBe('Givre');
  });
  it('une maison qui s’éteint a le dernier mot', () => {
    expect(dire({ type: 'PlayerDefeated', player: elle } as GameEvent)[0]).toMatchObject({ titre: 'La maison d’Agathe s’éteint', image: '/img/portraits/agathe.webp' });
  });
});

describe('les batailles des rivaux', () => {
  /** la vraie bataille du moteur, réglée d'office */
  const livrer = (attaquant: PlayerId, count: number, gardes: number): GameEvent[] => {
    const h = Object.values(g.heroes).find((x) => x.owner === attaquant)!;
    h.army = [{ creature: 'granit_t5', count }, null, null, null, null, null, null];
    g.combat = startCombat(g, { attacker: { player: attaquant, hero: h.uid, army: h.army }, defender: { player: null, hero: null, town: null, army: [{ creature: 'granit_t4', count: gardes }] }, terrain: 'plaine', region: 'centre', siege: false } as never);
    g.phase = 'combat';
    g.activePlayer = attaquant;
    const r = applyCommand(g, { type: 'AutoResolveCombat' }, world);
    expect(r.ok).toBe(true);
    return [{ type: 'CombatStarted', combat: 'C' }, ...r.events];
  };
  it('les recrues et les repaires vidés vont à la bonne maison, quel que soit l’ordre des registres', () => {
    const [h, le_mien] = [elle, moi].map((p) => Object.values(g.heroes).find((x) => x.owner === p)!);
    const antre = Object.values(g.objects).find((o) => o.kind === 'banque')!;
    antre.spent = true;
    antre.visitedBy = [moi, elle];
    /* H10 se range avant H2 : la première de la liste n'est plus celle du premier jour */
    g.heroes['H10'] = { ...h!, uid: 'H10', def: 'jean' };
    g.players[elle]!.heroes = ['H10', h!.uid];
    expect(matin()).toBeNull();
    const visite = (hero: string): GameEvent => ({ type: 'ObjectVisited', hero, object: antre.uid, result: 'banque_videe' });
    expect(duRecit([visite(le_mien!.uid), visite(h!.uid), { type: 'HeroHired', player: elle, hero: 'H10' }], g, setup, moi)).toMatchObject([
      { acte: 'repaire', maison: elle },
      { acte: 'renfort', maison: elle, quoi: 'Jean' },
    ]);
  });
  it('une grosse victoire et une défaite se savent ; une escarmouche, non ; les vôtres, vous les connaissez', () => {
    expect(duRecit(livrer(elle, 60, 40), g, setup, moi)).toMatchObject([{ acte: 'victoire', maison: elle }]);
    expect(duRecit(livrer(elle, 60, 1), g, setup, moi)).toEqual([]);
    expect(duRecit(livrer(elle, 1, 60), g, setup, moi)).toMatchObject([{ acte: 'defaite', maison: elle }]);
    expect(duRecit(livrer(moi, 60, 40), g, setup, moi)).toEqual([]);
  });

  it('ce que vos capitaines ont réglé pendant le tour d’un rival se dit au matin, dans les deux sens ; une cité prise s’est dite sur le moment', () => {
    const [lui, h] = [elle, moi].map((p) => Object.values(g.heroes).find((x) => x.owner === p)!);
    const escarmouche = (assaillants: number, defenseurs: number): GameEvent[] => {
      g = structuredClone(depart);
      const [a, d] = [g.heroes[lui!.uid]!, g.heroes[h!.uid]!];
      a.army = [{ creature: 'granit_t5', count: assaillants }, null, null, null, null, null, null];
      d.army = [{ creature: 'granit_t5', count: defenseurs }, null, null, null, null, null, null];
      g.combat = startCombat(g, { attacker: { player: elle, hero: a.uid, army: a.army }, defender: { player: moi, hero: d.uid, town: null, army: d.army }, terrain: 'plaine', region: 'centre', siege: false } as never);
      g.phase = 'combat';
      g.activePlayer = elle;
      const r = applyCommand(g, { type: 'AutoResolveCombat' }, world);
      return [{ type: 'HeroMoved', hero: a.uid, path: [a.at], costSpent: 100 }, { type: 'CombatStarted', combat: 'C' }, ...r.events];
    };
    const gagnee = escarmouche(3, 60);
    m.attente.push(...duRecit(gagnee, g, setup, moi));
    expect(matin()).toMatchObject({ acte: 'defaite', titre: 'Vos capitaines ont repoussé Agathe' });
    /* au troisième mois aussi, et dès le lendemain */
    g.turn = 80;
    m.derniere!.jour = 80;
    m.attente.push(...duRecit(escarmouche(60, 3), Object.assign(g, { turn: 80 }), setup, moi));
    expect(matin()).toMatchObject({ acte: 'duel', titre: 'Agathe a dispersé l’une de vos troupes' });
    expect(duRecit([...escarmouche(60, 3), { type: 'TownCaptured', town: 'T1', by: elle }], g, setup, moi)).toEqual([]);
  });
});
