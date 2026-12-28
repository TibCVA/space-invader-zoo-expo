/** Ce qui n'existe que sur la grande carte, joué jusqu'au bout : aventures, dames, Grand Livre, lundis, trêve. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  applyCommand, aventuresEnCours, butsProches, champDeMarche, checkVictory, createGame, dameAttend, forecastSentence, grandesQuetes, herosDebout, laissezPasser, ledgerInt, refusRencontre, rencontreDef, tenterRencontre, treveJusquau, visitObject,
  type AventureDef, type Depart, type GameEvent, type GameState, type HeroInstance, type MapObject, type RencontreDef, type WorldMap,
} from '@auvergne/engine';
import { AVENTURES, HEROES, RENCONTRES, RENCONTRES_GRANDE, SCENES_DES_DAMES } from '@auvergne/content';
import { construireMonde } from '@auvergne/map/versions';
import { bootstrapEngine } from './index.js';

const GRANDE = '5.0.0-forez';
const PETITE = '4.0.0-forez';
const partie = (monde: WorldMap, duration: 'eclair' | 'standard' | 'saga' = 'standard'): GameState =>
  createGame({ seed: 4242, mapVersion: '', contentVersion: '', duration, victory: 'derniere_banniere', players: [
    { id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: 'B', faction: 'ermitage', kind: 'humain', start: 'renaudie', hero: 'agathe' },
  ] } as never, monde);

/** La vraie sauvegarde du jeu. Ce paquet n'en dépend pas : on la prend au passage, pour l'essai seulement. */
let garder: { serializeState: (g: GameState) => string; deserializeState: (s: string) => GameState; stateHash: (g: GameState) => string };
const relire = (g: GameState): GameState => garder.deserializeState(garder.serializeState(g));

let monde: WorldMap;
let base: GameState;
let petit: WorldMap;
beforeAll(async () => {
  bootstrapEngine();
  garder = (await import(String('@auvergne/protocol'))) as typeof garder;
  [monde, petit] = [await construireMonde(GRANDE, 4242), await construireMonde(PETITE, 4242)];
  base = partie(monde);
  for (const p of Object.values(base.players)) p.resources = { ecus: 9000, bois: 40, granit: 40, fer: 40, sel: 40, essence: 40, filDor: 40 };
});

const neuve = (): GameState => structuredClone(base);
const chef = (g: GameState, p = 'P1'): HeroInstance => g.heroes[g.players[p as 'P1']!.heroes[0]!]!;
const lieu = (g: GameState, nom: string): MapObject => Object.values(g.objects).find((o) => o.data.name === nom)!;
const porte = (h: HeroInstance, id: string): boolean => [...Object.values(h.artifacts), ...h.backpack].includes(id);
const texte = (evs: readonly GameEvent[]): string => evs.map((e) => (e.type === 'Notice' ? e.text : '')).join(' ');

/** Le héros se tient sur le lieu et y agit ; une affaire payante se décline ou s'accepte d'abord. */
function visiter(g: GameState, nom: string, accepter = false): GameState {
  const o = lieu(g, nom);
  const h = chef(g, g.activePlayer);
  h.at = { ...o.entrance };
  h.inTown = null;
  let r = applyCommand(g, { type: 'HeroInteract', hero: h.uid, object: o.uid }, monde);
  expect(r.ok, `${nom} : ${r.error}`).toBe(true);
  const attente = chef(r.state, g.activePlayer).rencontre;
  if (attente?.startsWith('lieu:')) {
    const d = rencontreDef(attente, r.state, chef(r.state, g.activePlayer))!;
    r = applyCommand(r.state, { type: 'AnswerEncounter', hero: h.uid, choice: accepter ? 0 : d.choix.length - 1 }, monde);
    expect(r.ok, r.error ?? '').toBe(true);
  }
  return r.state;
}
const scene = (g: GameState): RencontreDef => rencontreDef(chef(g, g.activePlayer).rencontre!, g, chef(g, g.activePlayer))!;
function repondre(g: GameState, choice: number): { g: GameState; texte: string } {
  const r = applyCommand(g, { type: 'AnswerEncounter', hero: chef(g, g.activePlayer).uid, choice }, monde);
  expect(r.ok, r.error ?? '').toBe(true);
  const e = r.events.find((x) => x.type === 'EncounterResolved');
  return { g: r.state, texte: e?.type === 'EncounterResolved' ? e.text : '' };
}
/** Ce qu'il faut avoir fait avant : la doléance honorée, et le temps qui passe. */
function preparer(g: GameState, a: AventureDef): GameState {
  const e = a.etapes[0]!;
  if (!e.apres) return g;
  chef(g, g.activePlayer).level = 5;
  if (e.lieu === e.apres.doleance) return g;
  const suite = visiter(g, e.apres.doleance, true);
  suite.turn += e.apres.jours;
  return suite;
}

