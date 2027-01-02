/**
 * La régie : elle enchaîne la carte, les combats et les cités, déroule les
 * événements du moteur dans l'ordre et à une allure que l'œil suit, et dit à
 * l'interface ce qu'il faut montrer. Aucune règle ici.
 */
import { allureChoisie } from '../logique/rythme.js';
import { HEROES, provocation, replique, SPELLS, type DoyenneId, type Occasion } from '@auvergne/content';
import { aguets, applyCombatAction, applyCommand, dayOf, etageDe, etatDuLieu, fogAt, joursAvantLaFin, playerName, previewAutoResolve, regleDuSerment, regles, resolveCombatOutcome, sameCoord, sermentEnCours, soireeDe, vueDesLieux, weekOf } from '@auvergne/engine';
import type { CombatAction, CombatLogEntry, CombatState, Command, EtatDuLieu, GameEvent, GameState, HeroInstance, HeroUid, MapCoord, ObjectUid, PlayerId, ResourceKey, Resources, TownUid, WorldMap } from '@auvergne/engine';
import type { Vector3 } from 'three';
import type { Carte } from '../carte/carte.js';
import type { Etage } from '../carte/etages.js';
import type { SceneCite } from '../cite/scene.js';
import type { SceneCombat } from '../combat/scene.js';
import { demarrerTheme, jouerEffet, taireTheme } from '../landing/audio-bridge.js';
import { aRaconter, campDuJoueur, lieuDuCombat, type Camp } from '../logique/combat.js';
import { batailleAuBout } from '../logique/passage.js';
import { casesAtteignables } from '../logique/portee.js';
import { repondreAuxRemparts } from '../online/partie.js';
import { envoisEnVol } from '../online/relais.js';
import { Moteur } from '../rendu/moteur.js';
import { navigate, route } from '../router.js';
import { CLANS, PUBLIQUE } from '../edition/index.js';
import { mesurer, noterLePremierOrdre } from '../edition/mesures.js';
import { derniereEnLigne, partieReprenable } from '../state/persistence.js';
import { duel, enPersonne, noterMonOrdre } from '../state/duel.js';
import { chargerPartie, passerLAppareil, confirmerChemin, consommerEvenements, dispatch, getState, poserNotice, previsualiserChemin, quitterPartie, resteUnHumain, selectionner, subscribe, viderSauvegarde, defenseurAttendu } from '../state/store.js';
import type { DispatchResult } from '../state/types.js';
import { couleurDe, imgHeros } from '../ui/bases.js';
import { magasin } from '../ui/magasin.js';
import { enRechargement, sansRecharger } from '../rechargement.js';
import { envoler } from './envol.js';
import { relever } from './exploits.js';
import type { siegeDOuverture } from '../state/siege.js';
import { actualiser, chefDe, dejaDit, duRecit, encoreVraie, enVue, memoireDe, memoireNeuve, nomNu, nouvelleDuMatin, retenir, type Gazette, type Memoire } from './nouvelles.js';
import { ouvrirLOreille } from './oreille.js';
import { plonger } from './plongee.js';
import { annonce, dureeAnnonce, nomDuLieu, raconter, type Annonce } from './recits.js';
import { apporter, dejaVu, MISES, sceneDeFin, visageDe, type Scene } from './tableaux.js';

type SiegeDOuverture = Awaited<ReturnType<typeof siegeDOuverture>>;
export type Lieu = 'menu' | 'carte' | 'combat' | 'cite';

export interface Bilan {
  gagne: boolean;
  camp: Camp;
  avant: CombatState;
  apres: CombatState;
  evenements: GameEvent[];
  /** réglé d'un coup, mais pas encore accepté : la partie n'a pas bougé */
  propose: boolean;
}

/** Un coup de bataille à montrer : la partie d'où il part, le champ avant et après, et ce qu'il a déclenché. */
interface Coup {
  g: GameState;
  avant: CombatState;
  apres: CombatState;
  evenements: readonly GameEvent[];
}

export interface EtatRegie {
  lieu: Lieu;
  /** une animation se joue : l'interface attend */
  occupe: boolean;
  /** `image` : le tableau derrière la jauge ; absent, celui des cousins */
  chargement: { texte: string; k: number; image?: string } | null;
  /** l'étage de la carte que l'on regarde */
  etage: Etage;
  annonces: Annonce[];
  jour: { titre: string; sous: string; clef: number; dame?: DoyenneId } | null;
  /** affrontement qui attend le choix du joueur : mener la bataille ou déléguer */
  prelude: CombatState | null;
  /** ce que montre la scène de combat (en retard d'une animation sur le moteur) */
  combat: CombatState | null;
  /** le coup qu'on vient de voir : il reste écrit jusqu'au suivant */
  coup: CombatLogEntry | null;
  /** change à chaque champ de bataille dressé */
  arene: number;
  bilan: Bilan | null;
  cite: TownUid | null;
  /** à qui passer l'appareil, en partie sur un seul écran */
  passation: PlayerId | null;
  gains: { clef: number; x: number; y: number; delta: Partial<Resources> }[];
  /** le trésor tel qu'on le montre : il attend que le butin y tombe */
  caisse: Resources | null;
  attente: string | null;
  /** le décor 3D de l'accueil est prêt */
  decor: boolean;
  fin: { gagne: boolean; raison: string } | null;
  /** ce que le héros vient de dire, au-dessus de sa barre */
  parole: { clef: number; heros: HeroUid; texte: string } | null;
  /** premier matin : la carte de visite des autres maisons est sur la table */
  presentation: boolean;
  /** deux héros de la maison se sont rejoints : ils s'échangent troupes et trésors */
  echange: { de: HeroUid; a: HeroUid } | null;
  /** un grand tableau prend tout l'écran */
  scene: Scene | null;
}

let clefs = 1;
const titreDuJour = (t: number): string => (dayOf(t) === 1 ? `Semaine ${weekOf(t)}` : `Jour ${dayOf(t)}`);
/** Ce qui distingue deux moments d'une bataille. */
const empreinte = (c: CombatState | null): string => (c ? JSON.stringify([c.round, c.activeIndex, c.order, c.units, c.placement, c.catapulte]) : '');
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
type Gain = Extract<GameEvent, { type: 'ResourcesChanged' }>;
/** Teinte et bruit de chaque école, sur la carte. */
const ECOLES = { braises: [0xff7a22, 'flamme'], sources: [0x4fb8ff, 'vague'], brumes: [0xb9a8ff, 'spectre'], racines: [0x7ed04a, 'ronces'] } as const;

export class Regie {
  readonly etat = magasin<EtatRegie>({ lieu: 'menu', occupe: false, chargement: null, etage: 0, annonces: [], jour: null, prelude: null, combat: null, coup: null, arene: 0, bilan: null, cite: null, passation: null, gains: [], caisse: null, attente: null, decor: false, fin: null, parole: null, presentation: false, echange: null, scene: null });
  carte: Carte | null = null;
  combat: SceneCombat | null = null;
  cite: SceneCite | null = null;
  /** allure des batailles : 1 posée, 2 rapide */
  vitesse = allureChoisie();
  /** facteur de durée des marches sur la carte (les essais automatiques le réduisent) */
  hate = 1;
  private mondeCharge: unknown = null;
  private deroule = false;
  private portee: { h: HeroUid; mvt: number; at: MapCoord } | null = null;

  constructor(readonly moteur: Moteur) {
    subscribe(() => void this.suivre());
    /* le cousin d'en face vient de prendre le commandement : plus question de régler l'affaire d'un coup */
    duel.ecouter(() => {
      const { d } = duel.lire();
      if (!d || !enPersonne(d) || !this.etat.lire().bilan?.propose) return;
      this.refuser();
      poserNotice(`${d.autre} prend sa défense en main : il va falloir se battre.`);
    });
  }

  private poser(p: Partial<EtatRegie>): void {
    this.etat.poser(p);
  }

  /** Pose (ou lève) l'écran d'attente. */
  patienter(texte: string | null, k = 0.03): void {
    this.poser({ chargement: texte ? { texte, k } : null });
  }

  /* ───────────────── Accueil ───────────────── */

  private vitrine: SceneCite | null = null;
  private vitrineEnCours = false;
  /** Derrière le menu : une cité au couchant, que la caméra survole sans hâte. */
  async accueillir(): Promise<void> {
    if (this.etat.lire().lieu !== 'menu' || this.vitrineEnCours) return;
    if (this.vitrine) {
      this.moteur.montrer(this.vitrine);
      return;
    }
    /* un téléphone tenu droit a sa peinture : la carte graphique se repose, et la carte se prépare plus tôt */
    if (matchMedia('(orientation:portrait) and (max-width:900px)').matches) {
      this.moteur.reposer();
      if (this.siegeDAbord()) void this.appreterLeSiege();
      else this.devancer();
      return;
    }
    this.vitrineEnCours = true;
    /* une partie attend : c'est elle qu'on vient rouvrir */
    if (derniereEnLigne() !== null || partieReprenable()) this.devancer();
    try {
      if (this.siegeDAbord()) await this.appreterLeSiege();
      if (this.etat.lire().lieu !== 'menu' || this.etat.lire().chargement) return;
      const { SceneCite, vitrine } = await import('../cite/scene.js');
      const faction = CLANS[new Date().getDate() % CLANS.length]!;
      const s = await SceneCite.creer(this.moteur, vitrine(faction), null, faction === 'granit' ? 0.8 : 0.74);
      if (this.etat.lire().lieu !== 'menu' || this.etat.lire().chargement) {
        s.liberer();
        return;
      }
      s.flanerie = true;
      this.vitrine = s;
      this.moteur.montrer(s);
      this.poser({ decor: true });
    } catch {
      /* pas de cité derrière le menu : la toile peinte suffit */
    } finally {
      this.vitrineEnCours = false;
      if (!this.siegeDAbord()) this.devancer();
    }
  }
  private avance: Promise<unknown> | null = null;
  /** Va chercher la carte sans attendre qu'on la demande. */
  devancer(): void {
    this.avance ??= sansRecharger(() => import('../carte/avance.js').then((m) => m.devancerLaCarte(this.moteur.qualite)));
  }
  /** La démo mène au siège, et c'est lui qui prend de l'avance ; la carte attend la fin du siège, ou une partie à reprendre. */
  private siegeDAbord(): boolean {
    return PUBLIQUE && derniereEnLigne() === null && !partieReprenable();
  }
  private appret: Promise<void> | null = null;
  private siegePret: SiegeDOuverture | null = null;
  /** Charge le siège pendant qu'on lit l'accueil, puis le monte tout entier : « Play » n'a plus qu'à lever le rideau. */
  private appreterLeSiege(): Promise<void> {
    return (this.appret ??= (async () => {
      if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
      try {
        const [{ devancerLeSiege }, { siegeDOuverture }] = await Promise.all([import('../edition/avance-siege.js'), import('../state/siege.js')]);
        await devancerLeSiege(this.moteur.qualite, false);
        if (this.etat.lire().lieu !== 'menu' || this.sieges) return;
        const siege = await siegeDOuverture();
        if (this.etat.lire().lieu !== 'menu' || this.sieges) return;
        this.siegePret = siege;
        await this.dresserLeChamp(siege.state, siege.world, true);
      } catch {
        /* le siège se chargera quand on le demandera */
      }
    })());
  }
  private fermerVitrine(): void {
    if (!this.vitrine) return;
    const v = this.vitrine;
    this.vitrine = null;
    this.poser({ decor: false });
    v.liberer();
  }

