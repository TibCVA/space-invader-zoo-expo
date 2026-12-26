/** Les écrans hors partie : accueil, nouvelle partie, parties gardées, options. */
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { CONTENT_VERSION, HEROES } from '@auvergne/content';
import type { FactionId, GameSetup, PlayerId } from '@auvergne/engine';
import { MAP_VERSION, START_SETS } from '@auvergne/map';
import { deserializeState, type SaveSlot } from '@auvergne/protocol';
import { appliquerVolumes, demarrerTheme } from '../landing/audio-bridge.js';
import { applySettings, loadSettings, saveSettings, type Finesse, type GameSettings } from '../landing/settings.js';
import { lireEtat, mesPartiesSilencieuses } from '../online/api.js';
import { installerPartieEnLigne } from '../online/partie.js';
import { choisirQualite } from '../rendu/qualite.js';
import { navigate } from '../router.js';
import { chargerEmplacement, effacerLocal, listerEmplacements, partieReprenable, reprendreLocal, resumeEmplacement, supprimerEmplacement } from '../state/persistence.js';
import { chargerPartie, demarrerPartie, getState, poserNotice } from '../state/store.js';
import { Bouton, couleurDe, Curseur, Fenetre, Icon, imgHeros, Interrupteur, sonner } from '../ui/bases.js';
import { autreFaction, ChoixMaison, herosLibre, type Maison } from './maison.js';
import { regie } from './regie.js';

export function Page({ titre, children, pied, retour }: { titre: string; children: ReactNode; pied?: ReactNode; retour?: () => void }): ReactElement {
  return (
    <div className="page">
      <header>
        <Bouton genre="nu" onClick={retour ?? (() => (getState().game ? navigate({ name: 'partie' }) : navigate({ name: 'accueil' })))}>
          <span style={{ display: 'inline-flex', rotate: '180deg' }}>
            <Icon name="chevron" size={20} />
          </span>
          Retour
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

/** Partie en ligne ouverte dans cet onglet : c'est elle qu'on retrouve en rechargeant. */
export const CLEF_COURANTE = 'auvergne.partie.courante';

/** Retrouve la partie en cours : celle de l'onglet, sinon celle du serveur, sinon celle de l'appareil. */
export async function reprendre(): Promise<boolean> {
  const { game } = getState();
  if (game && game.phase !== 'termine') {
    navigate({ name: 'partie' });
    return true;
  }
  const code = sessionStorage.getItem(CLEF_COURANTE);
  if (code) {
    const charge = await lireEtat(code).catch(() => null);
    if (charge) {
      await installerPartieEnLigne(charge);
      navigate({ name: 'partie' });
      return true;
    }
  }
  const r = reprendreLocal();
  if (!r) return false;
  const { buildWorld } = await import('@auvergne/map');
  const humain = r.setup.players.find((p) => p.kind === 'humain' && p.id === r.state.activePlayer) ?? r.setup.players.find((p) => p.kind === 'humain');
  chargerPartie({ state: r.state, world: buildWorld(r.setup.seed), setup: r.setup, slot: r.slot, commands: r.commands, ...(humain ? { localPlayer: humain.id } : {}) });
  navigate({ name: 'partie' });
  return true;
}

export function Accueil(): ReactElement {
  const [enAttente, setAttente] = useState(0);
  const peut = partieReprenable() || Boolean(getState().game);
  const pensee = useMemo(() => PENSEES[Math.floor(Math.random() * PENSEES.length)]!, []);
  useEffect(() => {
    demarrerTheme('accueil');
    const c = new AbortController();
    void mesPartiesSilencieuses(c.signal).then((m) => setAttente(m?.monTour ?? 0));
    return () => c.abort();
  }, []);
  return (
    <main className="accueil">
      <div className="enseigne">
        <h1>
          Heroes of Might and Magic
          <small>Auvergne Edition</small>
        </h1>
        <p className="conte" style={{ marginTop: 12 }}>« {pensee} »</p>
        <nav className="menu">
          {peut ? <Bouton id="reprendre" genre="or" taille="grand" icone="epee" onClick={() => { regie().patienter('On retrouve votre place…'); void reprendre().then((ok) => { if (ok) return; regie().patienter(null); poserNotice('Cette partie n’a pas pu être relue.'); }); }}>Reprendre</Bouton> : null}
          <Bouton id="nouvelle-partie" genre={peut ? '' : 'or'} taille="grand" icone="banniere" onClick={() => navigate({ name: 'nouvelle-partie' })}>Nouvelle partie</Bouton>
          <Bouton id="en-ligne" taille="grand" icone="cloche" onClick={() => navigate({ name: 'en-ligne' })}>
            Avec les cousins
            {enAttente ? <small className="puce bon">à vous !</small> : null}
          </Bouton>
          <Bouton icone="livre" onClick={() => navigate({ name: 'codex' })}>Codex du Forez</Bouton>
          <Bouton icone="coffre" onClick={() => navigate({ name: 'charger' })}>Parties gardées</Bouton>
          <Bouton icone="engrenage" onClick={() => navigate({ name: 'options' })}>Options</Bouton>
        </nav>
      </div>
    </main>
  );
}

/* ───────────────── Nouvelle partie ───────────────── */

type Force = 'prudent' | 'equilibre' | 'agressif' | 'expert';
const FORCES: readonly { id: Force; nom: string; texte: string }[] = [
  { id: 'prudent', nom: 'Promenade', texte: 'Des voisins qui réfléchissent longtemps. Idéal pour découvrir.' },
  { id: 'equilibre', nom: 'Chevalier', texte: 'Des adversaires sérieux, qui vous laissent vos chances.' },
  { id: 'agressif', nom: 'Baron', texte: 'Ils sortent tôt, frappent fort et ne s’excusent pas.' },
  { id: 'expert', nom: 'Comte', texte: 'Chaque erreur se paie. Chaque réussite aussi, mais mieux.' },
];
const DUREES: readonly { id: GameSetup['duration']; nom: string; texte: string }[] = [
  { id: 'eclair', nom: 'Éclair', texte: '12 semaines. Une soirée, si personne ne parle.' },
  { id: 'standard', nom: 'Standard', texte: '26 semaines. Le bon rythme.' },
  { id: 'saga', nom: 'Saga', texte: '52 semaines. Prévenez vos proches.' },
];
const NOMS = ['Maison de Granit', 'Maison des Bois Noirs', 'Bannière de Cervières', 'Bannière de Noirétable', 'Bannière de La Renaudie'];
const IDS: readonly PlayerId[] = ['P1', 'P2', 'P3', 'P4', 'P5'];

export function graine(): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0]! % 1_000_000_000;
}