describe('les aventures', () => {
  it('nomment des lieux qui existent, un seul par nom, sur trois mondes', async () => {
    const noms = new Set(AVENTURES.flatMap((a) => a.etapes.flatMap((e) => [e.lieu, e.apres?.doleance ?? e.lieu])));
    for (const m of [monde, await construireMonde(GRANDE, 1), await construireMonde(GRANDE, 20250816)])
      for (const n of noms) expect(m.objects.filter((o) => o.data.name === n), n).toHaveLength(1);
    for (const r of RENCONTRES_GRANDE) if (r.pres) expect(r.pres.col < monde.cols && r.pres.row < monde.rows && (monde.flags[r.pres.row * monde.cols + r.pres.col]! & 1) === 1, r.id).toBe(true);
  }, 60000);

  it.each(AVENTURES.map((a) => [a.id, a] as const))('« %s » se joue jusqu’au bout, par tous ses chemins, sauvegarde comprise', (_id, a) => {
    const chemins = a.etapes.reduce<number[][]>((l, e) => l.flatMap((c) => e.choix.map((_, i) => [...c, i])), [[]]);
    const vus = new Set<string>();
    for (const chemin of chemins) {
      let g = preparer(neuve(), a);
      a.etapes.forEach((e, i) => {
        g = visiter(g, e.lieu, e.lieu === e.apres?.doleance);
        expect(chef(g).rencontre, `${a.id} ${chemin} étape ${i}`).toBe(`aventure:${a.id}:${i}`);
        /* sans réponse, la soirée passe, et l'histoire attend toujours au même endroit */
        if (chemin.every((c) => c === 0)) {
          const h = chef(g).uid;
          delete g.heroes[h]!.rencontre;
          g = visiter(g, e.lieu);
          expect(chef(g).rencontre).toBe(`aventure:${a.id}:${i}`);
        }
        g = relire(g);
        vus.add(scene(g).texte);
        const r = repondre(g, chemin[i]!);
        g = r.g;
        expect(r.texte.length).toBeGreaterThan(20);
        expect(aventuresEnCours(g, monde, 'P1').find((x) => x.id === a.id)?.fait).toBe(i < a.etapes.length - 1 ? i + 1 : undefined);
      });
      expect(porte(chef(g), a.lot), `${a.id} ${chemin}`).toBe(true);
      /* finie, elle laisse le reste du pays tranquille : un tas de bois n'a pas de nom, et se ramasse */
      if (chemin.every((c) => c === 0)) {
        const tas = Object.values(g.objects).find((o) => o.kind === 'ressource' && !o.spent && !o.guard?.length && o.data.name === undefined)!;
        expect(visitObject(structuredClone(g), monde, chef(g), tas).length).toBeGreaterThan(0);
      }
      /* finie, elle ne se rejoue pas */
      expect(chef(visiter(g, a.etapes.at(-1)!.lieu)).rencontre ?? '').not.toMatch(/^aventure:/);
    }
    /* les mots changent selon les réponses passées */
    const variantes = a.etapes.flatMap((e) => e.variantes ?? []).filter((v) => v.choix && v.texte);
    for (const v of variantes) expect(vus.has(v.texte!), v.texte).toBe(true);
  });

  it('ne donnent leur prix qu’au premier clan ; le second apprend qui est passé', () => {
    for (const a of AVENTURES) {
      let g = neuve();
      for (const p of ['P1', 'P2'] as const) {
        g.activePlayer = p;
        g = preparer(g, a);
        const avant = g.players[p]!.resources.ecus;
        let dernier = '';
        for (const e of a.etapes) {
          g = visiter(g, e.lieu, e.lieu === e.apres?.doleance);
          dernier = scene(g).texte;
          g = repondre(g, 0).g;
        }
        expect(porte(chef(g, p), a.lot), `${a.id} ${p}`).toBe(p === 'P1');
        if (p === 'P2') {
          expect(dernier).toContain(HEROES.thibaut!.name);
          expect(g.players[p]!.resources.ecus).toBeGreaterThan(avant + 2500);
        }
      }
    }
  });

  it('reconnaissent le bouton du corbeau quand on l’avait déjà en poche', () => {
    let g = neuve();
    chef(g).level = 5;
    g = visiter(g, 'Doléance de Cornillon');
    for (const n of ['Le manoir de Mimi', 'Hostellerie du Trésor']) g = repondre(visiter(g, n), 1).g;
    g = visiter(g, 'Doléance de Cornillon');
    expect(scene(g).texte).toContain('Un bouton qui n’est à personne');
  });

  it('Gaston prend trois jours, et la rumeur ne court qu’une fois', () => {
    let g = visiter(neuve(), 'Doléance de Chausseterre', true);
    const marcher = (): string => texte(tenterRencontre(g, monde, chef(g), 0));
    expect([marcher(), chef(visiter(g, 'Croix de Prie-Dieu')).rencontre]).toEqual(['', undefined]);
    g = structuredClone(g);
    g.turn += 3;
    expect(marcher()).toContain('trou');
    expect(marcher()).toBe('');
    expect(aventuresEnCours(g, monde, 'P1').map((x) => x.id)).toEqual(['gaston']);
    expect(chef(visiter(g, 'Croix de Prie-Dieu')).rencontre).toBe('aventure:gaston:0');
  });

  it('arrêtent la marche là où elles attendent, même à une fontaine qu’on longe : rien ne se paie plus loin sans demander', () => {
    const essai = (col: number, commencee: boolean): { uid: string; ecus: number; at: unknown; rencontre?: string } | null => {
      const g = neuve();
      const h = chef(g);
      const f = lieu(g, 'Fontaine du Vin');
      const autre = Object.values(g.objects).find((o) => o.uid !== f.uid && o.kind !== 'ville' && o.entrance.col > f.entrance.col && o.entrance.col < col && Math.abs(o.entrance.row - f.entrance.row) < 9)!;
      /* un colporteur au bout du chemin, et la bourse pour lui plaire */
      Object.assign(g.objects[autre.uid]!, { kind: 'marche_noir', guard: undefined, data: { artifact: 'carte_du_senechal', prix: 4000 } });
      if (commencee) (g.objects.O_chronique ??= { uid: 'O_chronique', kind: 'obstacle', at: { col: 0, row: 0 }, footprint: [], entrance: { col: 0, row: 0 }, owner: null, data: {} }).data['aventure.carnet.P1'] = '0@1';
      g.players.P1!.fog.fill(1);
      Object.assign(h, { inTown: null, movement: 9000, at: { col: f.entrance.col - 1, row: f.entrance.row } });
      const r = applyCommand(g, { type: 'MoveHero', hero: h.uid, to: autre.entrance }, monde);
      expect(r.ok, r.error ?? '').toBe(true);
      const { at, rencontre } = chef(r.state);
      return { uid: autre.uid, ecus: r.state.players.P1!.resources.ecus, at, ...(rencontre ? { rencontre } : {}) };
    };
    const f = lieu(base, 'Fontaine du Vin').entrance;
    expect(essai(f.col + 9, false)).toMatchObject({ ecus: 9000, at: f, rencontre: 'aventure:carnet:0' });
    const sansHistoire = essai(f.col + 9, true)!;
    expect(sansHistoire).toMatchObject({ ecus: 9000, rencontre: `lieu:${sansHistoire.uid}` });
  });

  it('ne se proposent ni à l’ordinateur, ni sur l’autre carte', () => {
    const g = neuve();
    g.players.P1!.kind = 'ia';
    const o = lieu(g, 'Le manoir de Mimi');
    visitObject(g, monde, chef(g), o);
    expect(chef(g).rencontre).toBeUndefined();
    const h = partie(petit);
    for (const x of Object.values(h.objects).filter((y) => /Mimi|Vieux Chêne|Fontaine|Hostellerie/.test(String(y.data.name)))) {
      visitObject(h, petit, chef(h), x);
      expect(chef(h).rencontre ?? '').not.toMatch(/^(aventure|dame):/);
      delete chef(h).rencontre;
    }
  });
});

