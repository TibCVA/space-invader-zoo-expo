/** Les écrans hors partie : accueil, nouvelle partie, parties gardées, options. */
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { CONTENT_VERSION, HEROES } from '@auvergne/content';
import { REGLES_DU_JOUR, regles, type FactionId, type GameSetup, type HeroId, type PlayerId } from '@auvergne/engine';
import { combinaisonsDeDeparts, departsDe, placer, type StartKey } from '@auvergne/map';
import { CARTE_DE_SOIREE } from '@auvergne/map/versions';
import { PLACES_D_UNE_SOIREE, deserializeState, type SaveSlot } from '@auvergne/protocol';
import { appliquerVolumes, demarrerTheme } from '../landing/audio-bridge.js';
import { applySettings, loadSettings, motionDisabled, saveSettings, type Finesse, type GameSettings } from '../landing/settings.js';
import { PARTIE as PARTIE_DE_LECON } from '../logique/didacticiel.js';
import { ErreurPartie, ErreurReseau, estTemporaire, lireEtat, mesPartiesSilencieuses } from '../online/api.js';
import { exiger } from '../online/joueur.js';
import { dire, installerPartieEnLigne, signalerRupture } from '../online/partie.js';
import { choisirQualite } from '../rendu/qualite.js';
import { navigate } from '../router.js';
import { carteNeuve, chargerEmplacement, dejaRangee, derniereEnLigne, effacerLocal, envoyerEmplacement, estUnEssai, lireLocal, listerEmplacements, mondeDe, partieReprenable, reprendreLocal, resumeEmplacement, retenirEnLigne, supprimerEmplacement } from '../state/persistence.js';
import { chargerPartie, demarrerPartie, getState, poserNotice } from '../state/store.js';
import { Bouton, Curseur, Fenetre, Icon, imgHeros, Interrupteur, sonner } from '../ui/bases.js';
import { Podium } from './classement.js';
import { MimiPreside } from './dames.js';
import { enLecon, leconGardee, recommencerLeCarnet, rouvrirLeCarnet } from './didacticiel.js';
import { insecable } from './ecrans.js';
import { MonNom } from './joueur.js';
import { mesurer } from '../edition/mesures.js';
import { clanOuvert, FORCE_PAR_DEFAUT, forceOuverte, GRANDE_GUERRE, herosOuvert, PUBLIQUE } from '../edition/index.js';
import { ChoixCousin, ChoixDepart, clanLibre, herosLibre } from './maison.js';
import { regie } from './regie.js';

export function Page({ titre, children, pied, retour }: { titre: string; children: ReactNode; pied?: ReactNode; retour?: () => void }): ReactElement {
  return (
    <div className="page">
      <header>
        <Bouton genre="nu" onClick={retour ?? (() => (getState().game ? navigate({ name: 'partie' }) : navigate({ name: 'accueil' })))}>
          <span style={{ display: 'inline-flex', rotate: '180deg' }}>
            <Icon name="chevron" size={20} />
          </span>
          <span className="mot">Retour</span>
        </Bouton>
        <h2>{titre}</h2>
      </header>
      <div className="corps defile">
        <div className="centre">{children}</div>
      </div>
      {pied ? <footer>{pied}</footer> : null}
    </div>
  );
}

/* ───────────────── Accueil ───────────────── */

const PENSEES = [
  'Un bon chevalier sait où il va. Un grand chevalier sait où est la soupe.',
  'Qui va lentement va sûrement. Qui va vite rate le marché.',
  'La forêt ne se perd jamais. C’est vous.',
  'On a vu des armées reculer devant un sanglier. On a surtout entendu.',
  'La pluie du matin n’arrête pas le pèlerin. Celle de l’après-midi, si.',
];

/**
 * Retrouve la partie en cours : celle déjà ouverte, sinon la dernière si elle
 * est en ligne, sinon celle de l'appareil. Un serveur muet ne fait jamais
 * glisser d'une partie à l'autre : on le dit, et le bouton reste là.
 */
export async function reprendre(): Promise<boolean> {
  const { game } = getState();
  if (game && game.phase !== 'termine') {
    navigate({ name: 'partie' });
    return true;
  }
  const code = derniereEnLigne();
  if (code === null) return reprendreSurAppareil();
  regie().patienter('On retrouve votre place…');
  try {
    const charge = await lireEtat(code);
    if (!charge) throw new ErreurReseau();
    await installerPartieEnLigne(charge);
    navigate({ name: 'partie' });
    return true;
  } catch (e) {
    regie().patienter(null);
    if (signalerRupture(e)) return false;
    /* partie disparue, ou bannière perdue : inutile de la reproposer sans fin */
    if (e instanceof ErreurPartie && !estTemporaire(e)) retenirEnLigne(null);
    poserNotice(dire(e));
    return false;
  }
}

