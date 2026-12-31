/** L'adresse choisit l'écran ; la régie s'occupe du reste. */
import { Component, useEffect, useRef, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { EcranAventure } from './jeu/aventure.js';
import { Codex } from './jeu/codex.js';
import { Regles } from './jeu/regles.js';
import { BilanDeBataille, EcranCombat, Prelude } from './jeu/combat.js';
import { EcranCite } from './jeu/cite.js';
import { Didacticiel, LeconAuCombat } from './jeu/didacticiel.js';
import { Annonces, Avis, Chargement, FinDePartie, Passation } from './jeu/ecrans.js';
import { EnLigne, Salon } from './jeu/enligne.js';
import { Guide } from './jeu/guide.js';
import { Accueil, jouer, NouvellePartie, Options, PartiesGardees, reprendre } from './jeu/menus.js';
import { regie } from './jeu/regie.js';
import { GrandeScene } from './jeu/scenes.js';
import { Presentations } from './jeu/rivaux.js';
import { FinDuSiege, LeconDeMimi } from './jeu/siege.js';
import { Rupture, SuiviEnLigne } from './jeu/suivi.js';
import { MotDuRetour } from './jeu/tablee.js';
import { abonnerRappels, partiesEnAttente, titreDocument } from './online/rappels.js';
import { navigate, useRoute } from './router.js';
import { useApp } from './state/store.js';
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

function Ecrans(): ReactElement {
  const r = useRoute();
  const jeu = useApp((s) => s.game !== null);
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
  }, [r, jeu, monde, enPartie]);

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
      {r.name === 'accueil' || r.name === 'introuvable' ? <Accueil /> : null}
      {r.name === 'nouvelle-partie' ? <NouvellePartie /> : null}
      {r.name === 'charger' ? <PartiesGardees /> : null}
      {r.name === 'options' ? <Options /> : null}
      {r.name === 'codex' ? <Codex /> : null}
      {r.name === 'regles' ? <Regles /> : null}
      {r.name === 'en-ligne' ? <EnLigne /> : null}
      {r.name === 'en-ligne-partie' ? <Salon code={r.code} /> : null}
      <SuiviEnLigne />
      <Chargement />
      <Rupture />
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