describe('Mimi et Lilette', () => {
  it('ont une scène par semaine et par clan, sans toucher au hasard de la partie', () => {
    for (const nom of ['Le manoir de Mimi', 'La chaumière de Lilette']) {
      const g = neuve();
      const h = chef(g);
      h.level = 5;
      const o = lieu(g, nom);
      visitObject(g, monde, h, o, 'tout');
      delete h.rencontre;
      /* l'aventure de la veste passe avant la conversation : on la suppose commencée */
      g.objects.O_chronique!.data['aventure.veste.P1'] = '0@1';
      const vues: string[] = [];
      const rng = JSON.stringify(g.rng);
      for (let semaine = 0; semaine < 8; semaine++) {
        for (let jour = 0; jour < 3; jour++) {
          visitObject(g, monde, h, o);
          const dite = chef(g).rencontre;
          if (dite?.startsWith('dame:')) {
            const d = rencontreDef(dite, g, h)!;
            expect(d.texte).not.toMatch(/[{}]/);
            vues.push(dite);
          }
          delete h.rencontre;
          if (vues.length) expect(dameAttend(g, 'P1', o)).toBe(false);
          g.turn++;
        }
        g.turn += 4;
      }
      expect(JSON.stringify(g.rng)).toBe(rng);
      expect(vues.length, nom).toBeGreaterThanOrEqual(7);
      if (nom.includes('Mimi')) expect(new Set(vues).size).toBe(vues.length);
      expect(texte(visitObject(g, monde, h, o)) + (h.rencontre ?? '')).not.toContain('est close');
    }
  });

  it('rouvre une partie commencée sous la brume : ciel clair, empreinte intacte, Lilette parle encore', () => {
    const g = neuve();
    g.weather = { current: 'brume', forecast: ['brume', 'vent'], delayedBy: null } as never;
    chef(g).rencontre = 'dame:lilette:brume:brume:0';
    const relue = relire(g);
    expect(garder.stateHash(relue)).toBe(garder.stateHash(g));
    expect(forecastSentence(relue)).toBe('Éclaircie sur le Forez. Prévision : éclaircie demain, puis vent des crêtes.');
    expect(scene(relue).texte).toContain(SCENES_DES_DAMES.lilette.demain.eclaircie);
    /* le client et le serveur passent la nuit chacun de leur côté, et trouvent le même matin */
    const nuit = (e: GameState): GameState => {
      delete chef(e).rencontre;
      for (const p of ['P1', 'P2'] as const) e = applyCommand(e, { type: 'EndTurn', player: p } as never, monde).state;
      return e;
    };
    const [ici, ailleurs] = [nuit(g), nuit(relire(relue))];
    expect(ici.weather.current).toBe('eclaircie');
    expect(JSON.stringify(ici.weather)).not.toContain('brume');
    expect(garder.stateHash(ailleurs)).toBe(garder.stateHash(ici));
  });

  it('Mimi ne remarque que du vrai', () => {
    const g = neuve();
    const h = chef(g);
    h.level = 5;
    const o = lieu(g, 'Le manoir de Mimi');
    /* le rival est passé d'abord */
    chef(g, 'P2').level = 5;
    visitObject(g, monde, chef(g, 'P2'), o);
    visitObject(g, monde, h, o);
    const ditOn = (): string => {
      g.turn += 7;
      delete h.rencontre;
      /* l'aventure passe avant la conversation : on la suppose jouée ailleurs */
      g.objects.O_chronique!.data['aventure.veste.P1'] = '0@1';
      visitObject(g, monde, h, o);
      return h.rencontre ?? '';
    };
    expect(ditOn()).toBe('dame:mimi:cousin:agathe');
    g.players.P1!.resources.ecus = 30000;
    expect(ditOn()).toBe('dame:mimi:ecus');
    const cite = g.players.P1!.towns[0]!;
    g.towns[cite]!.owner = 'P2';
    expect(ditOn()).toBe(`dame:mimi:cite:${cite}`);
    expect(rencontreDef(h.rencontre!, g, h)!.texte).toContain(g.towns[cite]!.name);
    h.army = h.army.map((s, i) => (i === 0 && s ? { ...s, count: 2 } : null));
    expect(ditOn()).toBe('dame:mimi:armee');
    expect(ditOn()).toMatch(/^dame:mimi:s\d$/);
  });
});