  /* ───────────────── Entrée en partie ───────────────── */

  private entrees: Promise<void> = Promise.resolve();
  /** Prépare la carte de la partie chargée ; rend la main quand elle est à l'écran. */
  entrer(): Promise<void> {
    /* une entrée à la fois : l'adresse peut changer pendant que la carte se charge */
    this.entrees = this.entrees.then(() => this.faireEntrer());
    return this.entrees;
  }

  private async faireEntrer(): Promise<void> {
    const { game, world, localPlayer } = getState();
    if (!game || !world || !localPlayer) return;
    if (this.mondeCharge !== world) {
      try {
        await this.deplierLaCarte(game, world, localPlayer);
      } catch {
        this.mondeCharge = null;
        if (await enRechargement()) return;
        this.poser({ lieu: 'menu', chargement: null });
        navigate({ name: 'accueil' }, true);
        if (this.vitrine) this.moteur.montrer(this.vitrine);
        poserNotice('La carte n’a pas pu se charger. Votre partie est en sûreté : touchez « Reprendre » pour réessayer.');
        return;
      }
    } else {
      if (this.carte && this.etat.lire().lieu === 'menu') {
        this.moteur.montrer(this.carte.ici);
        this.poser({ lieu: 'carte' });
      }
      this.poser({ chargement: null });
    }
    if (this.etat.lire().lieu === 'carte' && !this.ouvre) demarrerTheme('aventure');
    void this.suivre();
  }

  private sieges = 0;
  /** Le siège d'ouverture : une bataille montée d'avance, sans carte autour. La partie en cours, déjà gardée, attend son tour. */
  async ouvrirLeSiege(): Promise<void> {
    /* sorti, puis revenu avant que le premier soit monté : seul le dernier demandé s'ouvre */
    const n = ++this.sieges;
    const voulu = (): boolean => n === this.sieges;
    this.poser({ bilan: null, chargement: { texte: 'On sort les échelles de la grange…', k: 0.2 } });
    void viderSauvegarde();
    if (PUBLIQUE && !this.siegePret) void import('../edition/avance-siege.js').then((m) => m.devancerLeSiege(this.moteur.qualite, true)).catch(() => undefined);
    try {
      const siege = this.siegePret ?? (await (await import('../state/siege.js')).siegeDOuverture());
      if (!voulu()) return;
      /* monté pendant l'accueil : ce champ-là est le bon, on ne le range pas avec le reste */
      const pret = this.siegePret ? this.champ : null;
      this.siegePret = null;
      if (pret) this.champ = null;
      this.quitterCombat();
      this.champ = pret;
      this.quitterCite();
      this.moteur.reposer();
      this.carte?.liberer();
      this.carte = null;
      this.mondeCharge = null;
      chargerPartie({ ...siege, demo: true });
      this.poser({ lieu: 'combat', combat: null, cite: null, prelude: null, fin: null, annonces: [], jour: null, passation: null });
      this.fermerVitrine();
      await this.livrer();
      if (PUBLIQUE && voulu()) mesurer('siege-lance');
    } catch {
      /* dit ci-dessous */
    }
    if (!voulu() || this.combat) return;
    navigate({ name: 'accueil' }, true);
    poserNotice('Le siège n’a pas pu se monter. Réessayez dans un instant.');
  }

  quitterLeSiege(): void {
    this.sieges++;
    quitterPartie();
    this.quitter();
    /* « Une vraie partie » ne repasse pas par l'accueil : sans cela, l'air de la victoire y tourne encore */
    demarrerTheme('accueil');
  }

  private async deplierLaCarte(game: GameState, world: WorldMap, moi: PlayerId): Promise<void> {
    this.quitterCombat();
    this.quitterCite();
    this.tourPris = '';
    this.jourVu = '';
    this.poser({ lieu: 'carte', chargement: { texte: 'On relève le cadastre du Forez…', k: 0.05 }, bilan: null, combat: null, prelude: null, annonces: [], cite: null, fin: null, presentation: false, echange: null });
    this.enCoulisse = [];
    this.baisserLeRideau();
    await pause(30);
    this.moteur.reposer();
    this.carte?.liberer();
    this.carte = null;
    this.portee = null;
    /* ce qui se racontait sur l'autre carte s'est arrêté avec elle */
    this.deroule = false;
    const { Carte } = await import('../carte/carte.js');
    const etapes = ['On plante les sapins, un par un…', 'On remplit les ruisseaux…', 'On réveille les gardes…', 'On chauffe la soupe…'];
    const h = this.premierHeros(game, moi);
    const t = game.players[moi]?.towns[0];
    const ou = h ? game.heroes[h]!.at : t ? game.towns[t]!.at : { col: world.cols >> 1, row: (world.dessous ?? world.rows) >> 1 };
    const carte = await Carte.creer(this.moteur, world, (k) => this.poser({ chargement: { texte: etapes[Math.min(3, Math.floor(k * 4))]!, k } }), ou);
    this.carte = carte;
    this.mondeCharge = world;
    this.brancherCarte(carte);
    this.poser({ etage: carte.etage });
    carte.synchroniser(game, moi, true);
    carte.placer(ou.col + 0.5, ou.row + 0.5, 26);
    carte.reglerHeure(0.2, true);
    if (h) selectionner({ kind: 'heros', uid: h });
    this.poser({ chargement: { texte: 'On chauffe la soupe…', k: 0.94 } });
    /* châteaux et héros sont posés avant que le rideau ne se lève ; un réseau lent ne le retient pas longtemps */
    await (await import('../rendu/modeles.js')).modelesPrets(7000);
    await this.moteur.appreter(carte.ici);
    this.moteur.montrer(carte.ici);
    this.fermerVitrine();
    void carte.voler(ou.col + 0.5, ou.row + 0.5, 15, 2.4);
    this.poser({ chargement: null });
    this.demarrerJour(game, moi);
    void pause(6000).then(() => {
      if (this.carte !== carte) return;
      const c = this.moteur.canevas;
      return sansRecharger(() => import('../carte/avance.js').then((m) => m.devancerLaSuite(this.moteur.qualite, game.players[moi]?.faction ?? 'granit', c.clientWidth < c.clientHeight, carte.ambiance.heure)));
    });
  }

  /** dernier jour annoncé : il ne l'est qu'une fois, que la nouvelle vienne du moteur ou du serveur */
  private jourVu = '';
  private demarrerJour(g: GameState, moi: PlayerId): void {
    if (g.activePlayer !== moi) {
      const autre = g.players[g.activePlayer];
      this.poser({ attente: this.nomEnAttente(g) });
      /* à plusieurs sur le même écran, le sort peut donner la main à un autre */
      if (autre?.kind === 'humain' && !this.enLigne) this.poser({ passation: g.activePlayer });
      return;
    }
    this.jourVu = `${moi}:${g.turn}`;
    this.poser({ attente: null, jour: this.bandeau(g, g.turn, '') });
  }
  /** Ce que dit le jour qui se lève. Mimi se dérange pour le premier, et pour les derniers d'une soirée. */
  private bandeau(g: GameState, tour: number, sous: string): NonNullable<EtatRegie['jour']> {
    const mimi = (titre: string, mot: string): NonNullable<EtatRegie['jour']> => ({ titre, sous: `« ${mot} »`, dame: 'mimi', clef: clefs++ });
    if (tour === 1) return mimi(titreDuJour(tour), soireeDe(g) ? 'Dans cinq semaines, je compte vos conquêtes. Pas vos économies.' : regleDuSerment(g) ? 'Le comté ira à qui le tiendra deux semaines. La vaisselle aussi.' : 'Le comté ira au dernier debout. La vaisselle aussi.');
    const serment = sermentEnCours(g);
    if (serment) {
      const moi = serment.player === getState().localPlayer;
      const nom = playerName(g, serment.player);
      /* le lendemain du jour où le pays a basculé, puis quand cela presse */
      if (serment.reste === (regleDuSerment(g)?.jours ?? 0) - 1) return moi ? mimi('Le pays est à vous', 'Deux semaines à tenir, et on sort la nappe brodée. Gardez vos cités.') : mimi(`${nom} tient le pays`, 'Dans deux semaines, tout le monde lui dira « Monseigneur ». Reprenez-lui une cité, vite.');
      if (serment.reste === 7) return moi ? mimi('Encore sept jours', 'Ne perdez pas une cité maintenant, j’ai déjà commandé la brioche.') : mimi(`Sept jours avant le serment`, `Le comté apprend déjà le nom de ${nom} par cœur. Une cité reprise, et il l’oublie.`);
      if (serment.reste === 1) {
        void apporter(moi ? 'sacre' : 'defaite');
        return moi ? mimi('Dernier jour', 'Demain, le comté vous prête serment. Ce soir, fermez bien les portes.') : mimi('Dernier jour', `Demain, c’est ${nom} qu’on sacre. Si vous avez un siège en réserve, c’est maintenant.`);
      }
    }
    const reste = joursAvantLaFin(g);
    if (reste === 7) return mimi('Dernière semaine', 'Sept jours, et je compte les châteaux. Ceux qu’on allait prendre ne comptent pas.');
    if (reste === 1) {
      /* ce soir, l'un des deux paraîtra */
      void apporter('sacre');
      void apporter('defaite');
      return mimi('Dernier jour', 'Ce soir, je ferme le livre. Si vous aviez une bêtise à faire, c’est maintenant.');
    }
    return { titre: titreDuJour(tour), sous, clef: clefs++ };
  }

  quitter(): void {
    /* une marche en cours attend d'être dessinée : la carte s'en va, on la conclut */
    this.carte?.acheverLesMarches();
    this.quitterCombat();
    /* une bataille rendue ne finit pas ses gestes : la partie rouverte attendrait toujours leur fin */
    this.ouvre = this.referme = false;
    if (this.cite && this.carte) this.moteur.montrer(this.carte.ici);
    this.quitterCite();
    this.enCoulisse = [];
    this.baisserLeRideau();
    this.poser({ lieu: 'menu', occupe: false, bilan: null, prelude: null, combat: null, presentation: false, echange: null, annonces: [], cite: null, jour: null, passation: null, fin: null, chargement: null });
    void this.accueillir();
  }