/** Rouvre une partie gardée au serveur. */
async function ouvrirArchive(id: string): Promise<void> {
  const s = await chargerEmplacement(id);
  const h = s.setup.players.find((p) => p.kind === 'humain');
  chargerPartie({ state: deserializeState(s.state), world: await mondeDe(s.setup), setup: s.setup, slot: s.slot, commands: s.commands, ...(h ? { localPlayer: h.id } : {}) });
  navigate({ name: 'partie' });
}

async function reprendreSurAppareil(): Promise<boolean> {
  regie().patienter('On retrouve votre place…');
  try {
    const r = reprendreLocal();
    if (!r) throw new Error('Cette partie n’a pas pu être relue.');
    const humain = r.setup.players.find((p) => p.kind === 'humain' && p.id === r.state.activePlayer) ?? r.setup.players.find((p) => p.kind === 'humain');
    chargerPartie({ state: r.state, world: await mondeDe(r.setup), setup: r.setup, slot: r.slot, commands: r.commands, ...(humain ? { localPlayer: humain.id } : {}) });
    navigate({ name: 'partie' });
    return true;
  } catch (e) {
    regie().patienter(null);
    if (partieReprenable()) poserNotice(e instanceof Error ? e.message : 'Cette partie n’a pas pu être relue.');
    return false;
  }
}

/** La partie déjà ouverte sur l'appareil part au serveur avant qu'une autre ne prenne sa place. Faux s'il ne répond pas. */
async function mettreALAbri(): Promise<boolean> {
  const s = lireLocal();
  if (!s || leconGardee() || !partieReprenable()) return true;
  regie().patienter('On range votre partie en cours…');
  try {
    await envoyerEmplacement(s, AbortSignal.timeout(6000));
    poserNotice('Votre partie d’avant vous attend dans « Parties gardées ».');
    return true;
  } catch {
    regie().patienter(null);
    return false;
  }
}

/** La leçon commence d'un clic. Une partie déjà ouverte est d'abord mise à l'abri au serveur ; s'il ne répond pas, on demande. */
export async function apprendre(quandMeme: boolean): Promise<'parti' | 'seule'> {
  if (!quandMeme && !(await mettreALAbri())) return 'seule';
  regie().patienter('On déplie la carte du Forez…');
  await new Promise((r) => setTimeout(r, 40));
  try {
    effacerLocal();
    recommencerLeCarnet();
    await demarrerPartie(PARTIE_DE_LECON);
    if (PUBLIQUE) mesurer('partie-lancee', 'didacticiel');
    navigate({ name: 'partie' });
  } catch {
    regie().patienter(null);
    poserNotice('La carte est restée coincée dans son étui. Réessayez.');
  }
  return 'parti';
}

/** « Reprendre » rouvre la dernière partie, fût-elle en ligne ; ici, on veut la leçon et rien d'autre. */
export async function retrouverLaLecon(): Promise<void> {
  rouvrirLeCarnet();
  if (enLecon(getState())) navigate({ name: 'partie' });
  else await reprendreSurAppareil();
}

export function Apprendre({ seul, petit = false }: { /** aucune partie à reprendre : c'est par là que l'on commence */ seul: boolean; /** rangé parmi les petits boutons */ petit?: boolean }): ReactElement {
  const [question, demander] = useState<'ouverte' | 'finie' | 'seule' | null>(null);
  const lancer = (quandMeme: boolean): void => {
    demander(null);
    void apprendre(quandMeme).then((r) => { if (r === 'seule') demander('seule'); });
  };
  return (
    <>
      <Bouton id="apprendre" genre={seul ? 'or' : ''} taille={petit ? '' : 'grand'} icone="pas" onClick={() => exiger(() => { const la = leconGardee(); if (la) demander(la); else lancer(false); })}>
        Apprendre à jouer
        {petit ? null : <small><span className="en-plus">une vraie partie, </span>pas à pas</small>}
      </Bouton>
      {question === 'ouverte' || question === 'finie' ? (
        <Fenetre
          titre={question === 'finie' ? 'Vous savez déjà jouer' : 'Où en étions-nous ?'}
          icone={<Icon name="livre" size={34} />}
          large={560}
          onFermer={() => demander(null)}
          pied={
            <>
              <Bouton id="lecon-recommencer" genre="nu" onClick={() => lancer(true)}>Tout recommencer</Bouton>
              <Bouton id="lecon-reprendre" genre="or" onClick={() => { demander(null); void retrouverLaLecon(); }}>{question === 'finie' ? 'Retourner à ma partie' : 'Reprendre la leçon'}</Bouton>
            </>
          }
        >
          <p>{question === 'finie' ? 'La leçon est finie, mais la partie vous attend toujours. On y retourne, ou on repart du premier matin ?' : 'Votre leçon est restée ouverte à la bonne page. On la reprend, ou on repart du premier matin ?'}</p>
        </Fenetre>
      ) : null}
      {question === 'seule' ? (
        <Fenetre
          titre="Et votre partie en cours ?"
          icone={<Icon name="coffre" size={34} />}
          large={560}
          onFermer={() => demander(null)}
          pied={
            <>
              <Bouton id="lecon-quand-meme" genre="nu" onClick={() => lancer(true)}>Commencer quand même</Bouton>
              <Bouton genre="or" onClick={() => demander(null)}>Je garde ma partie</Bouton>
            </>
          }
        >
          <p>Elle n’est gardée que sur cet appareil, et le serveur ne répond pas pour la mettre à l’abri. La leçon prendrait sa place.</p>
        </Fenetre>
      ) : null}
    </>
  );
}

