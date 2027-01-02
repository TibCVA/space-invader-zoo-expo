/** L'adresse choisit l'écran ; la régie s'occupe du reste. */
import { Component, useEffect, useRef, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { EcranAventure } from './jeu/aventure.js';
import { Codex } from './jeu/codex.js';
import { Regles } from './jeu/regles.js';
import { BilanDeBataille, EcranCombat, Prelude } from './jeu/combat.js';
import { PageClassement } from './jeu/classement.js';
import { EcranCite } from './jeu/cite.js';
import { Didacticiel, LeconAuCombat } from './jeu/didacticiel.js';
import { Annonces, Avis, Chargement, FinDePartie, Passation } from './jeu/ecrans.js';
import { EnLigne, Salon } from './jeu/enligne.js';
import { Guide } from './jeu/guide.js';
import { QuiJoue } from './jeu/joueur.js';
import { Accueil, jouer, NouvellePartie, Options, PartiesGardees, reprendre } from './jeu/menus.js';
import { regie } from './jeu/regie.js';
import { GrandeScene } from './jeu/scenes.js';
import { Presentations } from './jeu/rivaux.js';
import { FinDuSiege, LeconDeMimi } from './jeu/siege.js';
import { Rupture, SuiviEnLigne } from './jeu/suivi.js';
import { MotDuRetour } from './jeu/tablee.js';
import { AccueilPublic } from './edition/accueil.js';
import { PUBLIQUE } from './edition/index.js';
import { joueurs, passer, reconnaitre } from './online/joueur.js';
import { abonnerRappels, partiesEnAttente, titreDocument } from './online/rappels.js';
import { navigate, useRoute, type Route } from './router.js';
import { poserNotice, useApp } from './state/store.js';
import { Bouton, cacherBulle, HoteDeBulle } from './ui/bases.js';
import { utiliser } from './ui/magasin.js';

export function App({ panne }: { panne: string | null }): ReactElement {
  if (panne) return <Panne texte="Votre navigateur n’a pas pu ouvrir la 3D (WebGL 2). Mettez-le à jour, ou activez l’accélération graphique dans ses réglages." />;
  return (
    <Garde>
      <Ecrans />
    </Garde>
  );
}

const TITRE = document.title;
const ACCUEIL: Route = { name: 'accueil' };
/** On dit son nom et son pays avant de jouer, pas avant de regarder. */
const A_TABLE: readonly Route['name'][] = ['en-ligne', 'en-ligne-partie'];
const POUR_JOUER: readonly Route['name'][] = [...A_TABLE, 'nouvelle-partie', 'partie', 'partie-cite', 'charger', ...(PUBLIQUE ? [] : ['siege' as const])];

/** Sans nom, retour au menu ; et l'invitation d'un cousin ne se perd pas pour autant. */
function renoncer(r: Route): void {
  navigate(ACCUEIL);
  if (r.name === 'en-ligne-partie') poserNotice(`La table ${r.code} vous attend toujours : rouvrez le lien reçu, ou tapez ce code dans « Avec les cousins ».`);
}

function Ecrans(): ReactElement {
  const demandee = useRoute();
  const jeu = useApp((s) => s.game !== null);
  const nomme = utiliser(joueurs, (e) => e.joueur !== null);
  const sansNom = utiliser(joueurs, (e) => e.sansNom);
  const cherche = utiliser(joueurs, (e) => e.cherche);
  const demande = utiliser(joueurs, (e) => e.demande);
  const aTable = A_TABLE.includes(demandee.name);
  const connu = nomme || (sansNom && !aTable);
  useEffect(() => void reconnaitre(), []);
  /* l'adresse ne bouge pas : sitôt le nom donné, le lien reçu d'un cousin reprend son chemin. Une partie ouverte n'est jamais interrompue */
  const aNommer = !connu && !jeu && POUR_JOUER.includes(demandee.name);
  /* le temps de savoir si le serveur nous connaît : le menu reste là s'il y était, sinon rien n'apparaît pour disparaître aussitôt */
  const attend = cherche && !connu && (aNommer || demande !== null);
  const menuVu = useRef(false);
  if (demandee.name === 'accueil') menuVu.current = true;
  const muet = attend && !menuVu.current;
  /* partir ailleurs, c'est renoncer à ce que l'on allait faire */
  useEffect(() => joueurs.poser({ demande: null }), [demandee.name]);
  const r = aNommer ? ACCUEIL : demandee;
  const monde = useApp((s) => s.world);
  const enLigne = useApp((s) => s.enLigne);
  const decor = utiliser(regie().etat, (e) => e.decor);
  const lieu = utiliser(regie().etat, (e) => e.lieu);
  const enPartie = r.name.startsWith('partie');
  const siege = r.name === 'siege';
  const repris = useRef(false);
  const attentes = useSyncExternalStore(abonnerRappels, partiesEnAttente);
  useEffect(() => void (document.title = titreDocument(TITRE, attentes)), [attentes]);

  useEffect(() => {
    if (muet) return;
    cacherBulle();
    /* qui choisit son cousin, ou rouvre une partie, va voir la carte : elle se met en route tout de suite */
    if (r.name === 'nouvelle-partie' || (enPartie && !jeu)) regie().devancer();
    if (!enPartie) {
      repris.current = false;
      if (lieu === 'menu' && r.name !== 'siege') void regie().accueillir();
      return;
    }
    if (!jeu) {
      /* page rechargée en pleine partie : on la retrouve là où elle était */
      if (!repris.current) {
        repris.current = true;
        void reprendre().then((ok) => {
          if (!ok) navigate({ name: 'accueil' }, true);
        });
      }
      return;
    }
    void (async () => {
      await regie().entrer();
      await regie().suivreRoute();
    })();
  }, [r, jeu, monde, enPartie, muet]);

  useEffect(() => {
    if (!siege) return;
    void regie().ouvrirLeSiege();
    return () => regie().quitterLeSiege();
  }, [siege]);

  return (
    <>
      {!enPartie && !decor && lieu === 'menu' ? <div className="toile" /> : null}
      {enPartie && jeu ? (
        <>
          <EcranAventure />
          <EcranCite />
          <EcranCombat />
          <LeconAuCombat />
          <Prelude />
          <BilanDeBataille />
          <Guide />
          <Didacticiel nouvellePartie={() => jouer(1)} />
          <Presentations />
          <FinDePartie />
          <GrandeScene />
          <Passation />
          {enLigne ? <MotDuRetour code={enLigne} /> : null}
        </>
      ) : null}
      {siege && jeu ? (
        <>
          <EcranCombat />
          <LeconDeMimi />
          <FinDuSiege />
        </>
      ) : null}
      {enPartie ? <Annonces /> : null}
      {(r.name === 'accueil' || r.name === 'introuvable') && !muet ? PUBLIQUE ? <AccueilPublic /> : <Accueil /> : null}
      {r.name === 'nouvelle-partie' ? <NouvellePartie /> : null}
      {r.name === 'charger' ? <PartiesGardees /> : null}
      {r.name === 'options' ? <Options /> : null}
      {r.name === 'codex' ? <Codex /> : null}
      {r.name === 'regles' ? <Regles /> : null}
      {r.name === 'en-ligne' ? <EnLigne /> : null}
      {r.name === 'en-ligne-partie' ? <Salon code={r.code} /> : null}
      {r.name === 'classement' ? <PageClassement /> : null}
      <SuiviEnLigne />
      <Chargement />
      <Rupture />
      {attend ? <div className="voile un-instant" role="status"><p className="conte">On cherche votre nom dans le registre…</p></div> : null}
      {!attend && (aNommer || demande) ? <QuiJoue fermer={() => (aNommer ? renoncer(demandee) : joueurs.poser({ demande: null }))} suite={() => undefined} {...(PUBLIQUE && !aTable ? { passer } : {})} /> : null}
      <Avis />
      <HoteDeBulle />
    </>
  );
}

function Panne({ texte }: { texte: string }): ReactElement {
  return (
    <div className="chargement" style={{ background: '#0a0e14' }}>
      <div style={{ padding: 24, maxWidth: 520 }}>
        <h2 style={{ color: '#ffe3a0', marginBottom: 12 }}>Le Forez est resté dans le brouillard</h2>
        <p style={{ marginBottom: 18 }}>{texte}</p>
        <Bouton genre="or" onClick={() => location.reload()}>Recharger</Bouton>
      </div>
    </div>
  );
}

class Garde extends Component<{ children: ReactNode }, { e: string | null }> {
  override state = { e: null as string | null };
  static getDerivedStateFromError(e: unknown): { e: string } {
    return { e: e instanceof Error ? e.message : String(e) };
  }
  override render(): ReactNode {
    return this.state.e ? <Panne texte={`Un imprévu a interrompu l’affichage. Votre partie est gardée : rechargez la page. (${this.state.e})`} /> : this.props.children;
  }
}