  private brancherCarte(c: Carte): void {
    c.evenements.etage = (etage) => {
      this.poser({ etage });
      jouerEffet('porte');
    };
    c.evenements.creuser = (etage, k) => {
      const mots = etage ? ['On descend. Attention à la tête, puis à la marche…', 'On allume les lanternes, une par une…', 'On compte les champignons…', 'On évite de compter les yeux…'] : ['On remonte. Ça va piquer les yeux…', 'On retrouve le ciel, là où on l’avait laissé…', 'On secoue la poussière…', 'On respire un grand coup…'];
      this.poser({ chargement: k === null ? null : { texte: mots[Math.min(3, Math.floor(k * 4))]!, k, ...(etage ? { image: '/img/tableaux/descente.webp' } : {}) } });
    };
    let sonne = 0;
    c.evenements.pas = (_h, terrain) => {
      const t = performance.now();
      /* chaussée, roche ou pont : le fer claque ; ailleurs, c'est le galop sur la terre */
      const dur = terrain === 0 || terrain === 6 || terrain === 7;
      if (t - sonne < (dur ? 170 : 420)) return;
      sonne = t;
      jouerEffet(dur ? 'pas_pierre' : 'galop');
    };
    c.evenements.bruit = jouerEffet;
    c.evenements.touche = (o, en) => this.recettes.get(o)?.forEach((e) => this.encaisser(e, en));
  }

  premierHeros(g: GameState, j: PlayerId): HeroUid | null {
    const debout = (g.players[j]?.heroes ?? []).filter((u) => this.debout(g, u, j));
    return debout.find((u) => g.heroes[u]!.movement > 0) ?? debout[0] ?? null;
  }
  /** Le héros choisi vient de tomber, ou n'est plus là : on passe au suivant encore debout, et la caméra y va. */
  private releve(g: GameState, moi: PlayerId): void {
    const s = getState().selection;
    if (s?.kind === 'heros' && this.debout(g, s.uid, moi)) return;
    const u = this.premierHeros(g, moi);
    if (u) selectionner({ kind: 'heros', uid: u });
  }
  /** Ce héros est à cette maison, et sur ses jambes : un vaincu rentre à pied et n'écoute personne. */
  private debout(g: GameState, u: HeroUid, j: PlayerId): boolean {
    const h = g.heroes[u];
    return h?.owner === j && h.downUntilTurn <= g.turn;
  }

  /* ───────────────── Suivi du magasin ───────────────── */

  private async suivre(): Promise<void> {
    if (this.deroule || this.referme || this.ouvre || this.etat.lire().chargement) return;
    const s = getState();
    if (!s.game || !s.localPlayer) {
      if (this.etat.lire().lieu !== 'menu' && !s.game) this.quitter();
      return;
    }
    if (!this.carte || this.mondeCharge !== s.world) return;
    if (this.etat.lire().lieu === 'combat' || this.etat.lire().prelude || this.etat.lire().bilan) return this.recalerCombat();
    this.deroule = true;
    try {
      while (getState().queue.length && !this.enBataille()) {
        this.poser({ occupe: true });
        await this.derouler(consommerEvenements());
      }
    } finally {
      this.deroule = false;
      this.poser({ occupe: false });
      if (!this.envols) this.poser({ caisse: null });
    }
    this.caler();
    this.accueillirNouvelles();
    this.chercherLeDefenseur();
    this.annoncerBataille();
    this.matin();
    const { arrive } = this;
    this.arrive = null;
    if (arrive && this.etat.lire().lieu === 'carte' && !this.enBataille() && route().name === 'partie') this.allerEnCite(arrive, true);
    const { game: g, localPlayer: moi } = getState();
    if (g && moi && !this.enBataille()) for (const x of relever(g, moi)) this.annoncer({ clef: Date.now() + Math.random(), titre: `Exploit : ${x.nom}`, texte: x.texte, image: null, icone: x.icone, son: 'niveau', longue: true });
  }

  /**
   * En ligne, l'état du serveur arrive tout fait, sans événement à dérouler :
   * la main peut nous revenir, ou la partie se finir, sans que rien ne l'ait dit.
   */
  private accueillirNouvelles(): void {
    const { game: g, localPlayer: moi } = getState();
    if (!g || !moi) return;
    if (g.phase === 'termine') return this.finir(g.winner === moi, g.endReason ?? '');
    /* plus personne autour de cet écran : l'ordinateur n'a pas à finir la partie tout seul */
    if (!resteUnHumain(g, getState().setup)) return this.finir(false, 'Votre dernière bannière est tombée. Le Forez s’arrangera sans vous, et sûrement mal.');
    if (!this.enLigne) return;
    if (!g.players[moi]?.alive) return this.finir(false, 'Votre maison est éteinte. Les autres continuent sans vous.');
    if (g.activePlayer !== moi) return this.poser({ attente: this.nomEnAttente(g) });
    if (this.jourVu === `${moi}:${g.turn}`) return;
    this.demarrerJour(g, moi);
    jouerEffet('page');
    if (this.etat.lire().lieu === 'carte') void this.carte?.aube();
  }

  private finir(gagne: boolean, raison: string): void {
    if (this.etat.lire().fin) return;
    this.poser({ fin: { gagne, raison }, attente: null });
    if (PUBLIQUE) mesurer('partie-finie');
    const { game: g, localPlayer: moi, setup } = getState();
    const scene = g && moi ? sceneDeFin(g, setup, moi, this.enLigne, raison) : null;
    if (scene) return void this.jouerScene(scene);
    if (!gagne) return demarrerTheme('defaite');
    /* le sacre d'abord, la musique quand la foule s'apaise */
    taireTheme(600);
    jouerEffet('sacre');
    void pause(6500).then(() => this.etat.lire().fin && demarrerTheme('victoire'));
  }

  /**
   * Le serveur a pu refuser un coup et rendre sa version de la bataille.
   * L'écran montre alors celle-là, et non une bataille qui n'existe plus.
   */
  private async recalerCombat(): Promise<void> {
    const { lieu, occupe, bilan, combat, prelude } = this.etat.lire();
    const vrai = getState().game?.combat ?? null;
    if (prelude && empreinte(prelude) !== empreinte(vrai)) {
      this.poser({ prelude: vrai });
      if (vrai) return;
      /* réglée sans nous, pendant qu'on lisait l'alerte */
      if (this.enLigne && prelude.defender.player === getState().localPlayer) poserNotice('L’affaire est réglée : vos capitaines se sont battus sans vous. Le Journal raconte.');
      return void this.suivre();
    }
    /* le résultat proposé était celui d'une autre bataille */
    if (!this.enOrdre && bilan?.propose && empreinte(bilan.avant) !== empreinte(vrai)) {
      this.poser({ bilan: null });
      return void this.suivre();
    }
    if (this.enOrdre || this.defile || lieu !== 'combat' || occupe || bilan || empreinte(combat) === empreinte(vrai)) return;
    /* chacun range de son côté : la scène suit, sans être redressée */
    if (vrai?.placement && combat?.placement && this.combat && vrai.id === combat.id) {
      this.poser({ combat: vrai });
      await this.combat.synchroniser(vrai);
    } else if (vrai) await this.livrer();
    else await this.fermerBilan();
  }

  private enBataille(): boolean {
    const l = this.etat.lire();
    return this.ouvre || l.lieu === 'combat' || l.prelude !== null;
  }

  /** ce qu'on a jugé, et pour qui : tant que ni la partie ni le héros ne changent, rien n'est à refaire */
  private juge: { g: GameState; pour: HeroUid | null; de: Carte } | null = null;
  /** Dit à la carte ce que chaque lieu vaut encore pour le héros qu'on mène. */
  private jauger(c: Carte, g: GameState, monde: WorldMap, moi: PlayerId, h: HeroInstance | null): void {
    if (this.juge?.g === g && this.juge.pour === (h?.uid ?? null) && this.juge.de === c) return;
    this.juge = { g, pour: h?.uid ?? null, de: c };
    const vue = vueDesLieux(g, monde, moi);
    const etats = new Map<ObjectUid, EtatDuLieu>();
    for (const o of Object.values(g.objects)) {
      const e = etatDuLieu(g, monde, o, moi, h?.owner === moi ? h : null, vue);
      if (e) etats.set(o.uid, e);
    }
    c.montrerEtats(etats);
  }

  private tourPris = '';
  /** le héros choisi quand il est tombé : à son retour, la caméra va le chercher */
  private absent: HeroUid | null = null;
  /** Met la scène à l'heure du moteur : jetons, brume, drapeaux, chemin, portée. */
  caler(): void {
    const { game: g, localPlayer: moi, selection, pathPreview, world } = getState();
    const c = this.carte;
    /* pendant qu'on raconte un tour, la carte montre le passé : ce qui suit la mettrait à la fin ; sous un bilan, elle attend qu'on la voie */
    if (!g || !moi || !c || !world || this.deroule || this.etat.lire().bilan) return;
    c.synchroniser(g, moi);
    /* la main vient d'arriver, d'où que vienne la nouvelle : un héros est prêt, et on le regarde */
    if (g.activePlayer !== moi) this.tourPris = '';
    else if (this.tourPris !== `${moi}:${g.turn}`) {
      this.tourPris = `${moi}:${g.turn}`;
      const u = selection?.kind === 'heros' && this.debout(g, selection.uid, moi) ? null : this.premierHeros(g, moi);
      if (u) return selectionner({ kind: 'heros', uid: u });
    }
    /* un vaincu n'est plus sur la carte : ni cercle, ni chemin, ni portée là où il est tombé */
    const h = selection?.kind === 'heros' && this.debout(g, selection.uid, moi) ? g.heroes[selection.uid]! : null;
    c.choisir(h?.uid ?? null);
    if (pathPreview && h && pathPreview.hero === h.uid) {
      const fin = pathPreview.path.at(-1);
      c.montrerChemin(pathPreview.path, { aujourdhui: pathPreview.reachableToday, jours: pathPreview.days, combat: Boolean(fin && batailleAuBout(g, world, h, fin)) });
    } else c.montrerChemin(null);
    this.jauger(c, g, world, moi, h);
    c.montrerGuets(new Set(h && h.owner === moi ? [...aguets(world, g, h).values()].map((o) => o.uid) : []));
    const aMoi = h && h.owner === moi && g.activePlayer === moi && h.movement > 0 ? h : null;
    if (!aMoi) {
      if (this.portee) c.montrerPortee(null);
      this.portee = null;
    } else if (!this.portee || this.portee.h !== aMoi.uid || this.portee.mvt !== aMoi.movement || !sameCoord(this.portee.at, aMoi.at)) {
      this.portee = { h: aMoi.uid, mvt: aMoi.movement, at: aMoi.at };
      c.montrerPortee(casesAtteignables(g, world, aMoi));
    }
    if (h && h.movementMax > 0 && g.activePlayer === moi) c.reglerHeure(0.14 + 0.62 * (1 - Math.min(1, h.movement / h.movementMax)));
  }