describe('la route', () => {
  /** Un clan qui marche tous les jours avec trois héros : ce qu'on lui raconte. */
  const promener = (g: GameState, m: WorldMap, jours: number): string[] => {
    const vues: string[] = [];
    const h = chef(g);
    h.inTown = null;
    h.at = { col: 80, row: 60 };
    while (g.turn < jours) {
      g.turn++;
      for (let k = 0; k < 3; k++) {
        h.at = { col: 80 + ((g.turn + k) % 5), row: 60 + (k % 3) };
        for (const e of tenterRencontre(g, m, h, 5, [h.at])) if (e.type === 'EncounterMet') vues.push(e.encounter);
        delete h.rencontre;
      }
    }
    return vues;
  };

  it('ne se répète pas avant le jour 90 sur la grande carte, même quand les douze cousins sont de la partie', () => {
    const g = neuve();
    const modele = chef(g, 'P2');
    for (const def of ['paul', 'loic', 'roxane', 'alice', 'matthieu', 'caroline', 'clotilde', 'thomas', 'mathilde', 'anastasia']) g.heroes[`H_${def}`] = { ...modele, uid: `H_${def}`, def };
    const jour = new Map<string, number>();
    const vues = promener(g, monde, 200);
    for (const id of vues) jour.set(id, (jour.get(id) ?? 0) + 1);
    const avant90 = promener(Object.assign(neuve(), { heroes: structuredClone({ ...neuve().heroes, ...g.heroes }) }), monde, 89);
    expect(new Set(avant90).size).toBe(avant90.length);
    expect(vues.some((v) => /^passage_/.test(v))).toBe(false);
    expect(vues.length).toBeGreaterThan(40);
  });

  it('raconte un lieu-dit à qui passe tout près, une seule fois', () => {
    const g = neuve();
    const h = chef(g);
    h.inTown = null;
    g.turn = 5;
    const d = RENCONTRES_GRANDE.find((r) => r.id === 'lieudit_sept_chemins')!;
    h.at = { col: d.pres!.col + 12, row: d.pres!.row };
    const trace = [{ col: d.pres!.col + 3, row: d.pres!.row + 4 }, h.at];
    expect(tenterRencontre(g, monde, h, 9, trace)).toEqual([{ type: 'EncounterMet', hero: h.uid, encounter: d.id }]);
    delete h.rencontre;
    g.turn += 30;
    expect(tenterRencontre(g, monde, h, 9, trace).some((e) => e.type === 'EncounterMet' && e.encounter === d.id)).toBe(false);
  });

  it('sur l’autre carte, ne tire que dans la première liste', () => {
    const vues = promener(partie(petit), petit, 60);
    expect(vues.length).toBeGreaterThan(15);
    expect(vues.every((v) => RENCONTRES.some((r) => r.id === v))).toBe(true);
  });

  it('change de témoin d’un coffre à l’autre, jamais le montant ni les réponses', () => {
    const g = neuve();
    const h = chef(g);
    const textes = new Set<string>();
    for (let row = 0; row < 12; row++) {
      h.at = { col: 0, row };
      const d = rencontreDef('coffre:1500', g, h)!;
      expect([d.id, d.choix]).toEqual(['coffre:1500', rencontreDef('coffre:1500')!.choix]);
      textes.add(d.texte);
    }
    expect(textes.size).toBe(12);
    const autre = partie(petit);
    expect(rencontreDef('coffre:1500', autre, chef(autre))!.texte).toContain('Un paysan vous regarde');
  });
});

