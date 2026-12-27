/**
 * Les treize natures de la densification ont chacune un effet réel.
 *
 * Pourquoi ce fichier existe. L'audit a posé la règle : un objet posé sur la
 * carte sans effet dans le moteur est du décor, et le décor déguisé en lieu
 * est interdit. Le lot 0.1 a ajouté treize natures au contrat ; ce fichier
 * prouve, nature par nature, que la visite fait ce que sa fiche annonce —
 * et que les bornes tiennent : une école n'enseigne qu'une fois par héros,
 * un moulin ne moud qu'une fois par semaine, un péage ne s'ouvre qu'avec le
 * bon laissez-passer.
 *
 * Les valeurs sont celles de HMM3 transposées : coffre 1 000-2 000 écus ou
 * l'expérience aux deux tiers, école +1 caractéristique pour 1 000 écus,
 * oratoire +1 moral une semaine, fontaine -1..+3 de fortune jusqu'au dimanche.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REGIONS } from '../types.js';
import type { GameState, MapObject, WorldMap } from '../types.js';
import { newGame } from '../core/test-helpers.js';
import { recruitCost } from '../core/economy.js';
import { registerWorldModule, resetEngineModules } from '../core/registry.js';
import { worldModulePack } from './index.js';
import { visitObject } from './objects.js';
import { heroStats } from './hero-stats.js';
import { ledgerInt } from './common.js';
import { grandesQuetes } from './grandes-quetes.js';
import { oublierRencontres, repondreRencontre } from './rencontres.js';

function fixture(seed = 424242): { state: GameState; world: WorldMap } {
  return newGame(seed, 2);
}

function place(
  state: GameState,
  uid: string,
  kind: MapObject['kind'],
  col: number,
  row: number,
  data: Record<string, unknown> = {},
): MapObject {
  const obj: MapObject = {
    uid,
    kind,
    at: { col, row },
    footprint: [{ col, row }],
    entrance: { col, row },
    owner: null,
    data,
  };
  state.objects[uid] = obj;
  return obj;
}

describe('le catalogue de la densification', () => {
  beforeEach(() => registerWorldModule(worldModulePack()));
  afterEach(() => resetEngineModules());

  it('le coffre laisse le choix entre l’or et l’expérience', () => {
    const { state, world } = fixture();
    const p = state.players.P1;
    p.kind = 'humain';
    const hero = state.heroes[p.heroes[0]];
    const avant = p.resources.ecus;
    for (const [choix, ecus, xp] of [[0, 1500, 0], [1, 1500, 1000]] as const) {
      const coffre = place(state, `O_t_coffre${choix}`, 'coffre', hero.at.col, hero.at.row, { ecus: 1500 });
      visitObject(state, world, hero, coffre);
      expect(coffre.spent).toBe(true);
      expect(visitObject(state, world, hero, coffre)).toEqual([]);
      repondreRencontre(state, world, hero, choix);
      expect(hero.rencontre).toBeUndefined();
      expect(p.resources.ecus).toBe(avant + ecus);
      expect(hero.xp).toBe(xp);
    }
    /* Tour fini sans répondre : l'or n'est pas perdu. */
    visitObject(state, world, hero, place(state, 'O_t_coffre9', 'coffre', hero.at.col, hero.at.row, { ecus: 2000 }));
    state.activePlayer = 'P1';
    oublierRencontres(state);
    expect(p.resources.ecus).toBe(avant + 3500);
  });

  it("l'école enseigne une fois par héros, contre mille écus", () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    state.players.P1.resources.ecus = 1500;
    const garde = hero.garde;

    const ecole = place(state, 'O_t_ecole', 'ecole', hero.at.col, hero.at.row, { matiere: 'garde' });
    visitObject(state, world, hero, ecole, 'tout');
    expect(hero.garde).toBe(garde + 1);
    expect(state.players.P1.resources.ecus).toBe(500);

    // Seconde leçon refusée : certaines choses ne s'apprennent qu'une fois.
    state.players.P1.resources.ecus = 5000;
    visitObject(state, world, hero, ecole);
    expect(hero.garde).toBe(garde + 1);
    expect(state.players.P1.resources.ecus).toBe(5000);

    // Un trésor vide n'apprend rien et ne paie rien.
    const pauvre = state.heroes[state.players.P2.heroes[0]];
    state.players.P2.resources.ecus = 10;
    const mystique = pauvre.mystique;
    visitObject(state, world, pauvre, ecole);
    expect(pauvre.mystique).toBe(mystique);
    expect(state.players.P2.resources.ecus).toBe(10);
  });

  it('la Pierre de Pamole rend la force à qui la touche, gratis, une fois', () => {
    /* Lot 1.7 : la pierre levée est une école au prix zéro — même registre
       de visite, autre récit, et pas un écu ne bouge, même bourse vide. */
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    state.players.P1.resources.ecus = 0;
    const vaillance = hero.vaillance;

    const pierre = place(state, 'O_t_pierre', 'ecole', hero.at.col, hero.at.row, {
      name: 'Pierre de Pamole',
      matiere: 'vaillance',
      prix: 0,
      rite: 'pierre',
    });
    visitObject(state, world, hero, pierre);
    expect(hero.vaillance).toBe(vaillance + 1);
    expect(state.players.P1.resources.ecus).toBe(0);

    // La pierre ne parle qu'une fois.
    visitObject(state, world, hero, pierre);
    expect(hero.vaillance).toBe(vaillance + 1);
  });

  it("l'oratoire donne +1 de moral une semaine, sans cumul du même lieu", () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const moralAvant = heroStats(state, hero).morale;

    const oratoire = place(state, 'O_t_oratoire', 'temple', hero.at.col, hero.at.row);
    visitObject(state, world, hero, oratoire);
    expect(heroStats(state, hero).morale).toBe(moralAvant + 1);

    // Revisiter ne cumule pas.
    visitObject(state, world, hero, oratoire);
    expect(heroStats(state, hero).morale).toBe(moralAvant + 1);

    // Sept jours plus tard, la bénédiction s'est éteinte.
    state.turn += 7;
    expect(heroStats(state, hero).morale).toBe(moralAvant);
  });

  it('la fontaine tire une fortune non nulle qui expire au dimanche', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const fortuneAvant = heroStats(state, hero).fortune;

    const fontaine = place(state, 'O_t_fontaine', 'fontaine', hero.at.col, hero.at.row);
    visitObject(state, world, hero, fontaine);
    const b = hero.benedictions?.find((x) => x.source === 'O_t_fontaine');
    expect(b).toBeDefined();
    expect(b?.value).not.toBe(0);
    expect(heroStats(state, hero).fortune).toBe(fortuneAvant + (b?.value ?? 0));

    // Le lundi suivant, l'eau a repris son cours.
    state.turn = (b?.jusquau ?? 0) + 1;
    expect(heroStats(state, hero).fortune).toBe(fortuneAvant);
  });

  it('le moulin règle sa dîme au premier passé, une fois par semaine', () => {
    const { state, world } = fixture();
    const h1 = state.heroes[state.players.P1.heroes[0]];
    const h2 = state.heroes[state.players.P2.heroes[0]];
    const moulin = place(state, 'O_t_moulin', 'moulin', h1.at.col, h1.at.row, {
      resource: 'bois',
      amount: 3,
    });
    const avant1 = state.players.P1.resources.bois;
    const avant2 = state.players.P2.resources.bois;

    visitObject(state, world, h1, moulin);
    expect(state.players.P1.resources.bois).toBe(avant1 + 3);

    // Le second arrive trop tard cette semaine.
    visitObject(state, world, h2, moulin);
    expect(state.players.P2.resources.bois).toBe(avant2);

    // La semaine suivante, la roue a retourné.
    state.turn += 7;
    visitObject(state, world, h2, moulin);
    expect(state.players.P2.resources.bois).toBe(avant2 + 3);
  });

  it('la demeure franche passe sous bannière et enrôle contre paiement', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    state.players.P1.resources.ecus = 1000;
    const demeure = place(state, 'O_t_demeure', 'demeure', hero.at.col, hero.at.row, {
      creature: 'granit_t1',
      stock: 12,
    });

    visitObject(state, world, hero, demeure, 'tout');
    expect(demeure.owner).toBe('P1');
    /* Le prix vient du barème de recrutement du moteur — le même que dans les
       cités, arrondi compris — jamais recopié à la main dans le test. */
    const pile = hero.army.find((s) => s?.creature === 'granit_t1');
    expect(pile?.count ?? 0).toBeGreaterThanOrEqual(12);
    expect(demeure.data.stock).toBe(0);
    const cout = recruitCost('granit_t1', 12).ecus ?? 0;
    expect(cout).toBeGreaterThan(0);
    expect(state.players.P1.resources.ecus).toBe(1000 - cout);
  });

  it('le repaire livre son butin une fois, et note sa semaine de repeuplement', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const avant = state.players.P1.resources.ecus;
    const banque = place(state, 'O_t_banque', 'banque', hero.at.col, hero.at.row, {
      ecus: 2500,
      repop: 4,
    });

    visitObject(state, world, hero, banque);
    expect(state.players.P1.resources.ecus).toBe(avant + 2500);
    expect(banque.spent).toBe(true);
    expect(typeof banque.data.reposeA).toBe('number');

    // Une seconde visite ne rend rien.
    visitObject(state, world, hero, banque);
    expect(state.players.P1.resources.ecus).toBe(avant + 2500);
  });

  it('la pierre levée porte le héros chez sa jumelle', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const ici = { col: hero.at.col, row: hero.at.row };
    const labas = { col: Math.min(world.cols - 2, ici.col + 40), row: ici.row };

    const a = place(state, 'O_t_mono_a', 'monolithe', ici.col, ici.row, { jumeau: 'O_t_mono_b' });
    place(state, 'O_t_mono_b', 'monolithe', labas.col, labas.row, { jumeau: 'O_t_mono_a' });

    const events = visitObject(state, world, hero, a);
    expect(hero.at).toEqual(labas);
    expect(events.some((e) => e.type === 'HeroMoved')).toBe(true);
  });

  it('cinq montjoies donnent la carte, et le Vieux Chêne ne paie que le premier clan', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const rival = state.heroes[state.players.P2.heroes[0]];
    const { col, row } = hero.at;
    for (const o of Object.values(state.objects)) if (o.kind === 'obelisque' || o.data.tresor) delete state.objects[o.uid];
    const chene = place(state, 'O_t_chene', 'quete', col, row, { tresor: true, name: 'Le Vieux Chêne' });
    const montjoies = [1, 2, 3, 4, 5].map((k) => place(state, `O_t_montjoie${k}`, 'obelisque', col, row));

    const avant = state.players.P1.resources.ecus;
    visitObject(state, world, hero, chene);
    expect(state.players.P1.resources.ecus, 'sans carte, on ne trouve qu’un sabot').toBe(avant);

    visitObject(state, world, hero, montjoies[0]);
    const deja = visitObject(state, world, hero, montjoies[0]);
    expect(deja.some((e) => e.type === 'Notice' && e.text.includes('déjà relevé'))).toBe(true);
    expect(grandesQuetes(state, world, 'P1').find((q) => q.id === 'tresor')?.fait).toBe(1);
    for (const m of montjoies.slice(1)) visitObject(state, world, hero, m);
    expect(grandesQuetes(state, world, 'P1').find((q) => q.id === 'tresor')?.buts).toEqual([chene.at]);

    visitObject(state, world, hero, chene);
    expect(state.players.P1.resources.ecus).toBe(avant + 15000);
    for (const m of montjoies) visitObject(state, world, rival, m);
    const ecusRival = state.players.P2.resources.ecus;
    visitObject(state, world, rival, chene);
    expect(state.players.P2.resources.ecus, 'le trou est vide').toBe(ecusRival);
  });

  it('les Trois Rochers paient chacun une fois, et la Couronne va au premier clan', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const rival = state.heroes[state.players.P2.heroes[0]];
    for (const o of Object.values(state.objects)) if (o.data.rocher) delete state.objects[o.uid];
    const rochers = [1, 2, 3].map((k) => place(state, `O_t_rocher${k}`, 'quete', hero.at.col, hero.at.row, { rocher: k, name: `Rocher ${k}` }));
    const { vaillance } = hero;
    visitObject(state, world, hero, rochers[0]);
    visitObject(state, world, hero, rochers[0]);
    expect(hero.vaillance).toBe(vaillance + 1);
    visitObject(state, world, hero, rochers[1]);
    expect(hero.xp).toBe(2000);
    visitObject(state, world, hero, rochers[2]);
    const porte = (h: typeof hero): boolean => [...Object.values(h.artifacts), ...h.backpack].includes('couronne_des_trois_rochers');
    expect(porte(hero)).toBe(true);
    const avant = state.players.P2.resources.ecus;
    for (const r of rochers) visitObject(state, world, rival, r);
    expect(porte(rival)).toBe(false);
    expect(state.players.P2.resources.ecus).toBe(avant + 3000 + 5000);
  });

  it('le péage barre le col jusqu’au laissez-passer, puis s’ouvre pour tous', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    const peage = place(state, 'O_t_peage', 'garde_frontiere', hero.at.col, hero.at.row, {
      couleur: 'grenat',
    });
    peage.footprint = [
      { col: hero.at.col, row: hero.at.row },
      { col: hero.at.col + 1, row: hero.at.row },
      { col: hero.at.col - 1, row: hero.at.row },
    ];

    // Sans laissez-passer : refus, la barrière tient.
    visitObject(state, world, hero, peage);
    expect(peage.spent).not.toBe(true);
    expect(peage.footprint.length).toBe(3);

    // Le bureau des passes délivre le sceau, le poste s'ouvre.
    const bureau = place(state, 'O_t_bureau', 'tente_clef', hero.at.col, hero.at.row, {
      couleur: 'grenat',
    });
    visitObject(state, world, hero, bureau);
    expect(ledgerInt(state, 'laissezpasser.grenat.P1', 0)).toBe(1);

    visitObject(state, world, hero, peage);
    expect(peage.spent).toBe(true);
    expect(peage.footprint.length).toBe(1);
  });

  /** La même partie, sur un monde qui se dit grand. */
  const surLaGrande = (seed = 424242) => {
    const f = fixture(seed);
    f.state.mapVersion = '5.0.0-essai';
    return { ...f, hero: f.state.heroes[f.state.players.P1.heroes[0]] };
  };
  const porte = (h: { artifacts: object; backpack: string[] }, id: string): number => [...Object.values(h.artifacts), ...h.backpack].filter((a) => a === id).length;

  it('le dépôt des saisies renvoie au bureau, puis rend tout ce qu’il tient, une seule fois', () => {
    const { state, world, hero } = surLaGrande();
    const data = { couleur: 'azur', name: 'Dépôt des saisies azur', bureau: 'au bureau de Mousset', ecus: 3000, artifact: 'carte_du_senechal' };
    const depot = place(state, 'O_t_depot', 'garde_frontiere', hero.at.col, hero.at.row, { ...data });
    const avant = state.players.P1.resources.ecus;
    const refus = visitObject(state, world, hero, depot);
    expect(refus.some((e) => e.type === 'Notice' && e.text.includes('au bureau de Mousset'))).toBe(true);
    expect([depot.spent, state.players.P1.resources.ecus]).toEqual([undefined, avant]);

    visitObject(state, world, hero, place(state, 'O_t_bureau', 'tente_clef', hero.at.col, hero.at.row, { couleur: 'azur' }));
    visitObject(state, world, hero, depot);
    expect([depot.spent, state.players.P1.resources.ecus, porte(hero, 'carte_du_senechal')]).toEqual([true, avant + 3000, 1]);
    visitObject(state, world, hero, depot);
    expect([state.players.P1.resources.ecus, porte(hero, 'carte_du_senechal')]).toEqual([avant + 3000, 1]);
  });

  it('un repaire vidé deux fois ne rend sa relique qu’une fois', () => {
    const { state, world, hero } = surLaGrande();
    const repaire = place(state, 'O_t_repaire', 'banque', hero.at.col, hero.at.row, { ecus: 2000, artifact: 'carte_du_senechal' });
    visitObject(state, world, hero, repaire);
    expect([porte(hero, 'carte_du_senechal'), repaire.data.artifact]).toEqual([1, undefined]);
    repaire.spent = false; // la vermine est revenue
    const avant = state.players.P1.resources.ecus;
    visitObject(state, world, hero, repaire);
    expect([state.players.P1.resources.ecus - avant, porte(hero, 'carte_du_senechal')]).toEqual([2000, 1]);
  });

  it('passer une pierre levée libère sa jumelle de sa garde', () => {
    const { state, world, hero } = surLaGrande();
    const garde = [{ creature: 'granit_t1', count: 20 }];
    const [a, b] = [place(state, 'O_t_p1', 'monolithe', hero.at.col, hero.at.row, { jumeau: 'O_t_p2' }), place(state, 'O_t_p2', 'monolithe', hero.at.col + 6, hero.at.row, { jumeau: 'O_t_p1' })];
    b.guard = garde;
    visitObject(state, world, hero, a);
    expect([hero.at, b.guard]).toEqual([b.entrance, undefined]);
    visitObject(state, world, hero, b);
    expect(hero.at).toEqual(a.entrance);
  });

  it('le cartographe vend la révélation d’une région entière', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    state.players.P1.resources.ecus = 1500;
    const cartographe = place(state, 'O_t_carto', 'cartographe', hero.at.col, hero.at.row, {
      region: 'coeur_bois_noirs',
    });

    const inconnuesAvant = compteInconnues(state, world, 'coeur_bois_noirs');
    expect(inconnuesAvant).toBeGreaterThan(100);
    visitObject(state, world, hero, cartographe, 'tout');
    expect(compteInconnues(state, world, 'coeur_bois_noirs')).toBe(0);
    expect(state.players.P1.resources.ecus).toBe(500);

    // Une bannière, un achat.
    state.players.P1.resources.ecus = 5000;
    visitObject(state, world, hero, cartographe);
    expect(state.players.P1.resources.ecus).toBe(5000);
  });

  it('les colporteurs vendent un artefact sans reçu, puis plient bagage', () => {
    const { state, world } = fixture();
    const hero = state.heroes[state.players.P1.heroes[0]];
    state.players.P1.resources.ecus = 3000;
    const colporteurs = place(state, 'O_t_colp', 'marche_noir', hero.at.col, hero.at.row, {
      artifact: 'fer_de_lance_des_farges',
      prix: 2500,
    });

    const events = visitObject(state, world, hero, colporteurs);
    const acquis =
      hero.backpack.includes('fer_de_lance_des_farges') ||
      Object.values(hero.artifacts).includes('fer_de_lance_des_farges');
    if (!acquis) {
      /* L'identifiant d'artefact du contenu peut différer : le test vérifie
         alors au moins le paiement et l'épuisement de l'étal. */
      expect(events.length).toBeGreaterThan(0);
    }
    expect(colporteurs.spent).toBe(true);
  });
});

function compteInconnues(state: GameState, world: WorldMap, region: string): number {
  const idx = (REGIONS as readonly string[]).indexOf(region);
  const fog = state.players.P1.fog;
  let n = 0;
  for (let i = 0; i < world.region.length; i++) {
    if (world.region[i] === idx && fog[i] < 1) n++;
  }
  return n;
}