  /* ───────────────── Déroulé des événements ───────────────── */

  private async derouler(evs: readonly GameEvent[]): Promise<void> {
    const { game: g, localPlayer: moi, world } = getState();
    const c = this.carte;
    if (!g || !moi || !c || !world) return;
    this.lot++;
    const { setup } = getState();
    const biens = new Set(this.biens);
    const m = this.memoire(g, moi, world);
    if (evs.some((e) => e.type === 'HeroMoved' || e.type === 'TurnEnded')) this.seRetirer();
    /* à plusieurs sur le même écran, chacun aura son rapport à son matin, que l'appareil ait été chez lui ou non */
    for (const p of this.enLigne ? [moi] : (setup?.players ?? []).flatMap((x) => (x.kind === 'humain' ? x.id : []))) {
      const partie = `${g.id}:${p}`;
      const sienne = p === moi ? m : memoireDe(partie);
      const recit = sienne ? duRecit(evs, g, setup, p) : [];
      if (!sienne || !recit.length) continue;
      sienne.attente.push(...recit);
      retenir(partie, sienne);
    }
    if (this.etat.lire().lieu === 'carte') this.poser({ caisse: this.avantGains(g.players[moi]!.resources, evs, moi) });
    this.touches.clear();
    const dernierPas = evs.reduce((k, e, i) => (e.type === 'HeroMoved' ? i : k), -1);
    for (let i = 0; i < evs.length; i++) {
      /* on a changé de partie pendant l'animation : la suite parle d'un autre pays */
      if (getState().world !== world) return;
      const surCarte = this.etat.lire().lieu === 'carte';
      const e = evs[i]!;
      switch (e.type) {
        case 'HeroMoved': {
          const h = g.heroes[e.hero];
          const mien = h?.owner === moi;
          const vu = mien || e.path.some((p) => fogAt(g, moi, world, p) === 2);
          if (surCarte && vu && e.path.length) {
            c.montrerPortee(null);
            c.montrerChemin(null);
            this.portee = null;
            if (mien && e.path.length > 5) this.parler(e.hero, 'marche');
            const visites = this.releverRecettes(evs, i);
            if (mien || !h) await c.marcher(e.hero, e.path, { suivre: true, rapide: this.hate, apres: g, visites });
            else await this.regarderPasser(h, e.path, m, { apres: g, visites });
            /* tant qu'une marche reste à montrer, les autres pions ne sautent pas à leur arrivée */
            if (i >= dernierPas) c.synchroniser(g, moi);
            if (mien && h && h.movement < 100 && !g.combat) this.parler(e.hero, 'fatigue');
            this.arrive = mien && h && g.activePlayer === moi && i >= dernierPas && !evs.some((x) => x.type === 'TownCaptured') ? h.inTown : null;
          } else if (e.path.length) c.deplacer(e.hero, e.path[e.path.length - 1]!);
          break;
        }
        case 'ResourcesChanged':
          if (e.player === moi && surCarte) {
            this.encaisser(e);
            const s = getState().selection;
            if (s?.kind === 'heros' && (e.delta.ecus ?? 0) >= 500 && g.activePlayer === moi) this.parler(s.uid, 'tresor');
          }
          break;
        case 'TurnEnded':
          if (e.player === moi) {
            this.poser({ attente: null });
            if (surCarte) await c.nuit();
          }
          break;
        case 'TurnStarted': {
          const humain = getState().setup?.players.find((q) => q.id === e.player)?.kind === 'humain';
          if (e.player === moi) {
            c.synchroniser(g, moi);
            void c.aube();
            this.jourVu = `${moi}:${e.turn}`;
            this.poser({ attente: null, jour: this.bandeau(g, e.turn, this.sousTitreDuJour(g, evs.slice(i))) });
            jouerEffet('page');
            const avant = getState().selection;
            this.releve(g, moi);
            const s = getState().selection;
            /* le voilà de retour à la cité, ou un autre prend le relais : on le regarde, où qu'il soit */
            if (s?.kind === 'heros' && this.debout(g, s.uid, moi) && (s !== avant || this.absent === s.uid)) {
              this.quittee = null;
              c.choisir(s.uid, true);
            }
            this.absent = s?.kind === 'heros' && !this.debout(g, s.uid, moi) ? s.uid : null;
          } else {
            this.poser({ attente: this.nomEnAttente(g, e.player) });
            if (humain && !this.enLigne) this.poser({ passation: e.player });
          }
          break;
        }
        case 'CombatStarted':
          break;
        case 'ObjectVisited':
          if (surCarte && !this.touches.has(e.object) && fogAt(g, moi, world, g.objects[e.object]!.entrance) === 2) c.saluer(e.object);
          /* le coffre s'ouvre, puis on choisit */
          if (e.result === 'coffre_choix' && g.heroes[e.hero]?.owner === moi) await this.souffler(700);
          break;
        case 'HeroesMet':
          if (surCarte && g.heroes[e.hero]?.owner === moi) this.reunir(e.hero, e.autre);
          break;
        case 'GameEnded':
          this.finir(e.winner === moi, e.reason);
          break;
        case 'BuildingBuilt':
          if (g.towns[e.town]?.owner === moi) {
            await this.cite?.batir?.(e.building, g);
          }
          break;
        case 'CreaturesRecruited':
          if (g.towns[e.town]?.owner === moi) jouerEffet('recrutement');
          break;
        default:
          break;
      }
      const a = raconter(evs, i, g, moi, { setup, biens });
      if (a) {
        /* une perte ne s'annonce qu'une fois, et ce qui change encore de mains n'est déjà plus à nous */
        const bien = e.type === 'TownCaptured' ? e.town : e.type === 'SealTaken' ? e.seal : null;
        if (bien && biens.delete(bien) && 'by' in e) dejaDit(m, bien, e.by);
        const scene = this.sceneDe(e, a, g, moi);
        if (scene) {
          await this.jouerScene(scene);
          /* le trésor d'abord, puis la carte de la pièce rare : c'est elle qui dit à quoi elle sert */
          if (scene.quoi !== 'tresor') continue;
        }
        if (a.son) jouerEffet(a.son);
        this.annoncer(a);
        if (surCarte) await this.souffler(a.longue ? 900 : 420);
      }
    }
    if (g.combat) {
      this.quittee = null;
      return pause(250);
    }
    if (g.activePlayer === moi) await this.revenir();
    /* l'ordinateur joue plus vite qu'on ne raconte : tant qu'il reste à montrer, le magasin parle d'un rival qui n'est pas encore là */
    if (!getState().queue.length) await this.guetter();
  }

  /* ───────────────── Les rivaux ───────────────── */

  /** Dans l'attente d'un tour : qui joue, et si c'est la machine. */
  private nomEnAttente(g: GameState, p: PlayerId = g.activePlayer): string | null {
    if (!g.players[p]) return null;
    return chefDe(g, getState().setup, p) ? `${nomNu(g, p)} (ordinateur)` : playerName(g, p);
  }

  /** les cités et les Sceaux du joueur au dernier calme : une prise ne dit pas à qui */
  private biens: ReadonlySet<string> = new Set();
  private souvenir: { partie: string; m: Memoire } | null = null;
  private memoire(g: GameState, moi: PlayerId, world: WorldMap): Memoire {
    const partie = `${g.id}:${moi}`;
    if (this.souvenir?.partie !== partie) {
      const m = memoireDe(partie) ?? memoireNeuve(g, getState().setup, moi, world, this.enLigne);
      this.souvenir = { partie, m };
      retenir(partie, m);
    }
    return this.souvenir!.m;
  }

  /** Hors de l'écran, ou caché sous ce qui le borde. */
  private loin(at: MapCoord): boolean {
    if (!this.carte!.sousLesYeux(at)) return true;
    const p = this.carte!.ecran(this.carte!.point(at));
    return !p || p.x < innerWidth * 0.15 || p.x > innerWidth * 0.85 || p.y < innerHeight * 0.2 || p.y > innerHeight * 0.7;
  }
  /** ce que l'on regardait avant qu'un rival n'attire l'œil, et l'endroit où il l'a mené */
  private quittee: { x: number; z: number; la: MapCoord } | null = null;
  /** La main revient au joueur : la vue aussi, sauf s'il l'a déjà emmenée ailleurs. */
  private async revenir(): Promise<void> {
    const q = this.quittee;
    const c = this.carte;
    this.quittee = null;
    if (!q || !c || this.etat.lire().lieu !== 'carte') return;
    if (Math.hypot(c.regard.x - q.la.col, c.regard.z - q.la.row) < 5) await c.voler(q.x, q.z, undefined, 0.8);
  }

  /**
   * Un rival marche en partie sous nos yeux : on ne montre que cela. La caméra le prend où il sort de l'ombre et le
   * laisse où il y rentre ; un inconnu s'arrête le temps de se présenter, tant qu'on le voit.
   */
  private async regarderPasser(h: HeroInstance, chemin: readonly MapCoord[], m: Memoire, marche: { apres: GameState; visites: ReadonlySet<ObjectUid> }): Promise<void> {
    const { localPlayer: moi, world } = getState();
    const c = this.carte;
    if (!moi || !world || !c) return;
    /* l'état raconté, pas celui du magasin : la suite s'y joue déjà, et notre vue y a pu changer */
    const yeux = chemin.map((p) => fogAt(marche.apres, moi, world, p) === 2);
    const [de, a] = [yeux.indexOf(true), yeux.lastIndexOf(true)];
    /* à l'autre étage, il passe sans nous : on ne change pas de monde pour regarder marcher un voisin */
    if (de < 0 || !c.sousLesYeux(chemin[de]!)) return c.deplacer(h.uid, chemin.at(-1)!);
    const inconnu = !m.vus.includes(h.uid);
    const pas = { suivre: true, rapide: inconnu ? this.hate : this.hate * 0.6, ...marche };
    this.quittee = { x: this.quittee?.x ?? c.regard.x, z: this.quittee?.z ?? c.regard.z, la: chemin[a]! };
    if (de > 0) c.deplacer(h.uid, chemin[de - 1]!);
    /* d'abord l'endroit, puis le passant : une caméra qui court après lui arrive quand il est parti */
    if (this.loin(chemin[de]!)) await c.voler(chemin[de]!.col + 0.5, chemin[de]!.row + 0.5, undefined, 0.7 * this.hate);
    const halte = inconnu ? Math.min(a, de + 2) : a;
    await c.marcher(h.uid, chemin.slice(de, halte + 1), pas);
    if (inconnu) await this.rencontrer(h, m);
    if (halte < a) await c.marcher(h.uid, chemin.slice(halte + 1, a + 1), pas);
    if (a === chemin.length - 1) return;
    /* deux pas encore, et l'ombre l'avale : la caméra n'y va pas */
    await c.marcher(h.uid, chemin.slice(a + 1, a + 3), { ...pas, suivre: false });
    c.deplacer(h.uid, chemin.at(-1)!);
  }