describe('les Sceaux et le Grand Livre', () => {
  it('comptent trois Sceaux, puis vingt et un jours, puis paient une seule fois', () => {
    let g = neuve();
    const quete = () => grandesQuetes(g, monde, 'P1').find((q) => q.id === 'sceaux')!;
    expect([quete().fait, quete().total]).toEqual([0, 3]);
    g.players.P1!.seals = ['a', 'b', 'c'] as never;
    expect([quete().fait, quete().buts.length]).toEqual([3, 1]);
    const maison = Object.values(g.objects).find((o) => o.kind === 'maison_tresor')!;
    maison.owner = 'P1';
    g.turn = 50;
    g.claim = { by: 'P1', startedTurn: 40, endsAtTurn: 61 };
    expect([quete().fait, quete().total, quete().unite]).toEqual([10, 21, 'jours']);
    g.turn = 61;
    const avant = g.players.P1!.resources.ecus;
    checkVictory(g);
    expect([g.players.P1!.resources.ecus, porte(chef(g), 'collier_des_serments'), g.phase]).toEqual([avant + 10000, true, 'aventure']);
    expect(chef(g).rencontre).toBe('grand_livre');
    expect(refusRencontre(g, chef(g), 0)).toBeNull();
    g.activePlayer = 'P1';
    g = repondre(g, 0).g;
    expect(g.players.P1!.resources.ecus).toBe(avant + 14000);
    g.turn++;
    checkVictory(g);
    expect([g.players.P1!.resources.ecus, chef(g).rencontre, quete().gagnant]).toEqual([avant + 14000, undefined, 'P1']);
  });

  it('laissent au gagnant le temps de lire : la scène l’attend quand son tour commence', () => {
    let g = neuve();
    Object.values(g.objects).find((o) => o.kind === 'maison_tresor')!.owner = 'P1';
    g.turn = 60;
    g.claim = { by: 'P1', startedTurn: 40, endsAtTurn: 61 };
    for (let i = 0; i < 2; i++) {
      const r = applyCommand(g, { type: 'EndTurn' }, monde);
      expect(r.ok, r.error ?? '').toBe(true);
      g = r.state;
    }
    expect([g.turn, g.activePlayer, chef(g).rencontre]).toEqual([61, 'P1', 'grand_livre']);
    /* un tour passé sans répondre ne referme pas le livre */
    const passe = applyCommand(g, { type: 'EndTurn' }, monde);
    expect(chef(passe.state).rencontre).toBe('grand_livre');
    expect(repondre(relire(g), 1).texte).toContain('La page suivante est blanche');
  });

  it('restent un simple titre sur l’autre carte', () => {
    const g = partie(petit);
    expect(grandesQuetes(g, petit, 'P1').map((q) => q.id)).toEqual(['rochers', 'tresor']);
    Object.values(g.objects).find((o) => o.kind === 'maison_tresor')!.owner = 'P1';
    g.turn = 61;
    g.claim = { by: 'P1', startedTurn: 40, endsAtTurn: 61 };
    const avant = g.players.P1!.resources.ecus;
    checkVictory(g);
    expect([g.players.P1!.resources.ecus, chef(g).rencontre]).toEqual([avant, undefined]);
  });
});