/** Ce qu'il y a à reprendre, sur cet appareil ou au serveur, et combien de tables nous attendent. */
export interface Reprise { peut: boolean; cousins: string | null; retrouvee: SaveSlot | null; enAttente: number }
export function useReprise(): Reprise {
  const [enAttente, setAttente] = useState(0);
  /* un téléphone efface parfois la mémoire d'un site peu visité : le serveur, lui, se souvient */
  const [retrouvee, setRetrouvee] = useState<SaveSlot | null>(null);
  const { enLigne, demo, game: ouverte } = getState();
  /* au retour du siège d'ouverture, la démonstration n'est pas encore rangée : elle ne se reprend pas */
  const game = demo ? null : ouverte;
  const cousins = game ? enLigne : derniereEnLigne();
  const peut = game !== null || cousins !== null || partieReprenable();
  useEffect(() => {
    const c = new AbortController();
    void mesPartiesSilencieuses(c.signal).then((m) => !c.signal.aborted && setAttente(m?.monTour ?? 0));
    if (!peut) void listerEmplacements(c.signal).then((l) => !c.signal.aborted && setRetrouvee((l ?? []).filter((x) => !dejaRangee(x.id)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0] ?? null));
    return () => c.abort();
  }, []);
  return { peut, cousins, retrouvee, enAttente };
}

export function Reprendre({ r: { peut, cousins, retrouvee } }: { r: Reprise }): ReactElement | null {
  if (peut) return (
    <Bouton id="reprendre" genre="or" taille="grand" icone="epee" onClick={() => exiger(() => void reprendre())}>
      Reprendre
      {cousins ? <small>avec les cousins</small> : null}
    </Bouton>
  );
  if (!retrouvee) return null;
  return (
    <Bouton id="reprendre" genre="or" taille="grand" icone="epee" onClick={() => exiger(() => {
      regie().patienter('On retrouve votre place…');
      void ouvrirArchive(retrouvee.id).catch((e: unknown) => {
        regie().patienter(null);
        poserNotice(e instanceof Error ? e.message : 'Cette partie n’a pas pu être ouverte.');
      });
    })}>
      Reprendre
      <small>{resumeEmplacement(retrouvee)}</small>
    </Bouton>
  );
}

export function Accueil(): ReactElement {
  const r = useReprise();
  const pensee = useMemo(() => PENSEES[Math.floor(Math.random() * PENSEES.length)]!, []);
  useEffect(() => demarrerTheme('accueil'), []);
  return (
    <main className="accueil">
      <div className="enseigne">
        <h1><img src="/img/teaser/logo.webp" alt="Les Comtes du Forez" width={1382} height={460} /></h1>
        <p className="sous-titre">Trois clans, douze cousins, un comté.</p>
        <nav className="menu">
          <Reprendre r={r} />
          <Apprendre seul={!r.peut && !r.retrouvee} />
          <Bouton id="nouvelle-partie" taille="grand" icone="banniere" onClick={() => jouer(1)}>
            Jouer seul
            <small>contre l’ordinateur</small>
          </Bouton>
          <Bouton id="siege" taille="grand" icone="tour" onClick={() => navigate({ name: 'siege' })}>
            Un siège pour commencer
            <small>10 min</small>
          </Bouton>
          <Bouton id="en-ligne" taille="grand" icone="cloche" onClick={() => navigate({ name: 'en-ligne' })}>
            Avec les cousins
            {r.enAttente ? <small className="puce bon">à vous !</small> : <small>chacun chez soi</small>}
          </Bouton>
          <Bouton id="regles" taille="grand" icone="livre" onClick={() => navigate({ name: 'regles' })}>
            Les règles
            <small>en une minute</small>
          </Bouton>
        </nav>
        <nav className="menu-bas">
          <Bouton taille="mini" genre="nu" icone="livre" onClick={() => navigate({ name: 'codex' })}>Codex</Bouton>
          <Bouton taille="mini" genre="nu" icone="coffre" onClick={() => navigate({ name: 'charger' })}>Parties gardées</Bouton>
          <Bouton taille="mini" genre="nu" icone="engrenage" onClick={() => navigate({ name: 'options' })}>Options</Bouton>
        </nav>
        <p className="conte pensee">«&nbsp;{insecable(pensee)}&nbsp;»</p>
      </div>
      <Podium />
      <MimiPreside />
    </main>
  );
}