interface Siege extends Maison {
  humain: boolean;
}
function dresser(n: number, avant: readonly Siege[]): Siege[] {
  const places = START_SETS[n as 2 | 3 | 4 | 5][0]!;
  const out: Siege[] = [];
  for (let i = 0; i < n; i++) {
    const v = avant[i];
    const faction: FactionId = v?.faction ?? (i % 2 ? 'ermitage' : 'granit');
    const pris = out.map((s) => s.hero);
    out.push({ nom: v?.nom ?? NOMS[i]!, faction, hero: v && !pris.includes(v.hero) ? v.hero : herosLibre(faction, pris), start: places[i]!, humain: v?.humain ?? i === 0 });
  }
  return out;
}

export function NouvellePartie(): ReactElement {
  const [sieges, setSieges] = useState<Siege[]>(() => dresser(2, []));
  const [actif, setActif] = useState(0);
  const [force, setForce] = useState<Force>('equilibre');
  const [duree, setDuree] = useState<GameSetup['duration']>('standard');
  const [parti, setParti] = useState(false);
  const s = sieges[actif] ?? sieges[0]!;
  const changer = (i: number, p: Partial<Siege>): void =>
    setSieges((l) =>
      l.map((x, k) => {
        if (k === i) return { ...x, ...p };
        /* une place, un seul occupant : on échange */
        return p.start && x.start === p.start ? { ...x, start: l[i]!.start } : x;
      }),
    );
  const humains = sieges.filter((x) => x.humain).length;
  const lancer = (): void => {
    if (parti) return;
    setParti(true);
    effacerLocal();
    sessionStorage.removeItem(CLEF_COURANTE);
    const setup: GameSetup = {
      seed: graine(),
      mapVersion: MAP_VERSION,
      contentVersion: CONTENT_VERSION,
      duration: duree,
      victory: 'derniere_banniere',
      players: sieges.map((x, i) => ({ id: IDS[i]!, name: x.nom.trim() || NOMS[i]!, faction: x.faction, kind: x.humain ? 'humain' : 'ia', ...(x.humain ? {} : { aiProfile: force }), start: x.start, hero: x.hero })),
    };
    regie().patienter('On déplie la carte du Forez…');
    setTimeout(() => {
      void demarrerPartie(setup)
        .then(() => navigate({ name: 'partie' }))
        .catch(() => {
          setParti(false);
          regie().patienter(null);
          poserNotice('La carte est restée coincée dans son étui. Réessayez.');
        });
    }, 40);
  };
  return (
    <Page
      titre="Nouvelle partie"
      retour={() => navigate({ name: 'accueil' })}
      pied={
        <>
          <span className="petit doux" style={{ marginRight: 'auto' }}>
            {humains > 1 ? `${humains} joueurs sur cet écran, chacun son tour.` : 'Vous contre l’ordinateur.'}
          </span>
          <Bouton id="lancer-partie" genre="or" taille="grand" icone="banniere" inactif={parti || humains === 0} son="clic_lourd" onClick={lancer}>
            {parti ? 'On attelle…' : 'En route !'}
          </Bouton>
        </>
      }
    >
      <div className="duo">
        <div>
          {humains > 1 ? (
            <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
              {sieges.map((x, i) => x.humain ? <Bouton key={i} taille="mini" genre={i === actif ? 'or' : ''} onClick={() => setActif(i)}>Joueur {i + 1}</Bouton> : null)}
            </div>
          ) : null}
          <ChoixMaison m={s} rang={actif + 1} herosPris={sieges.filter((_, k) => k !== actif).filter((x) => x.humain).map((x) => x.hero)} departsPris={[]} changer={(p) => { changer(actif, p); if (p.hero) setSieges((l) => l.map((x, k) => (k !== actif && x.hero === p.hero ? { ...x, hero: herosLibre(x.faction, [...l.filter((_, q) => q !== k).map((q) => q.hero), p.hero!]) } : x))); }} />
        </div>
        <div>
          <div className="section">
            <h3>Les adversaires</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              {[2, 3, 4, 5].map((n) => (
                <Bouton key={n} taille="mini" genre={sieges.length === n ? 'or' : ''} onClick={() => { setSieges((l) => dresser(n, l)); setActif(0); }}>
                  {n} maisons
                </Bouton>
              ))}
            </div>
            {sieges.map((x, i) =>
              i === 0 ? null : (
                <div key={i} className="tuile" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, marginBottom: 7 }}>
                  <img src={imgHeros(x.hero)} alt="" style={{ width: 48, height: 56, objectFit: 'cover', objectPosition: '50% 10%', borderRadius: 6, border: `2px solid ${couleurDe(IDS[i])}` }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ton-or" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.nom}</div>
                    <div className="petit doux">{HEROES[x.hero]?.name}</div>
                  </div>
                  <button type="button" className="btn mini" onClick={() => { sonner('clic'); changer(i, { faction: autreFaction(x.faction), hero: herosLibre(autreFaction(x.faction), sieges.filter((_, k) => k !== i).map((q) => q.hero)) }); }}>
                    {x.faction === 'granit' ? 'Granit' : 'Ermitage'}
                  </button>
                  <button type="button" className={`btn mini${x.humain ? ' or' : ''}`} aria-pressed={x.humain} onClick={() => { sonner('clic'); changer(i, { humain: !x.humain }); setActif(0); }}>
                    {x.humain ? 'Humain' : 'Ordinateur'}
                  </button>
                </div>
              ),
            )}
          </div>
          <div className="section">
            <h3>Leur caractère</h3>
            <div className="choix" role="radiogroup" style={{ '--m': '170px' } as never}>
              {FORCES.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={force === f.id} className="tuile carton" onClick={() => { sonner('clic'); setForce(f.id); }}>
                  <h3>{f.nom}</h3>
                  <div className="petit doux">{f.texte}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="section">
            <h3>La durée</h3>
            <div className="choix" role="radiogroup" style={{ '--m': '130px' } as never}>
              {DUREES.map((d) => (
                <button key={d.id} type="button" role="radio" aria-checked={duree === d.id} className="tuile carton" onClick={() => { sonner('clic'); setDuree(d.id); }}>
                  <h3>{d.nom}</h3>
                  <div className="petit doux">{d.texte}</div>
                </button>
              ))}
            </div>
          </div>
          <p className="conte">Pour gagner : prenez toutes les cités adverses. Une maison sans cité a sept jours pour en reprendre une. Après, on range sa chaise.</p>
        </div>
      </div>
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
        const s = await chargerEmplacement(id);
        const { buildWorld } = await import('@auvergne/map');
        const h = s.setup.players.find((p) => p.kind === 'humain');
        chargerPartie({ state: deserializeState(s.state), world: buildWorld(s.setup.seed), setup: s.setup, slot: s.slot, commands: s.commands, ...(h ? { localPlayer: h.id } : {}) });
        navigate({ name: 'partie' });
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
          <Bouton genre="or" onClick={() => void reprendre()}>Reprendre</Bouton>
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
  { id: 'moyen', nom: 'Moyenne', texte: 'Téléphones récents, portables sans carte dédiée.' },
  { id: 'haut', nom: 'Haute', texte: 'Une carte graphique correcte suffit.' },
  { id: 'ultra', nom: 'Somptueuse', texte: 'Pour faire chauffer la pièce en hiver.' },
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
        <h3>Le confort</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 54px', alignItems: 'center', gap: 12 }}>
          <span>Taille du texte</span>
          <Curseur nom="Taille du texte" min={85} max={140} valeur={r.echelleTexte} onChange={(v) => poser({ echelleTexte: v })} />
          <span className="nb doux">{r.echelleTexte} %</span>
        </div>
        <Interrupteur oui={r.contrasteRenforce} onChange={(v) => poser({ contrasteRenforce: v })}>Contraste renforcé</Interrupteur>
        <Interrupteur oui={r.animations === 'reduites'} onChange={(v) => poser({ animations: v ? 'reduites' : 'auto' })}>Réduire les animations de l’interface</Interrupteur>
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