describe('le lundi', () => {
  /** Une partie où tout a été ramassé, menée du dimanche au lundi. */
  const auLundi = (m: WorldMap, semaine: number): { avant: GameState; apres: GameState; events: GameEvent[] } => {
    const g = partie(m);
    g.turn = semaine * 7;
    for (const o of Object.values(g.objects)) if (['ressource', 'caravane', 'marche_noir'].includes(o.kind)) Object.assign(o, { spent: true, visitedBy: ['P1'], guard: undefined });
    const avant = structuredClone(g);
    const a = applyCommand(g, { type: 'EndTurn' }, m);
    const b = applyCommand(a.state, { type: 'EndTurn' }, m);
    expect([a.ok, b.ok]).toEqual([true, true]);
    return { avant, apres: b.state, events: b.events };
  };
  const revenus = (g: GameState, kind: string): string[] => Object.values(g.objects).filter((o) => o.kind === kind && !o.spent).map((o) => o.uid).sort();

  it('le pays se regarnit : huit tas, deux caravanes, et tous les colporteurs, les mêmes pour la même graine', () => {
    const { apres, events } = auLundi(monde, 3);
    expect([revenus(apres, 'ressource').length, revenus(apres, 'caravane').length]).toEqual([8, 2]);
    const colporteurs = Object.values(apres.objects).filter((o) => o.kind === 'marche_noir');
    expect(colporteurs.length).toBeGreaterThan(0);
    for (const o of colporteurs) expect([o.spent, ['commun', 'rare'].includes(String(o.data.rarity)), Number(o.data.prix) > 0]).toEqual([false, true, true]);
    for (const uid of [...revenus(apres, 'ressource'), ...revenus(apres, 'caravane')]) {
      const o = apres.objects[uid]!;
      expect(o.visitedBy).toBeUndefined();
      for (const t of Object.values(apres.towns)) expect(Math.max(Math.abs(t.at.col - o.entrance.col), Math.abs(t.at.row - o.entrance.row))).toBeGreaterThanOrEqual(6);
    }
    expect(events.filter((e) => e.type === 'Notice' && /Lundi|muletiers|ménage|repousse|colporteurs/.test(e.text))).toHaveLength(1);
    expect(auLundi(monde, 3).apres.hash).toBe(apres.hash);
    expect(revenus(auLundi(monde, 4).apres, 'ressource')).not.toEqual(revenus(apres, 'ressource'));
  });

  it('rien ne revient les deux premières semaines, ni sur l’autre carte', () => {
    expect(revenus(auLundi(monde, 1).apres, 'ressource')).toEqual([]);
    expect(revenus(auLundi(petit, 5).apres, 'ressource')).toEqual([]);
  });

  it('un tas revenu se ramasse, en passant dessus', () => {
    const { apres: g } = auLundi(monde, 3);
    const h = chef(g);
    const o = g.objects[revenus(g, 'ressource')[0]!]!;
    const k = String(o.data.resource) as 'ecus';
    const avant = g.players.P1!.resources[k];
    visitObject(g, monde, h, o);
    expect([o.spent, g.players.P1!.resources[k] > avant]).toEqual([true, true]);
  });
});