/* ───────────────── Nouvelle partie ───────────────── */

type Force = 'prudent' | 'equilibre' | 'agressif' | 'expert';
const FORCES = ([
  { id: 'prudent', nom: 'Promenade', texte: 'Personne n’assiège votre capitale avant la sixième semaine, et on vous charge sans réfléchir. Idéal pour découvrir.', soiree: 'Personne n’assiège votre capitale avant la troisième semaine, et on vous charge sans réfléchir. Idéal pour découvrir.' },
  { id: 'equilibre', nom: 'Chevalier', texte: 'Des adversaires sérieux. Votre capitale est tranquille jusqu’à la quatrième semaine.', soiree: 'Des adversaires sérieux. Votre capitale est tranquille deux semaines, pas un jour de plus.' },
  { id: 'agressif', nom: 'Baron', texte: 'Ils sortent tôt, frappent fort, et assiègent dès la troisième semaine.' },
  { id: 'expert', nom: 'Comte', texte: 'Chaque erreur se paie, dès la deuxième semaine. Chaque réussite aussi, mais mieux.' },
] satisfies readonly { id: Force; nom: string; texte: string; soiree?: string }[] as readonly { id: Force; nom: string; texte: string; soiree?: string }[]).filter((f) => forceOuverte(f.id));
export const DUREES: readonly { id: GameSetup['duration']; nom: string; texte: string }[] = [
  { id: 'eclair', nom: 'Éclair', texte: 'On marche plus vite. La trêve de Dieu protège les capitales huit jours seulement.' },
  { id: 'standard', nom: 'Standard', texte: 'Le bon rythme. Trêve de Dieu : deux semaines pour bâtir à l’abri.' },
  { id: 'saga', nom: 'Saga', texte: 'On prend son temps : dix-huit jours de trêve avant le premier siège.' },
];
const IDS: readonly PlayerId[] = ['P1', 'P2', 'P3', 'P4', 'P5'];

export function graine(): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0]! % 1_000_000_000;
}

/** Combien de joueurs autour de cet écran : l'accueil le dit, l'écran suivant le lit. */
let autourDeLEcran = 1;
export function jouer(n: number): void {
  autourDeLEcran = n;
  navigate({ name: 'nouvelle-partie' });
}

interface Gouts {
  hero: HeroId;
  faction: FactionId;
  maisons: number;
  force: Force;
  duree: GameSetup['duration'];
  soiree: boolean;
}
const CLEF_GOUTS = 'forez.gouts.v1';
function gouts(): Gouts {
  /* la démo commence comme le siège qui l'ouvre : le même capitaine, et un seul rival */
  const base: Gouts = { hero: PUBLIQUE ? 'thomas' : 'thibaut', faction: 'granit', maisons: PUBLIQUE ? 2 : 3, force: FORCE_PAR_DEFAUT, duree: 'standard', soiree: true };
  try {
    const g = { ...base, ...(JSON.parse(localStorage.getItem(CLEF_GOUTS) ?? '{}') as Partial<Gouts>) };
    if (!clanOuvert(g.faction) || !herosOuvert(HEROES[g.hero] ?? { faction: g.faction }) || !(g.soiree || GRANDE_GUERRE)) return base;
    return HEROES[g.hero] && g.maisons >= 2 && g.maisons <= 5 && FORCES.some((f) => f.id === g.force) && DUREES.some((d) => d.id === g.duree) ? g : base;
  } catch {
    return base;
  }
}
type Capitaine = { hero: HeroId; faction: FactionId };

/** Les rivaux : des cousins tirés au sort, dans les clans les moins servis d'abord. */
function tirerRivaux(n: number, amis: readonly Capitaine[], de: number): Capitaine[] {
  const out: Capitaine[] = [];
  for (let i = 0; i < n; i++) {
    const tous = [...amis, ...out];
    const faction = clanLibre(tous.map((c) => c.faction), de + i);
    out.push({ faction, hero: herosLibre(faction, tous.map((c) => c.hero), de + 5 * i) });
  }
  return out;
}