  private guet = false;
  /** Un capitaine inconnu est-il sous nos yeux ? Qu'il soit venu, ou que l'on vienne de le découvrir. */
  private async guetter(): Promise<void> {
    const { game: g, localPlayer: moi, world } = getState();
    if (this.guet || !g || !moi || !world || this.etat.lire().lieu !== 'carte') return;
    this.guet = true;
    try {
      const m = this.memoire(g, moi, world);
      const inconnus = enVue(g, moi, world).filter((h) => !m.vus.includes(h.uid) && this.carte?.sousLesYeux(h.at) !== false);
      if (inconnus.length) this.carte?.synchroniser(g, moi);
      for (const h of inconnus) await this.rencontrer(h, m, true);
    } finally {
      this.guet = false;
    }
  }

  /**
   * Un capitaine rival paraît pour la première fois : la caméra y va s'il est hors de l'écran, il se présente à sa
   * façon, et l'on revient où l'on en était.
   */
  private async rencontrer(h: HeroInstance, m: Memoire, revenir = false): Promise<void> {
    const { game: g, localPlayer: moi } = getState();
    const c = this.carte;
    if (!g || !moi || !c) return;
    m.vus.push(h.uid);
    retenir(this.souvenir!.partie, m);
    const loin = revenir && this.loin(h.at);
    const { x, z } = c.regard;
    /* un peu plus bas que le milieu de l'écran : la vignette occupe le haut */
    if (loin) await c.voler(h.at.col + 0.5, h.at.row - 0.2, undefined, 0.8);
    const mien = getState().selection;
    const face = mien?.kind === 'heros' ? (g.heroes[mien.uid]?.def ?? null) : null;
    const nom = HEROES[h.def]?.name ?? 'Un capitaine';
    const maison = nomNu(g, h.owner);
    const machine = chefDe(g, getState().setup, h.owner) !== null;
    jouerEffet('cor');
    c.incanter(h.uid, parseInt(couleurDe(h.owner).slice(1), 16));
    this.annoncer(annonce({ titre: nom === maison ? `${nom} est en vue !` : `${nom} est en vue, pour ${maison}`, texte: machine ? `« ${provocation(h.def, face, m.vus.length - 1)} »` : 'En personne, avec son armée. Un signe de la main ne coûte rien.', image: imgHeros(h.def), couleur: couleurDe(h.owner), longue: true }));
    await this.souffler(2000);
    if (loin && !g.combat) await c.voler(x, z, undefined, 0.8);
  }

  /**
   * Le matin, quand la main est au joueur : le premier jour, on fait les présentations ; les suivants, une maison
   * rivale donne de ses nouvelles, s'il y en a. Rien n'attend un clic.
   */
  private matin(): void {
    const { game: g, localPlayer: moi, world, setup } = getState();
    if (!g || !moi || !world || this.etat.lire().passation || g.phase === 'termine') return;
    this.biens = new Set<string>([...(g.players[moi]?.towns ?? []), ...(g.players[moi]?.seals ?? [])]);
    if (g.activePlayer !== moi || this.etat.lire().lieu !== 'carte') return;
    const m = this.memoire(g, moi, world);
    const { partie } = this.souvenir!;
    /* en ligne, les autres ont bougé sans qu'on le voie : c'est maintenant qu'on les découvre */
    if (this.enLigne) void this.guetter();
    const encore = (): boolean => this.souvenir?.partie === partie && getState().game?.turn === g.turn && this.etat.lire().lieu === 'carte';
    if (!m.presentes) {
      m.presentes = true;
      /* le jour s'annonce d'abord ; qui l'a déjà fini, ou visite sa cité, sera présenté à son retour */
      const mot = this.etat.lire().jour?.dame ? 4500 : 2300; /* Mimi parle plus longtemps que le coq */
      void pause(mot * this.hate).then(() => (encore() ? this.poser({ presentation: true }) : (m.presentes = false)));
    }
    if (m.jour === g.turn) return;
    actualiser(m, g, setup, moi, this.enLigne);
    const n = nouvelleDuMatin(m, g, setup, moi);
    retenir(partie, m);
    const tue = this.tue?.partie === partie && encoreVraie(this.tue.n, g, moi) ? this.tue.n : null;
    this.tue = null;
    if (n ?? tue) void this.crier((n ?? tue)!, partie, encore);
  }
  /** la nouvelle qu'un joueur pressé n'a pas laissé dire : elle attend un matin sans nouvelle, si elle tient toujours */
  private tue: { partie: string; n: Gazette } | null = null;
  /** Une nouvelle de loin laisse d'abord parler le temps qu'il fait, ou un butin. Pas trop : le joueur est déjà en route. */
  private async crier(n: Gazette, partie: string, encore: () => boolean): Promise<void> {
    await pause(1500 * this.hate);
    for (let i = 0; i < 8 && encore() && this.etat.lire().annonces.length; i++) await pause(500 * this.hate);
    if (encore()) this.annoncer(annonce({ titre: n.titre, texte: n.texte, image: imgHeros(n.chef), couleur: couleurDe(n.maison), longue: true, son: 'page' }));
    else this.tue = { partie, n };
  }
  /** Les présentations sont faites : on ne les refait pas en rouvrant la partie. */
  seRetirer(): void {
    if (!this.etat.lire().presentation) return;
    this.poser({ presentation: false });
    if (this.souvenir) retenir(this.souvenir.partie, this.souvenir.m);
  }

  /** Deux héros de la maison sont côte à côte : la fenêtre d'échange s'ouvre. */
  reunir(de: HeroUid, a: HeroUid): void {
    jouerEffet('page');
    this.poser({ echange: { de, a } });
  }
  separer(): void {
    this.poser({ echange: null });
  }

  private sousTitreDuJour(g: GameState, suite: readonly GameEvent[]): string {
    const s = suite.find((e) => e.type === 'WeekPassed');
    if (s) return 'Une nouvelle semaine commence : les demeures se repeuplent.';
    const phrases = ['Le coq a chanté faux, mais il a chanté.', 'La soupe est chaude, la route est longue.', 'Rosée sur les fougères, boue sur les bottes.', 'Quelqu’un a encore rangé la carte à l’envers.', 'Les corneilles commentent déjà votre stratégie.', 'Le fromage a survécu à la nuit. Pas tout le fromage.', 'Un vent honnête souffle des Bois Noirs.', 'On annonce des nouvelles. On ne dit pas lesquelles.'];
    return phrases[(g.turn * 7 + 3) % phrases.length]!;
  }

  private derniereParole = 0;
  private tirage = Math.floor(Math.random() * 97);
  /**
   * Fait parler un héros du joueur. Une plaisanterie répétée devient un bruit :
   * les occasions banales se taisent les deux tiers du temps, et jamais deux
   * répliques en moins de vingt secondes.
   */
  parler(uid: HeroUid, occasion: Occasion): void {
    const { game: g, localPlayer: moi } = getState();
    const h = g?.heroes[uid];
    const rare = occasion === 'niveau' || occasion === 'fatigue';
    const t = performance.now();
    if (!h || h.owner !== moi || this.etat.lire().lieu !== 'carte' || t - this.derniereParole < (rare ? 9000 : 20000)) return;
    this.tirage += 1;
    if (!rare && this.derniereParole && Math.random() < 0.6) return;
    this.derniereParole = t;
    const p = { clef: clefs++, heros: uid, texte: replique(h.def, occasion, this.tirage) };
    this.poser({ parole: p });
    setTimeout(() => this.etat.lire().parole?.clef === p.clef && this.poser({ parole: null }), 4400);
  }

  /* ───────────────── Les grandes scènes ───────────────── */

  /** Une cité que l'on prend, un grand trésor d'En-Bas, une maison qui s'éteint : un tableau, sauf si la partie finit dans le même souffle. */
  private sceneDe(e: GameEvent, a: Annonce, g: GameState, moi: PlayerId): Parameters<Regie['jouerScene']>[0] | null {
    if (!regles(g).grandeFin || g.phase === 'termine') return null;
    const { setup } = getState();
    const dit = { titre: a.titre, texte: a.texte };
    if (e.type === 'TownCaptured' && e.by === moi) return { quoi: 'cite', de: moi, heros: Object.values(g.heroes).find((h) => h.owner === moi && sameCoord(h.at, g.towns[e.town]!.at))?.def ?? visageDe(g, setup, moi), ...dit };
    /* les cinq grands trésors d'En-Bas : on a traversé tout un pays pour eux */
    if (e.type === 'ObjectVisited' && e.result === 'banque_videe' && g.objects[e.object]?.data['grand'] === true && g.heroes[e.hero]?.owner === moi) return { quoi: 'tresor', de: moi, heros: g.heroes[e.hero]!.def, titre: nomDuLieu(g.objects[e.object]!), texte: 'La lampe tremble, et tout ce qui brille lui répond. Personne n’était venu jusqu’ici. Personne n’en était revenu, en tout cas.' };
    /* qui perd la sienne sans personne pour continuer ici aura le tableau de la fin */
    if (e.type === 'PlayerDefeated' && (e.player !== moi || (!this.enLigne && resteUnHumain(g, setup)))) return { quoi: 'eteinte', de: e.player, heros: visageDe(g, setup, e.player), ...dit };
    return null;
  }