it('la trêve dure selon la carte et la durée', () => {
  const durees = ['eclair', 'standard', 'saga'] as const;
  expect(durees.map((d) => treveJusquau(partie(monde, d)))).toEqual([8, 14, 18]);
  expect(durees.map((d) => treveJusquau(partie(petit, d)))).toEqual([5, 8, 12]);
});

it('la chronique garde le jour où l’on a honoré une doléance, sur la grande carte seulement', () => {
  const g = visiter(neuve(), 'Doléance de Chausseterre', true);
  expect(ledgerInt(g, `doleance.jour.${lieu(g, 'Doléance de Chausseterre').uid}.P1`)).toBe(g.turn);
});

describe('« Et maintenant ? »', () => {
  const departs = (g: GameState): Depart[] => herosDebout(g, 'P1').map((hero) => ({ hero, champ: champDeMarche(monde, g, hero, g.players.P1!.fog) }));
  it('au premier jour, ne montre que du connu et la cité adverse la plus proche, sans rien modifier', () => {
    const g = neuve();
    const avant = garder.serializeState(g);
    const buts = butsProches(g, monde, 'P1', departs(g));
    expect(garder.serializeState(g) === avant).toBe(true);
    expect(buts.filter((b) => b.genre === 'adverse')).toEqual([expect.objectContaining({ nom: g.towns[g.players.P2!.towns[0]!]!.name, owner: 'P2' })]);
    for (const b of buts) if (b.genre !== 'adverse') expect(g.players.P1!.fog[b.at.row * monde.cols + b.at.col], b.nom).toBeGreaterThan(0);
  });

  it('tout découvert, donne le plus proche de chaque sorte, en jours de marche', () => {
    const g = neuve();
    g.players.P1!.fog.fill(1);
    const d = departs(g);
    const buts = butsProches(g, monde, 'P1', d);
    expect(buts.map((b) => b.genre === 'sceau' || b.genre === 'montjoie' ? 'marche' : b.genre)).toEqual(['bourg', 'marche', 'adverse']);
    const bourg = buts[0]!;
    const cout = (at: { col: number; row: number }): number => d[0]!.champ[at.row * monde.cols + at.col]!;
    for (const t of Object.values(g.towns)) if (!t.owner && cout(t.at) >= 0) expect(cout(t.at)).toBeGreaterThanOrEqual(cout(bourg.at));
    expect(bourg.jours).toBeGreaterThanOrEqual(1);
    g.players.P1!.seals = ['a', 'b', 'c'] as never;
    expect(['maison', 'montjoie']).toContain(butsProches(g, monde, 'P1', d)[1]!.genre);
    /* un second héros posé tout près passe devant */
    const pres = { ...chef(g), uid: 'H_pres', at: { ...bourg.at } };
    expect(butsProches(g, monde, 'P1', [...d, { hero: pres, champ: champDeMarche(monde, g, pres, g.players.P1!.fog) }])[0]).toMatchObject({ nom: bourg.nom, avec: 'H_pres', jours: 1 });
  });

  it('suit les papiers de la douane : vus, en poche, repris', () => {
    const g = neuve();
    const at = { ...chef(g).at };
    const poser = (uid: string, kind: MapObject['kind'], col: number, data: Record<string, unknown>): MapObject => (g.objects[uid] = { uid, kind, at: { col, row: 100 }, footprint: [], entrance: { col, row: 100 }, owner: null, data });
    /* on fabrique les nôtres : ceux de la carte ne comptent pas ici */
    for (const o of Object.values(g.objects)) if (o.kind === 'garde_frontiere' || o.kind === 'tente_clef') delete g.objects[o.uid];
    const bureau = poser('O_b', 'tente_clef', 40, { couleur: 'grenat' });
    const depot = poser('O_d', 'garde_frontiere', 60, { couleur: 'grenat', bureau: 'au col', ecus: 2000 });
    const etat = () => laissezPasser(g, monde, 'P1').map((l) => [l.obtenu, !!l.bureau, !!l.depot]);
    expect(etat()).toEqual([]);
    const voir = (o: MapObject): void => void (g.players.P1!.fog[o.at.row * monde.cols + o.at.col] = 1);
    voir(depot);
    expect(etat()).toEqual([[false, false, true]]);
    voir(bureau);
    visitObject(g, monde, chef(g), bureau);
    expect(etat()).toEqual([[true, true, true]]);
    visitObject(g, monde, chef(g), depot);
    expect(etat()).toEqual([]);
    expect(chef(g).at).toEqual(at);
  });
});