const SERMENT = regles({ regles: REGLES_DU_JOUR }).serment !== null;
/** Une soirée ou la grande guerre : la carte, la fin et le nombre de maisons en découlent. */
const FORMATS: readonly { soiree: boolean; nom: string; image: string; faits: readonly string[]; but: string; texte: string }[] = [
  { soiree: true, nom: 'Une soirée', image: '/img/tableaux/sacre.webp', faits: ['2 ou 3 maisons', '35 jours', 'moins de deux heures'], but: 'Le meilleur conquérant l’emporte.', texte: 'Tout le monde se couche avant minuit. En principe.' },
  { soiree: false, nom: 'La grande guerre', image: '/img/tableaux/cite-prise.webp', faits: ['jusqu’à 5 maisons', 'tout le Forez, et ce qu’il y a dessous', 'plusieurs soirées'], but: SERMENT ? 'Il faut tenir le pays.' : 'Il faut prendre tous les châteaux.', texte: SERMENT ? 'La moitié des cités pendant deux semaines, ou la dernière bannière debout. Prévoyez des sandwichs.' : 'La dernière bannière debout gagne. Prévoyez des sandwichs.' },
];
export function ChoixFormat({ soiree, choisir }: { soiree: boolean; choisir: (soiree: boolean) => void }): ReactElement {
  return (
    <div className="formats" role="radiogroup" aria-label="Quelle partie">
      {FORMATS.map((f) => (
        <button key={f.nom} type="button" role="radio" aria-checked={soiree === f.soiree} className="tuile format" data-format={f.soiree ? 'soiree' : 'guerre'} style={{ backgroundImage: `linear-gradient(0deg,#0b111af7 26%,#0b111a99 56%,#0b111a00 88%),url(${f.image})` }} onClick={() => { sonner('clic_lourd'); choisir(f.soiree); }}>
          <h3>{f.nom}</h3>
          <span className="faits">{f.faits.map((x) => <span key={x}>{x}</span>)}</span>
          <b>{f.but}</b>
          <span className="conte">{f.texte}</span>
        </button>
      ))}
    </div>
  );
}

/** Tout ce qui fait une partie, une fois les capitaines et les réglages choisis. */
function preparer({ tous, joueurs, carte, soiree, duree, force, places }: { tous: readonly Capitaine[]; joueurs: number; carte: string; soiree: boolean; duree: GameSetup['duration']; force: Force; places: ReturnType<typeof placer> }): GameSetup {
  return {
    seed: graine(),
    mapVersion: carte,
    contentVersion: CONTENT_VERSION,
    duration: soiree ? 'eclair' : duree,
    victory: soiree ? 'conquerant' : 'derniere_banniere',
    players: tous.map((c, i) => ({ id: IDS[i]!, name: HEROES[c.hero]?.name ?? `Maison ${i + 1}`, faction: c.faction, kind: i < joueurs ? 'humain' : 'ia', ...(i < joueurs ? {} : { aiProfile: force }), start: places[i]!, hero: c.hero })),
  };
}

/** Une soirée tout de suite, aux réglages du débutant : la suite naturelle du siège d'ouverture, dans la démo. */
export async function commencerUneSoiree(): Promise<'parti' | 'seule'> {
  if (!(await mettreALAbri())) return 'seule';
  const g = gouts();
  const de = graine();
  const moi: Capitaine = { hero: g.hero, faction: g.faction };
  regie().patienter('On déplie la carte du Forez…');
  await new Promise((r) => setTimeout(r, 40));
  try {
    effacerLocal();
    await demarrerPartie(preparer({ tous: [moi, ...tirerRivaux(1, [moi], de)], joueurs: 1, carte: CARTE_DE_SOIREE, soiree: true, duree: 'eclair', force: g.force, places: placer(combinaisonsDeDeparts(CARTE_DE_SOIREE)[2], de, null) }));
    if (PUBLIQUE) mesurer('partie-lancee', 'soiree');
    navigate({ name: 'partie' });
  } catch {
    regie().patienter(null);
    poserNotice('La carte est restée coincée dans son étui. Réessayez.');
  }
  return 'parti';
}