  /** les vignettes arrivées pendant une scène, ou qu'elle a recouvertes trop tôt */
  private enCoulisse: Annonce[] = [];
  private leverLeDoigt: (() => void) | null = null;
  private async jouerScene(s: Pick<Scene, 'quoi' | 'de' | 'heros' | 'titre' | 'texte'>): Promise<void> {
    const mise = MISES[s.quoi];
    const scene: Scene = { ...s, clef: clefs++, breve: dejaVu(s.quoi), levee: false };
    const ici = (): boolean => this.etat.lire().scene?.clef === scene.clef;
    const t = performance.now();
    this.enCoulisse.push(...this.etat.lire().annonces.filter((a) => t - (this.parues.get(a.clef) ?? 0) < 900));
    this.parues.clear();
    this.poser({ scene, annonces: [], jour: null });
    if (s.quoi === 'sacre' || s.quoi === 'defaite') taireTheme(600);
    await Promise.race([apporter(s.quoi), pause(2500)]);
    if (!ici()) return;
    jouerEffet(mise.son);
    this.poser({ scene: { ...scene, levee: true } });
    this.moteur.couvert = true;
    await new Promise<void>((r) => {
      const fin = setTimeout(r, mise.duree[scene.breve ? 1 : 0] * this.hate);
      this.leverLeDoigt = () => {
        clearTimeout(fin);
        r();
      };
    });
    /* un autre tableau a pris la place, ou l'on est parti : la suite ne regarde plus celui-ci */
    if (!ici()) return;
    this.baisserLeRideau();
    if (this.etat.lire().fin) demarrerTheme(s.quoi === 'sacre' ? 'victoire' : 'defaite');
  }
  /** On a touché le tableau : il a dit ce qu'il avait à dire. */
  passerLaScene(): void {
    this.leverLeDoigt?.();
  }
  private baisserLeRideau(): void {
    this.leverLeDoigt?.();
    this.leverLeDoigt = null;
    this.moteur.couvert = false;
    this.poser({ scene: null });
    for (const { clef: _, ...a } of this.enCoulisse.splice(0)) this.annoncer(annonce(a));
  }

  annoncer(a: Annonce): void {
    if (this.etat.lire().scene) return void this.enCoulisse.push(a);
    const { annonces } = this.etat.lire();
    if (annonces.some((x) => x.texte === a.texte && x.titre === a.titre)) return;
    this.poser({ annonces: [...annonces.slice(-2), a] });
    this.parues.set(a.clef, performance.now());
    setTimeout(() => this.retirer([a.clef]), dureeAnnonce(a));
  }
  private readonly parues = new Map<number, number>();
  private retirer(clefs: readonly number[]): void {
    for (const c of clefs) this.parues.delete(c);
    this.poser({ annonces: this.etat.lire().annonces.filter((x) => !clefs.includes(x.clef)) });
  }
  /** On touche la carte : les vignettes déjà vues s'en vont, celle qui vient de paraître reste. */
  congedier(): void {
    const vues = [...this.parues].filter(([, t]) => performance.now() - t > 900).map(([c]) => c);
    if (vues.length) this.retirer(vues);
  }

  /** Un clic pendant qu'on raconte : tout va trois fois plus vite, et la vignette ne retient plus. */
  presser(): void {
    this.carte?.presserLePas();
    this.cite?.presser();
    this.couper?.();
  }
  private couper: (() => void) | null = null;
  private souffler(ms: number): Promise<void> {
    return new Promise((r) => {
      const t = setTimeout(r, ms);
      this.couper = () => {
        clearTimeout(t);
        r();
      };
    });
  }

  /** ce que rapporte chaque lieu touché pendant la marche en cours */
  private recettes = new Map<ObjectUid, Gain[]>();
  private readonly touches = new Set<ObjectUid>();
  private readonly encaisses = new WeakSet<Gain>();
  private envols = 0;
  /** nouvelles en cours : un butin parti pour un trésor déjà recompté n'y tombe pas deux fois */
  private lot = 0;
  private releverRecettes(evs: readonly GameEvent[], i: number): ReadonlySet<ObjectUid> {
    this.recettes = new Map();
    this.touches.clear();
    let l: Gain[] = [];
    for (let k = i + 1; k < evs.length && evs[k]!.type !== 'HeroMoved'; k++) {
      const e = evs[k]!;
      if (e.type === 'ResourcesChanged') l.push(e);
      else if (e.type === 'ObjectVisited') {
        this.recettes.set(e.object, l);
        this.touches.add(e.object);
        l = [];
      }
    }
    return new Set(this.touches);
  }

  /** Le trésor d'avant ces nouvelles : il montera quand le butin y tombera. */
  private avantGains(r: Resources, evs: readonly GameEvent[], moi: PlayerId): Resources {
    const c = { ...r };
    for (const e of evs) if (e.type === 'ResourcesChanged' && e.player === moi) for (const k of Object.keys(e.delta) as ResourceKey[]) c[k] -= e.delta[k] ?? 0;
    return c;
  }

  /** Ajoute un gain au trésor montré ; sur la carte, il y vole depuis le lieu qui le donne. */
  private encaisser(e: Gain, en?: Vector3): void {
    const { localPlayer: moi, game: g } = getState();
    if (e.player !== moi || this.encaisses.has(e)) return;
    this.encaisses.add(e);
    const d = this.carte && g?.activePlayer === moi ? this.flotter(e.delta, en) : null;
    const { lot } = this;
    for (const [k, v] of Object.entries(e.delta) as [ResourceKey, number][]) {
      if (!v) continue;
      const poser = (): void => {
        const { caisse } = this.etat.lire();
        if (caisse && lot === this.lot) this.poser({ caisse: { ...caisse, [k]: caisse[k] + v } });
      };
      if (!d || v < 0) {
        poser();
        continue;
      }
      this.envols++;
      envoler(k, k === 'ecus' ? Math.min(9, 4 + Math.floor(v / 400)) : Math.min(7, 1 + v), d.x, d.y, () => {
        poser();
        jouerEffet('piece');
        if (!--this.envols && !this.deroule) this.poser({ caisse: null });
      });
    }
  }

  private flotter(delta: Partial<Resources>, en?: Vector3): { x: number; y: number } | null {
    const s = getState();
    const h = s.selection?.kind === 'heros' ? s.game?.heroes[s.selection.uid] : null;
    if (!this.carte || (!en && !(h && this.carte.sousLesYeux(h.at))) || !Object.values(delta).some((v) => (v ?? 0) > 0)) return null;
    const p = en?.clone() ?? this.carte.point(h!.at);
    p.y += en ? 0.5 : 1.5;
    const q = this.carte.ecran(p);
    if (!q) return null;
    const g = { clef: clefs++, ...q, delta };
    this.poser({ gains: [...this.etat.lire().gains, g] });
    setTimeout(() => this.poser({ gains: this.etat.lire().gains.filter((x) => x.clef !== g.clef) }), 1700);
    return q;
  }

  /** Un sort de voyage : l'ordre part, et le cercle de son école s'ouvre sous le héros. */
  incanter(c: Extract<Command, { type: 'CastAdventureSpell' }>): void {
    const [teinte, son] = ECOLES[SPELLS[c.spell]!.school];
    if (this.carte) this.carte.magie = teinte;
    const r = dispatch(c);
    /* un sort qui ne déplace personne n'ouvre pas de cercle au loin, et ne teinte pas le prochain passage */
    const voyage = r.events.some((e) => e.type === 'HeroMoved');
    if (this.carte && !voyage) this.carte.magie = null;
    if (!r.ok) return;
    this.carte?.incanter(c.hero, teinte, voyage ? c.target : undefined);
    jouerEffet(son);
  }

  jeu(): GameState | null {
    return getState().game;
  }

  get enLigne(): boolean {
    return getState().enLigne !== null;
  }

  accepterPassation(): void {
    const j = this.etat.lire().passation;
    if (!j) return;
    /* le suivant trouve sa carte, pas la cité où le précédent s'attardait */
    if (this.etat.lire().lieu === 'cite' && this.carte) {
      this.moteur.montrer(this.carte.ici);
      this.quitterCite();
      this.poser({ lieu: 'carte', cite: null });
      demarrerTheme('aventure');
    }
    if (route().name === 'partie-cite') navigate({ name: 'partie' }, true);
    passerLAppareil(j);
    this.poser({ passation: null, attente: null });
    const g = getState().game;
    if (!g) return;
    const h = this.premierHeros(g, j);
    if (h) {
      selectionner({ kind: 'heros', uid: h });
      this.carte?.choisir(h, true);
    }
    this.carte?.synchroniser(g, j, true);
    this.demarrerJour(g, j);
    if (!g.combat) void this.carte?.aube();
    this.matin();
  }

  /* ───────────────── Combat ───────────────── */

  /** Une bataille attend le joueur de cet écran. En ligne, celle qu'il mène, ou celle où un cousin vient le chercher. */
  private aMener(): CombatState | null {
    const { game: g, localPlayer: moi } = getState();
    if (!g?.combat || g.combat.finished || !moi || campDuJoueur(g.combat, moi) === null) return null;
    if (!this.enLigne || g.activePlayer === moi) return g.combat;
    const { d } = duel.lire();
    return d?.combat === g.combat.id && d.camp === 1 && d.etat !== 'cede' ? g.combat : null;
  }

  /** À plusieurs sur le même écran, l'attaqué n'est pas forcément celui qui tient l'appareil : on le lui fait passer. */
  private chercherLeDefenseur(): void {
    const { game: g, setup, localPlayer: moi } = getState();
    const d = g && !this.enLigne ? defenseurAttendu(g, setup) : null;
    if (!d || d === moi || this.etat.lire().passation === d) return;
    jouerEffet('tocsin');
    this.poser({ passation: d });
  }

  private annoncerBataille(): void {
    const combat = this.aMener();
    if (!combat || this.enBataille()) return;
    /* la garnison d'en face n'est parfois connue ici que de loin : on attend celle du serveur,
       dont la réponse rappelle cette fonction, sous peine de fêter une victoire qui n'a pas eu lieu */
    if (this.enLigne && envoisEnVol() > 0) return;
    jouerEffet(campDuJoueur(combat, getState().localPlayer!) === 1 ? 'tocsin' : 'alerte');
    this.poser({ prelude: combat });
    if (combat.siege && getState().game!.activePlayer === getState().localPlayer && regles(getState().game!).grandeFin) void apporter('cite');
    /* l'annonce se déploie d'abord ; le champ de bataille se prépare pendant qu'on la lit */
    void pause(450).then(() => {
      const { game, world } = getState();
      if (this.etat.lire().prelude && game?.combat && world) void this.dresserLeChamp(game, world).catch(() => undefined);
    });
  }

  private champ: { clef: string; scene: Promise<SceneCombat>; pret?: boolean } | null = null;
  /** Monte la bataille et la répète hors de vue ; la même n'est montée qu'une fois. */
  private dresserLeChamp(g: GameState, world: WorldMap, ouverture = PUBLIQUE && getState().demo): Promise<SceneCombat> {
    /* tant qu'on range, le même champ sert : il suffira d'y remettre chacun à sa place */
    const clef = g.combat?.placement ? g.combat.id : empreinte(g.combat);
    if (this.champ?.clef === clef) return this.champ.scene;
    this.oublierLeChamp();
    const heure = this.carte?.heureVoulue ?? 0.3;
    const monter = async (): Promise<SceneCombat> => {
      const { SceneCombat } = await import('../combat/scene.js');
      const s = await SceneCombat.creer(this.moteur, world, g, heure, ouverture ? 'P1' : getState().localPlayer, ouverture);
      await this.moteur.appreter(s, () => this.champ === champ);
      return s;
    };
    const champ: { clef: string; scene: Promise<SceneCombat>; pret?: boolean } = { clef, scene: monter() };
    this.champ = champ;
    /* manqué : la prochaine demande recommence */
    champ.scene.then(() => (champ.pret = true), () => this.champ === champ && (this.champ = null));
    return champ.scene;
  }
  /** L'affrontement s'est réglé autrement : ce qu'on avait préparé s'en va. */
  private oublierLeChamp(): void {
    void this.champ?.scene.then((s) => s.liberer(), () => undefined);
    this.champ = null;
  }