describe('les vrais lieux de la carte', () => {
  const tous = (g: GameState, kind: MapObject['kind']): MapObject[] => Object.values(g.objects).filter((o) => o.kind === kind);
  /** Le héros se tient sur le lieu, sa garde déjà battue. */
  const entrer = (g: GameState, o: MapObject): GameEvent[] => {
    const h = chef(g);
    h.at = { ...o.entrance };
    h.inTown = null;
    delete o.guard;
    return visitObject(g, monde, h, o);
  };

  it('chaque dépôt des saisies envoie au bon bureau, puis rend tout, une fois', () => {
    const g = neuve();
    const depots = tous(g, 'garde_frontiere').filter((o) => o.data.bureau);
    expect(depots).toHaveLength(3);
    for (const d of depots) {
      const bureau = tous(g, 'tente_clef').find((o) => o.data.couleur === d.data.couleur)!;
      const [avant, piece] = [g.players.P1!.resources.ecus, String(d.data.artifact)];
      expect(texte(entrer(g, d))).toContain(String(d.data.bureau));
      expect(g.players.P1!.resources.ecus).toBe(avant);
      expect(texte(entrer(g, bureau))).toContain(String(d.data.couleur));
      entrer(g, d);
      expect(g.players.P1!.resources.ecus).toBe(avant + 5000);
      expect(porte(chef(g), piece), piece).toBe(true);
      entrer(g, d);
      expect(g.players.P1!.resources.ecus).toBe(avant + 5000);
    }
  });

  it('chaque pierre levée mène à sa jumelle, et en ramène', () => {
    const g = neuve();
    const pierres = tous(g, 'monolithe');
    expect(pierres).toHaveLength(12);
    for (const o of pierres) {
      const jumelle = g.objects[String(o.data.jumeau) as MapObject['uid']]!;
      expect(jumelle.data.jumeau).toBe(o.uid);
      entrer(g, o);
      expect(chef(g).at, String(o.data.name)).toEqual(jumelle.entrance);
      expect(jumelle.guard).toBeUndefined();
    }
  });

  it('chaque grand repaire donne sa relique au premier qui le vide, et à lui seul', () => {
    const g = neuve();
    const repaires = tous(g, 'banque').filter((o) => Number(o.data.ecus) >= 12000 && o.data.artifact);
    expect(repaires).toHaveLength(4);
    for (const o of repaires) {
      const [avant, piece] = [g.players.P1!.resources.ecus, String(o.data.artifact)];
      entrer(g, o);
      expect(g.players.P1!.resources.ecus, String(o.data.name)).toBeGreaterThanOrEqual(avant + 12000);
      expect(porte(chef(g), piece), piece).toBe(true);
      expect(o.data.artifact).toBeFalsy();
    }
  });
});