export function NouvellePartie(): ReactElement {
  const [g] = useState(gouts);
  const [joueurs, setJoueurs] = useState(autourDeLEcran);
  const [elus, setElus] = useState<Capitaine[]>([]);
  const [choix, setChoix] = useState<Capitaine>({ hero: g.hero, faction: g.faction });
  const [soiree, setSoiree] = useState(g.soiree && autourDeLEcran <= PLACES_D_UNE_SOIREE);
  /* à quatre ou cinq autour de l'écran, il n'y a que la grande guerre */
  const [format, setFormat] = useState(GRANDE_GUERRE && autourDeLEcran <= PLACES_D_UNE_SOIREE);
  const carte = soiree ? CARTE_DE_SOIREE : carteNeuve();
  const [voulues, setMaisons] = useState(Math.max(g.maisons, autourDeLEcran));
  const maisons = soiree ? Math.min(voulues, PLACES_D_UNE_SOIREE) : voulues;
  const [force, setForce] = useState<Force>(g.force);
  const [duree, setDuree] = useState(g.duree);
  const [depart, setDepart] = useState<StartKey | null>(null);
  const [de, setDe] = useState(() => graine());
  const [reglages, setReglages] = useState(false);
  const [parti, setParti] = useState(false);
  const pris = elus.map((e) => e.hero);
  const dernier = elus.length >= joueurs - 1;
  const rivaux = useMemo(() => tirerRivaux(maisons - joueurs, [...elus, choix], de), [maisons, joueurs, elus, choix, de]);

  const suivant = (): void => {
    if (parti) return;
    if (!dernier) {
      const la = [...elus, choix];
      const f = clanLibre(la.map((e) => e.faction), de);
      setElus(la);
      setChoix({ faction: f, hero: herosLibre(f, la.map((e) => e.hero)) });
      document.querySelector('.page>.corps')?.scrollTo({ top: 0 });
      return;
    }
    setParti(true);
    try {
      const premier = elus[0] ?? choix;
      localStorage.setItem(CLEF_GOUTS, JSON.stringify({ ...premier, maisons, force, duree, soiree } satisfies Gouts));
    } catch {
      /* navigation privée : tant pis pour la mémoire */
    }
    effacerLocal();
    const places = placer(combinaisonsDeDeparts(carte)[maisons as 2 | 3 | 4 | 5], de, depart);
    const setup = preparer({ tous: [...elus, choix, ...rivaux], joueurs, carte, soiree, duree, force, places });
    regie().patienter('On déplie la carte du Forez…');
    setTimeout(() => {
      void demarrerPartie(setup)
        .then(() => {
          if (PUBLIQUE) mesurer('partie-lancee', 'soiree');
          navigate({ name: 'partie' });
        })
        .catch(() => {
          setParti(false);
          regie().patienter(null);
          poserNotice('La carte est restée coincée dans son étui. Réessayez.');
        });
    }, 40);
  };
  const noms = rivaux.map((r) => HEROES[r.hero]?.name ?? '');
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
  const resume = [noms.length ? null : `${joueurs} cousins, un seul écran`, noms.length ? FORCES.find((f) => f.id === force)!.nom : null, soiree ? 'une soirée' : `grande guerre ${DUREES.find((d) => d.id === duree)!.nom.toLowerCase()}`, estUnEssai(carte) ? 'nouvelle carte à l’essai' : null].filter(Boolean).join(' · ');
  if (format)
    return (
      <Page titre="Quelle partie ?" retour={() => navigate({ name: joueurs > 1 ? 'en-ligne' : 'accueil' })}>
        <ChoixFormat soiree={soiree} choisir={(s) => { setSoiree(s); if (s && depart && !departsDe(CARTE_DE_SOIREE).includes(depart)) setDepart(null); setFormat(false); }} />
      </Page>
    );
  return (
    <Page
      titre={joueurs > 1 ? `Joueur ${elus.length + 1}, qui êtes-vous ?` : 'Qui êtes-vous ?'}
      retour={() => (elus.length ? (setChoix(elus.at(-1)!), setElus(elus.slice(0, -1))) : !GRANDE_GUERRE ? navigate({ name: joueurs > 1 ? 'en-ligne' : 'accueil' }) : joueurs <= PLACES_D_UNE_SOIREE ? setFormat(true) : navigate({ name: 'en-ligne' }))}
      pied={
        <>
          <button type="button" className="btn resume" id="reglages" onClick={() => { sonner('clic'); setReglages(true); }}>
            <Icon name="engrenage" size={22} />
            <span>{liste ? <>Contre l’ordinateur<span className="au-large"> : {liste}</span> · </> : null}{resume}</span>
          </button>
          <Bouton id="lancer-partie" genre="or" taille="grand" icone="banniere" inactif={parti} son="clic_lourd" onClick={suivant}>
            {parti ? 'On attelle…' : dernier ? 'En route !' : 'Au suivant'}
          </Bouton>
        </>
      }
    >
      <ChoixCousin hero={choix.hero} faction={choix.faction} pris={pris} choisir={(hero, faction) => setChoix({ hero, faction })} valider={suivant} />
      {reglages ? (
        <Fenetre titre="Réglages de la partie" onFermer={() => setReglages(false)} large={880} pied={<Bouton genre="or" onClick={() => setReglages(false)}>C’est bon</Bouton>}>
          <div className="section">
            <h3>Combien de maisons</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[2, 3, 4, 5].filter((n) => n >= joueurs && (!soiree || n <= PLACES_D_UNE_SOIREE)).map((n) => <Bouton key={n} taille="mini" genre={maisons === n ? 'or' : ''} onClick={() => setMaisons(n)}>{n} maisons</Bouton>)}
            </div>
            {rivaux.length ? (
              <div className="rivaux">
                <b>L’ordinateur jouera</b>
                {rivaux.map((r) => <span key={r.hero}><img src={imgHeros(r.hero)} alt="" />{HEROES[r.hero]?.name}</span>)}
                <Bouton taille="mini" genre="nu" onClick={() => setDe(graine())}>D’autres rivaux</Bouton>
              </div>
            ) : null}
          </div>
          {rivaux.length ? (
            <div className="section">
              <h3>Leur caractère</h3>
              <div className="choix" role="radiogroup" style={{ '--m': '185px' } as never}>
                {FORCES.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={force === f.id} className="tuile carton" onClick={() => { sonner('clic'); setForce(f.id); }}>
                    <h3>{f.nom}</h3>
                    <div className="petit doux">{(soiree && f.soiree) || f.texte}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {soiree ? null : <div className="section">
            <h3>La durée</h3>
            <div className="choix" role="radiogroup" style={{ '--m': '160px' } as never}>
              {DUREES.map((d) => (
                <button key={d.id} type="button" role="radio" aria-checked={duree === d.id} className="tuile carton" onClick={() => { sonner('clic'); setDuree(d.id); }}>
                  <h3>{d.nom}</h3>
                  <div className="petit doux">{d.texte}</div>
                </button>
              ))}
            </div>
          </div>}
          <div className="section">
            <h3>{joueurs > 1 ? 'Le départ du premier joueur' : 'Votre départ'}</h3>
            <ChoixDepart carte={carte} start={depart} choisir={setDepart} hasard />
          </div>
          <div className="section" style={{ marginBottom: 0 }}>
            <h3>Autour de cet écran</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[1, 2, 3, 4, 5].filter((n) => GRANDE_GUERRE || n <= PLACES_D_UNE_SOIREE).map((n) => <Bouton key={n} taille="mini" genre={joueurs === n ? 'or' : ''} onClick={() => { setJoueurs(n); setElus([]); if (n > PLACES_D_UNE_SOIREE) setSoiree(false); if (maisons < n) setMaisons(Math.max(2, n)); }}>{n === 1 ? 'Moi seul' : `${n} joueurs`}</Bouton>)}
            </div>
          </div>
        </Fenetre>
      ) : null}
    </Page>
  );
}

/* ───────────────── Parties gardées ───────────────── */

export function PartiesGardees(): ReactElement {
  const [l, setL] = useState<SaveSlot[] | null | undefined>(undefined);
  const [travail, setTravail] = useState<string | null>(null);
  const relire = (): void => void listerEmplacements().then(setL);
  useEffect(relire, []);
  const ouvrir = (id: string): void => {
    setTravail(id);
    void (async () => {
      try {
        await ouvrirArchive(id);
      } catch (e) {
        poserNotice(e instanceof Error ? e.message : 'Cette partie n’a pas pu être ouverte.');
      } finally {
        setTravail(null);
      }
    })();
  };
  return (
    <Page titre="Parties gardées">
      {partieReprenable() ? (
        <div className="tuile" style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
          <Icon name="sablier" size={40} />
          <div style={{ flex: 1 }}>
            <h3 className="ton-or">La partie en cours sur cet appareil</h3>
            <div className="petit doux">Gardée à chaque tour.</div>
          </div>
          <Bouton genre="or" onClick={() => void reprendreSurAppareil()}>Reprendre</Bouton>
        </div>
      ) : null}
      {l === undefined ? <p className="doux">On fouille les archives…</p> : l === null ? <p className="doux">Les archives du serveur sont hors d’atteinte. La partie de cet appareil, elle, est en sûreté.</p> : l.length === 0 ? <p className="conte">Aucune archive. L’Histoire commence donc par vous.</p> : (
        l.map((s) => (
          <div key={s.id} className="tuile" style={{ padding: 14, display: 'flex', gap: 14, alignItems: 'center', marginBottom: 9, flexWrap: 'wrap' }}>
            <Icon name="parchemin" size={34} />
            <div style={{ flex: 1, minWidth: 180 }}>
              <div className="ton-or">{s.name}</div>
              <div className="petit doux">{resumeEmplacement(s)}</div>
            </div>
            <Bouton taille="mini" genre="or" inactif={travail !== null} onClick={() => ouvrir(s.id)}>{travail === s.id ? 'On ouvre…' : 'Ouvrir'}</Bouton>
            <Bouton taille="mini" genre="nu" inactif={travail !== null} onClick={() => { void supprimerEmplacement(s.id).then(relire).catch((e: unknown) => poserNotice(e instanceof Error ? e.message : 'Suppression refusée.')); }}>Supprimer</Bouton>
          </div>
        ))
      )}
    </Page>
  );
}

/* ───────────────── Options ───────────────── */

const FINESSES: readonly { id: Finesse; nom: string; texte: string }[] = [
  { id: 'auto', nom: 'Automatique', texte: 'Le jeu regarde votre machine et choisit.' },
  { id: 'eco', nom: 'Légère', texte: 'Pour les vieux ordinateurs et les petites batteries.' },
  { id: 'moyen', nom: 'Moyenne', texte: 'La plupart des téléphones, portables sans carte dédiée.' },
  { id: 'haut', nom: 'Haute', texte: 'Les iPhone récents, ou une carte graphique correcte.' },
  { id: 'ultra', nom: 'Somptueuse', texte: 'Pour faire chauffer la pièce en hiver.' },
];

const DEFENSES: { id: GameSettings['defense']; nom: string; texte: string }[] = [
  { id: 'toujours', nom: 'Toujours', texte: 'La moindre escarmouche. On vous dérange pour trois lances.' },
  { id: 'compte', nom: 'Les batailles qui comptent', texte: 'Vos cités, votre premier capitaine, les belles troupes. Trois fois par jour au plus.' },
  { id: 'jamais', nom: 'Jamais', texte: 'Vos capitaines se débrouillent et vous le racontent au matin.' },
];

export function Options(): ReactElement {
  const [r, setR] = useState<GameSettings>(loadSettings);
  const [relancer, setRelancer] = useState(false);
  const poser = (p: Partial<GameSettings>): void => {
    const n = { ...r, ...p };
    setR(n);
    saveSettings(n);
    applySettings(n);
    appliquerVolumes({ musique: n.musique, effets: n.effets, ambiance: n.ambiance });
    if (p.qualite && p.qualite !== r.qualite) {
      choisirQualite(p.qualite === 'auto' ? null : p.qualite);
      setRelancer(true);
    }
  };
  const Volume = (k: 'musique' | 'effets' | 'ambiance', nom: string): ReactElement => (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 44px', alignItems: 'center', gap: 12 }}>
      <span>{nom}</span>
      <Curseur nom={nom} min={0} max={100} valeur={r[k]} onChange={(v) => poser({ [k]: v })} />
      <span className="nb doux">{r[k]}</span>
    </div>
  );
  return (
    <Page titre="Options">
      <MonNom avant="Vous jouez sous le nom de" />
      <div className="section">
        <h3>Le son</h3>
        {Volume('musique', 'Musique')}
        {Volume('effets', 'Effets')}
        {Volume('ambiance', 'Ambiance')}
      </div>
      <div className="section">
        <h3>La beauté des images</h3>
        <div className="choix" role="radiogroup">
          {FINESSES.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={r.qualite === f.id} className="tuile carton" onClick={() => { sonner('clic'); poser({ qualite: f.id }); }}>
              <h3>{f.nom}</h3>
              <div className="petit doux">{f.texte}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="section">
        <h3>Défendre moi-même</h3>
        <p className="petit doux" style={{ marginBottom: 10 }}>Quand l’ordinateur attaque pendant son tour, dans une partie sur cet appareil. En ligne, vous défendez toujours vous-même contre un cousin ; contre l’ordinateur, vos capitaines s’en chargent seuls.</p>
        <div className="choix" role="radiogroup" aria-label="Défendre moi-même">
          {DEFENSES.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={r.defense === d.id} className="tuile carton" onClick={() => { sonner('clic'); poser({ defense: d.id }); }}>
              <h3>{d.nom}</h3>
              <div className="petit doux">{d.texte}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="section">
        <h3>Le confort</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 54px', alignItems: 'center', gap: 12 }}>
          <span>Taille du texte</span>
          <Curseur nom="Taille du texte" min={85} max={140} valeur={r.echelleTexte} onChange={(v) => poser({ echelleTexte: v })} />
          <span className="nb doux">{r.echelleTexte} %</span>
        </div>
        <Interrupteur oui={r.contrasteRenforce} onChange={(v) => poser({ contrasteRenforce: v })}>Contraste renforcé</Interrupteur>
        <Interrupteur oui={r.animations === 'reduites'} onChange={(v) => poser({ animations: v ? 'reduites' : 'auto' })}>Réduire les animations de l’interface</Interrupteur>
        <Interrupteur oui={r.grandsPlans && !motionDisabled(r)} onChange={(v) => poser({ grandsPlans: v, ...(v && motionDisabled(r) ? { animations: 'completes' } : {}) })}>En bataille, la caméra s’approche des grands coups</Interrupteur>
        <Interrupteur oui={localStorage.getItem('auvergne.guide.v1') !== 'non'} onChange={(v) => { localStorage.setItem('auvergne.guide.v1', v ? 'oui' : 'non'); setR({ ...r }); }}>Conseils d’Agathe pendant la partie</Interrupteur>
      </div>
      {relancer ? (
        <Fenetre titre="Changer de lunettes" large={430} onFermer={() => setRelancer(false)} pied={<><Bouton onClick={() => setRelancer(false)}>Plus tard</Bouton><Bouton genre="or" onClick={() => location.reload()}>Relancer maintenant</Bouton></>}>
          <p>La nouvelle finesse d’image s’applique au prochain chargement. Votre partie est gardée.</p>
        </Fenetre>
      ) : null}
    </Page>
  );
}