  private enOrdre = false;
  /** Donne un ordre de bataille. Le moteur a une animation d'avance : ce n'est pas un désaccord à recaler. */
  private ordonner(c: Command): DispatchResult {
    this.enOrdre = true;
    try {
      return dispatch(c);
    } finally {
      this.enOrdre = false;
    }
  }

  /**
   * Montre ce que donne l'affrontement réglé d'un coup, avant de l'engager ou en pleine mêlée. Rien n'est joué ni
   * envoyé tant qu'on n'a pas accepté ; et comme le hasard est celui de la partie, recharger n'y change rien.
   */
  deleguer(): void {
    const { game: g, localPlayer: moi, world } = getState();
    if (!g?.combat || !moi || !world || this.etat.lire().bilan) return;
    const { fin } = previewAutoResolve(g);
    const r = applyCommand(g, { type: 'AutoResolveCombat' }, world);
    if (!fin || !r.ok) return;
    this.conclure(g, g.combat, fin, campDuJoueur(g.combat, moi) ?? 0, r.events, true);
    this.poser({ prelude: null });
  }

  /** Le résultat proposé convient : cette fois, l'ordre part. */
  accepter(): void {
    if (!this.etat.lire().bilan?.propose) return;
    const { bilan } = this.etat.lire();
    const r = this.ordonner({ type: 'AutoResolveCombat' });
    if (PUBLIQUE && r.ok && getState().demo) mesurer(bilan!.gagne ? 'siege-gagne' : 'siege-perdu');
    if (!r.ok) this.refuser();
    /* au siège d'ouverture, il n'y a pas de carte où revenir : le mot de la fin prend la suite */
    else if (route().name === 'siege') this.poser({ bilan: { ...bilan!, propose: false } });
    else void this.fermerBilan();
  }

  /** Il ne convient pas : la même bataille, mêmes troupes, est à mener soi-même. */
  refuser(): void {
    if (!this.etat.lire().bilan?.propose) return;
    this.poser({ bilan: null });
    if (this.etat.lire().lieu === 'combat') this.airDeBataille();
    else void this.livrer();
  }

  /** Sous des murs, ou la couronne en jeu, la musique n'est pas celle d'une rencontre. */
  private airDeBataille(): void {
    const g = getState().game;
    demarrerTheme(g?.combat?.siege || g?.claim ? 'siege' : 'combat');
  }

  /** Une bataille s'ouvre : d'ici à ce que la main soit rendue, rien ne doit la reproposer ni l'ouvrir une seconde fois. */
  private ouvre = false;
  async livrer(): Promise<void> {
    if (this.ouvre) return;
    this.ouvre = true;
    try {
      await this.ouvrirLaBataille();
    } finally {
      this.ouvre = false;
    }
    /* ce qui est arrivé pendant ce temps : sauvegarde faite, réponse du serveur */
    if (this.etat.lire().lieu !== 'menu') void this.suivre();
  }
  private async ouvrirLaBataille(): Promise<void> {
    const { game: g, world } = getState();
    if (!g?.combat || !world) return;
    this.poser({ prelude: null, occupe: true });
    this.airDeBataille();
    const montee = this.dresserLeChamp(g, world);
    montee.catch(() => undefined);
    /* champ encore en chantier : le vol saccaderait, le voile le cache mieux */
    const ici = lieuDuCombat(g, world);
    const vue = this.champ?.pret && this.etat.lire().lieu === 'carte' && this.carte?.sousLesYeux(ici) ? this.carte : null;
    const lever = await plonger(this.moteur, vue?.ici ?? null, vue?.local(ici) ?? ici);
    /* sorti pendant que le voile tombait : l'accueil est déjà là, on ne le recouvre pas */
    if (this.etat.lire().lieu === 'menu') return lever(0.3);
    this.fermerLeChamp();
    /* le champ est d'ordinaire prêt : on n'annonce que ce qui fait vraiment attendre */
    const patience = setTimeout(() => this.champ?.scene === montee && this.poser({ chargement: { texte: 'On dégage le champ de bataille…', k: 0.4 } }), 180);
    try {
      const scene = await montee;
      /* partie quittée pendant qu'on dégageait le terrain : la scène est déjà rendue */
      if (this.champ?.scene !== montee) return lever(0.3);
      this.combat = scene;
      this.champ = null;
    } catch {
      if (this.etat.lire().lieu === 'menu' || (await enRechargement())) return;
      if (this.carte) this.moteur.montrer(this.carte.ici);
      this.poser({ lieu: 'carte', combat: null, prelude: getState().game?.combat ?? null, occupe: false, chargement: null });
      await lever(0.4);
      return poserNotice('Le champ de bataille n’a pas pu se charger. Réessayez, ou laissez faire vos capitaines.');
    } finally {
      clearTimeout(patience);
    }
    this.combat.vitesse = this.vitesse;
    if (g.combat.placement) await this.combat.synchroniser(g.combat, true);
    this.combat.evenements.son = (s, volume, pan) => jouerEffet(s, { volume, pan });
    this.combat.evenements.journal = (e) => aRaconter(e) && this.poser({ coup: e });
    document.body.append(this.combat.etiquettes);
    /* venu de derrière des murs : la cité se referme, et l'adresse avec elle */
    this.quitterCite();
    this.poser({ lieu: 'combat', cite: null, combat: g.combat, coup: null, arene: this.etat.lire().arene + 1, chargement: null });
    if (route().name === 'partie-cite') navigate({ name: 'partie' }, true);
    this.moteur.montrer(this.combat);
    await Promise.all([lever(0.6), this.combat.ouverture()]);
    this.poser({ occupe: false });
  }

  /** Joue une action et attend la fin de sa mise en scène. */
  async agir(a: CombatAction): Promise<boolean> {
    const s = getState();
    const g = s.game;
    const scene = this.combat;
    if (!g?.combat || !scene || this.defile || this.etat.lire().occupe) return false;
    const avant = g.combat;
    const copie = structuredClone(g);
    const essai = applyCombatAction(copie, a);
    if (!essai.ok || !copie.combat) {
      poserNotice(essai.error ?? 'Cet ordre ne passe pas.');
      return false;
    }
    const apres = copie.combat;
    const r = this.ordonner({ type: 'CombatAction', action: a });
    if (!r.ok) return false;
    if (PUBLIQUE && s.demo) noterLePremierOrdre();
    noterMonOrdre(avant, a);
    /* ranger une troupe, montrer un mur : rien à raconter, la main reste au joueur */
    if (a.kind === 'place' || a.kind === 'aim') {
      this.poser({ combat: apres });
      void scene.synchroniser(apres);
      return true;
    }
    this.poser({ occupe: true });
    await this.montrerLeCoup(scene, { g, avant, apres, evenements: r.events });
    this.poser({ occupe: false });
    void this.recalerCombat();
    return true;
  }

  /** Un coup de la mêlée, d'où qu'il vienne, et le mot de la fin si c'était le dernier. */
  private async montrerLeCoup(scene: SceneCombat, { g, avant, apres, evenements }: Coup): Promise<void> {
    const lignes: CombatLogEntry[] = apres.log.slice(avant.log.length);
    await scene.jouer(lignes, avant, apres);
    this.poser({ combat: apres });
    if (!apres.finished) return;
    const camp = campDuJoueur(avant, getState().localPlayer!) ?? 0;
    taireTheme(500);
    await scene.victoire(apres.winner ?? 0);
    this.conclure(g, avant, apres, camp, evenements);
  }

  /* ───────────────── Face à un cousin ───────────────── */

  /** Les coups joués sur l'autre écran, à montrer ici l'un après l'autre. */
  private coups: Coup[] = [];
  private defile = false;

  /**
   * L'autre a joué : on refait ses coups depuis l'état d'avant, et on les montre. Si l'on ne retombe pas sur l'état du
   * serveur, on ne montre rien : `recalerCombat` dressera la bataille telle qu'elle est.
   */
  assister(base: GameState, actions: readonly CombatAction[], fin: GameState): void {
    const { world } = getState();
    if (!world || !base.combat || (this.etat.lire().lieu !== 'combat' && !this.ouvre)) return;
    const suite: Coup[] = [];
    let g = base;
    for (const action of actions) {
      const avant = g.combat;
      const r = avant && applyCommand(g, { type: 'CombatAction', action }, world);
      if (!r?.ok) return;
      let apres = r.state.combat;
      if (!apres) {
        /* la partie a déjà refermé le combat : on refait le dernier coup pour en voir la fin */
        const copie = structuredClone(g);
        applyCombatAction(copie, action);
        apres = copie.combat!;
      }
      suite.push({ g, avant: avant!, apres, evenements: r.events });
      g = r.state;
    }
    if (empreinte(g.combat) !== empreinte(fin.combat)) return;
    this.coups.push(...suite);
    if (!this.defile) void this.defiler();
  }

  private async defiler(): Promise<void> {
    this.defile = true;
    /* mon propre coup se termine, ou le champ s'ouvre encore */
    while (this.ouvre || (this.etat.lire().occupe && this.etat.lire().lieu === 'combat')) await pause(50);
    const scene = this.combat;
    if (scene) {
      this.poser({ occupe: true });
      for (let c = this.coups.shift(); c; c = this.coups.shift()) {
        const vu = this.etat.lire();
        if (vu.bilan || empreinte(vu.combat) !== empreinte(c.avant)) break;
        if (c.avant.placement && c.apres.placement) {
          this.poser({ combat: c.apres });
          await scene.synchroniser(c.apres);
        } else await this.montrerLeCoup(scene, c);
        /* le champ s'est refermé sous nos pieds : la main n'est plus à nous */
        if (this.combat !== scene) return;
      }
      this.poser({ occupe: false });
    }
    this.coups = [];
    this.defile = false;
    void this.recalerCombat();
  }

  /** On m'attaque en ligne, et j'y vais, ou j'y reviens : le serveur prévient l'autre, puis le champ s'ouvre. */
  async defendre(): Promise<void> {
    if (!(await repondreAuxRemparts('oui'))) return;
    if (this.etat.lire().prelude) await this.livrer();
  }

  /** Mes capitaines s'en chargeront : je retourne à ma carte, même en pleine mêlée. */
  ceder(): void {
    const { d } = duel.lire();
    if (d) duel.poser({ d: { ...d, etat: 'cede' } });
    void repondreAuxRemparts('non');
    if (this.etat.lire().lieu === 'combat') void this.fermerBilan();
    else this.poser({ prelude: null });
  }

  private conclure(monde: GameState, avant: CombatState, fin: CombatState, camp: Camp, evenements: readonly GameEvent[], propose = false): void {
    /* l'état public referme le combat aussitôt : on rejoue la résolution pour connaître le butin */
    const copie = structuredClone({ ...monde, combat: fin });
    const apres = copie.combat;
    resolveCombatOutcome(copie);
    const gagne = apres.winner === camp;
    if (PUBLIQUE && !propose && getState().demo) mesurer(gagne ? 'siege-gagne' : 'siege-perdu');
    /* un souffle de silence, puis l'air qui dit l'issue */
    taireTheme(500);
    this.poser({ bilan: { gagne, camp, avant, apres, evenements: [...evenements], propose } });
    void pause(750).then(() => this.etat.lire().bilan && demarrerTheme(gagne ? 'victoire' : 'defaite'));
  }

  /** on range la bataille : la suite des nouvelles attend que le gardien soit tombé */
  private referme = false;
  async fermerBilan(): Promise<void> {
    if (this.referme) return;
    this.referme = true;
    this.poser({ bilan: null, occupe: true });
    demarrerTheme('aventure');
    if (this.etat.lire().lieu === 'combat') {
      await this.moteur.voiler(1, 0.35);
      this.quitterCombat();
      this.poser({ lieu: 'carte', combat: null });
      if (this.carte) this.moteur.montrer(this.carte.ici);
      const { game: g, localPlayer: moi } = getState();
      if (g && moi) this.releve(g, moi);
      const q = getState().selection;
      const h = q?.kind === 'heros' ? g?.heroes[q.uid] : null;
      if (h && g && h.downUntilTurn > g.turn) this.absent = h.uid;
      if (h && this.carte?.sousLesYeux(h.at) === false) await this.carte.aller(etageDe(getState().world!, h.at), h.at, g).catch(() => false);
      else if (h) this.carte?.placer(h.at.col + 0.5, h.at.row + 0.5);
      const lever = this.moteur.voiler(0, 0.5);
      /* le gardien battu tombe sous nos yeux, pas derrière le voile */
      await pause(280);
      this.caler();
      await lever;
    } else {
      this.oublierLeChamp();
      this.caler();
    }
    if (this.carte?.enChute) await this.souffler(900);
    this.referme = false;
    this.poser({ occupe: false });
    void this.suivre();
  }

  private quitterCombat(): void {
    this.coups = [];
    this.defile = false;
    this.oublierLeChamp();
    this.fermerLeChamp();
  }
  private fermerLeChamp(): void {
    this.combat?.etiquettes.remove();
    this.combat?.liberer();
    this.combat = null;
  }

  /* ───────────────── Cités ───────────────── */

  /** Deux portes touchées coup sur coup : seule la dernière s'ouvre. */
  private entreeCite = 0;
  async entrerEnCite(uid: TownUid): Promise<void> {
    const { game: g } = getState();
    const t = g?.towns[uid];
    if (!g || !t) return;
    /* une bataille s'annonce ou se livre : elle passe d'abord, et l'adresse reste celle de l'écran */
    if (this.enBataille() || this.aMener()) return navigate({ name: 'partie' }, true);
    if (this.etat.lire().cite === uid && this.cite) return;
    const n = ++this.entreeCite;
    this.poser({ occupe: true });
    /* derrière les murs, la carte n'est plus dessinée : aucune marche ne doit y rester suspendue */
    this.carte?.acheverLesMarches();
    demarrerTheme(`cite_${t.faction}`);
    /* venu par la carte, on fond sur la porte qui s'ouvre ; venu par l'interface, on y est tout de suite */
    const parLaPorte = this.parLaPorte === uid && this.etat.lire().lieu === 'carte' && document.documentElement.dataset['animations'] !== 'reduites';
    this.parLaPorte = null;
    const recul = this.carte?.recul;
    const dresser = async (): Promise<SceneCite> => (await import('../cite/scene.js')).SceneCite.creer(this.moteur, t, g, this.carte?.ambiance.heure ?? 0.3);
    /* la cité se monte pendant qu'on fond sur sa porte, ou que le voile tombe */
    const montee = dresser();
    montee.catch(() => undefined);
    if (parLaPorte) {
      void this.carte?.plonger(uid);
      await this.souffler(560);
    } else jouerEffet('page');
    await this.moteur.voiler(1, parLaPorte ? 0.24 : 0.3);
    if (parLaPorte) {
      this.carte?.interrompre();
      this.carte?.placer(t.at.col + 0.5, t.at.row + 0.5, recul);
    }
    if (n !== this.entreeCite) return void montee.then((s) => s.liberer(), () => undefined);
    this.cite?.liberer();
    this.cite = null;
    try {
      const scene = await montee;
      if (n !== this.entreeCite) return scene.liberer();
      this.cite = scene;
    } catch {
      if (n !== this.entreeCite || (await enRechargement())) return;
      if (this.carte) this.moteur.montrer(this.carte.ici);
      this.poser({ lieu: 'carte', cite: null, occupe: false });
      navigate({ name: 'partie' }, true);
      await this.moteur.voiler(0, 0.4);
      return poserNotice('Les portes de la cité sont restées fermées. Réessayez dans un instant.');
    }
    /* une bataille s'est annoncée pendant que les portes s'ouvraient */
    if (this.enBataille()) {
      this.quitterCite();
      navigate({ name: 'partie' }, true);
      if (this.ouvre || this.etat.lire().lieu === 'combat') return;
      if (this.carte) this.moteur.montrer(this.carte.ici);
      this.poser({ lieu: 'carte', cite: null });
      await this.moteur.voiler(0, 0.3);
      return this.poser({ occupe: false });
    }
    /* « retour » a été touché pendant que les portes s'ouvraient */
    const r = route();
    if (r.name !== 'partie-cite' || r.uid !== uid || !getState().game) {
      this.quitterCite();
      if (this.carte && this.etat.lire().lieu !== 'menu') {
        this.moteur.montrer(this.carte.ici);
        this.poser({ lieu: 'carte', cite: null });
        demarrerTheme('aventure');
      }
      await this.moteur.voiler(0, 0.3);
      this.poser({ occupe: false });
      return this.suivreRoute();
    }
    this.cite.evenements.bruit = jouerEffet;
    this.poser({ lieu: 'cite', cite: uid });
    this.carte?.acheverLesMarches();
    this.moteur.montrer(this.cite);
    await this.moteur.voiler(0, 0.5);
    this.poser({ occupe: false });
    void this.suivre();
  }

  /** Un chantier en cours attend d'être dessiné : la cité s'en va, il est conclu, sinon plus rien ne se déroule. */
  private quitterCite(): void {
    this.cite?.liberer();
    this.cite = null;
  }

  async sortirDeCite(): Promise<void> {
    if (!this.cite || !this.carte) return;
    await this.moteur.voiler(1, 0.25);
    /* partie quittée pendant que le voile tombait */
    if (!this.cite || !this.carte) return this.moteur.voiler(0, 0.25);
    this.quitterCite();
    this.poser({ lieu: 'carte', cite: null });
    this.moteur.montrer(this.carte.ici);
    demarrerTheme('aventure');
    this.caler();
    await this.moteur.voiler(0, 0.4);
    const v = this.enChemin;
    this.enChemin = null;
    if (v && this.etat.lire().lieu === 'carte' && previsualiserChemin(v.h, v.to)) confirmerChemin();
  }

  /** L'adresse mène la danse : le bouton « retour » du téléphone marche partout. */
  async suivreRoute(): Promise<void> {
    const r = route();
    if (r.name === 'partie-cite') await this.entrerEnCite(r.uid);
    else if (this.etat.lire().lieu === 'cite') await this.sortirDeCite();
  }

  /** Appelé depuis la cité : une fois la carte revenue, ce héros se met en route. */
  private enChemin: { h: HeroUid; to: MapCoord } | null = null;
  faireVenir(h: HeroUid, to: MapCoord): void {
    this.enChemin = { h, to };
  }
  /** un des siens vient de rentrer au château */
  private arrive: TownUid | null = null;

  private parLaPorte: TownUid | null = null;
  allerEnCite(uid: TownUid, parLaPorte = false): void {
    this.parLaPorte = parLaPorte ? uid : null;
    navigate({ name: 'partie-cite', uid });
  }

  /** Le bouton de la mini-carte : on regarde l'autre étage, sans que personne ne bouge. */
  async changerDEtage(): Promise<void> {
    const c = this.carte;
    const { game: g, localPlayer: moi, selection: q, world } = getState();
    if (!c?.aDeuxEtages || !g || !moi || !world || this.deroule || this.etat.lire().occupe || this.etat.lire().chargement || this.etat.lire().lieu !== 'carte') return;
    const vers: Etage = c.etage ? 0 : 1;
    /* on se pose sur le héros choisi s'il est là-bas, sinon sur l'un des siens, sinon sur un lieu que l'on connaît */
    const la = (at: MapCoord): boolean => etageDe(world, at) === vers;
    const siens = [q?.kind === 'heros' ? q.uid : null, ...(g.players[moi]?.heroes ?? [])].flatMap((u) => (u && this.debout(g, u, moi) && la(g.heroes[u]!.at) ? [g.heroes[u]!.at] : []));
    const connus = [...Object.values(g.towns).filter((t) => t.owner === moi), ...Object.values(g.objects).filter((o) => o.data.portail === true)].map((x) => x.at).filter((at) => la(at) && fogAt(g, moi, world, at) > 0);
    try {
      await c.aller(vers, siens[0] ?? connus[0] ?? { col: world.cols >> 1, row: vers ? (world.dessous! + world.rows) >> 1 : world.dessous! >> 1 });
    } catch {
      return poserNotice('L’échelle a cassé. On réessaie dans un instant.');
    }
    this.caler();
    void this.suivre();
  }

  regarder(at: MapCoord, recul?: number): void {
    void this.carte?.voler(at.col + 0.5, at.row + 0.5, recul);
  }
}

let une: Regie | null = null;
export function regie(): Regie {
  if (!une) throw new Error('La régie n’est pas encore montée.');
  return une;
}
export function monterRegie(canevas: HTMLCanvasElement): Regie {
  if (!une) {
    const m = new Moteur(canevas);
    une = new Regie(m);
    m.demarrer();
    ouvrirLOreille(une);
  }
  return une;
}
