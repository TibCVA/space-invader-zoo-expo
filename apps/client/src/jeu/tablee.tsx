/**
 * La table : qui joue, qui on attend, et ce qu'on peut y faire. Inviter,
 * prévenir, passer un tour avec l'accord de l'absent, confier sa bannière,
 * partir, revenir. Les mêmes gestes au salon et en pleine partie.
 */
import { useState, type ReactElement, type ReactNode } from 'react';
import { HEROES } from '@auvergne/content';
import type { PartySalonPayload, PartySeatNotice, PartySeatPublic } from '@auvergne/protocol';
import { abandonner, confier, copierDansPressePapier, jetonDe, lienDePartage, lienPrive, passer, prendre, reprendreMain, vu } from '../online/api.js';
import { dire } from '../online/partie.js';
import { obtenirSession, useSession, type EtatSession } from '../online/session.js';
import { navigate } from '../router.js';
import { tempsEcoule } from '../screens/format.js';
import { retenirEnLigne } from '../state/persistence.js';
import { getState, quitterPartie } from '../state/store.js';
import { Bouton, couleurDe, Fenetre, Icon, imgHeros } from '../ui/bases.js';
import { nomDepart } from './maison.js';
import { regie } from './regie.js';

/* ───────────────── Les petits outils ───────────────── */

/** Un geste réseau à la fois, la table remise à jour ensuite, et l'erreur en clair. */
export function useGeste(code: string): { travail: boolean; avis: string | null; faire: (f: () => Promise<PartySalonPayload | void>) => Promise<boolean> } {
  const [travail, setTravail] = useState(false);
  const [avis, setAvis] = useState<string | null>(null);
  const faire = async (f: () => Promise<PartySalonPayload | void>): Promise<boolean> => {
    setTravail(true);
    setAvis(null);
    const session = obtenirSession(code);
    try {
      const r = await f();
      if (r) session.adopterSalon(r);
      await session.rafraichir(!r);
      return true;
    } catch (x) {
      setAvis(dire(x));
      /* la table a pu bouger pendant qu'on hésitait : on la relit */
      void session.rafraichir();
      return false;
    } finally {
      setTravail(false);
    }
  };
  return { travail, avis, faire };
}

const CLEF_PRENOM = 'auvergne.prenom';
export function prenomGarde(): string {
  try {
    return localStorage.getItem(CLEF_PRENOM) ?? '';
  } catch {
    return '';
  }
}
export function garderPrenom(p: string): void {
  try {
    localStorage.setItem(CLEF_PRENOM, p.trim());
  } catch {
    /* navigation privée : on le redemandera */
  }
}
/** Deux Paul à la même table, cela s'est vu. Le second sera « Paul bis ». */
export function nomLibre(voulu: string, table: readonly PartySeatPublic[], saufSlot?: string): string {
  const pris = new Set(table.filter((j) => j.slot !== saufSlot && j.kind === 'humain').map((j) => j.nom?.toLocaleLowerCase('fr')));
  let nom = voulu.trim().slice(0, 28);
  for (const suite of [' bis', ' ter', ' quater', ' et encore un']) {
    if (!pris.has(nom.toLocaleLowerCase('fr'))) break;
    nom = voulu.trim().slice(0, 28 - suite.length) + suite;
  }
  return nom;
}

export function Prenom({ valeur, changer, defaut }: { valeur: string; changer: (p: string) => void; defaut: string }): ReactElement {
  return (
    <label className="prenom">
      <span>Votre prénom</span>
      <input id="prenom" className="champ" value={valeur} maxLength={28} placeholder={defaut} autoComplete="given-name" enterKeyHint="done" onChange={(e) => changer(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  );
}

/* ───────────────── Envoyer le lien ───────────────── */

const versWhatsApp = (texte: string): string => `https://wa.me/?text=${encodeURIComponent(texte)}`;
export const messageInvitation = (lien: string): string => `Viens défendre ton honneur dans le Forez ! Touche le lien, choisis ton cousin, et joue. Rien à installer, chacun joue quand il peut.\n${lien}`;
/** La table est complète, ou c'est une revanche : il n'y a plus de cousin à choisir. */
export const messageTableMise = (lien: string): string => `La table est mise dans le Forez, et ta place est gardée. Touche le lien, et on y va !\n${lien}`;
export const messageRappel = (nom: string, depuis: string, lien: string): string => `${nom}, c’est à toi de jouer ! La table t’attend depuis ${depuis}.\n${lien}`;

export function WhatsApp({ texte, children, mini, id }: { texte: string; children: ReactNode; mini?: boolean; id?: string }): ReactElement {
  return (
    <a id={id} className={`btn whatsapp ${mini ? 'mini' : 'grand large'}`} href={versWhatsApp(texte)} target="_blank" rel="noopener noreferrer">
      <Icon name="cloche" size={mini ? 18 : 24} />
      {children}
    </a>
  );
}

export function Inviter({ code, lien, complete }: { code: string; lien: string; complete?: boolean }): ReactElement {
  const [fait, setFait] = useState<boolean | null>(null);
  const partage = typeof navigator !== 'undefined' && 'share' in navigator;
  const texte = complete ? messageTableMise(lien) : messageInvitation(lien);
  return (
    <div className="section" id="inviter">
      <h3>{complete ? 'Appelez les autres' : 'Invitez du monde'}</h3>
      <div className="tuile" style={{ padding: 14, display: 'grid', gap: 10, textAlign: 'center' }}>
        <WhatsApp id="whatsapp" texte={texte}>Envoyer par WhatsApp</WhatsApp>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Bouton id="copier-lien" taille="mini" onClick={() => void copierDansPressePapier(lien).then(setFait)}>{fait ? 'Lien copié !' : 'Copier le lien'}</Bouton>
          {partage ? <Bouton taille="mini" onClick={() => void navigator.share({ title: 'Une partie dans le Forez', text: texte.split('\n')[0], url: lien }).catch(() => undefined)}>Envoyer autrement</Bouton> : null}
        </div>
        {fait === false ? <input className="champ" readOnly value={lien} aria-label="Lien de la partie" onFocus={(e) => e.target.select()} autoFocus style={{ fontSize: '.86em' }} /> : null}
        <p className="petit doux">Le même lien sert à tout : entrer, retrouver sa place, revenir après des vacances. Code de la partie : <b className="ton-or">{code}</b></p>
      </div>
    </div>
  );
}

/** La clef de MA bannière, à garder pour soi : rien à voir avec le lien d'invitation. */
export function AutreAppareil({ code }: { code: string }): ReactElement | null {
  const [ouvert, setOuvert] = useState(false);
  const [fait, setFait] = useState(false);
  const lien = lienPrive(code);
  if (!lien) return null;
  return (
    <div>
      <Bouton id="autre-appareil" taille="mini" genre="nu" icone="coffre" onClick={() => { setOuvert(true); void copierDansPressePapier(lien).then(setFait); }}>Continuer sur un autre appareil</Bouton>
      {ouvert ? (
        <div className="tuile" style={{ padding: 12, marginTop: 8, textAlign: 'center' }}>
          <p>{fait ? 'Lien copié. ' : ''}Ce lien-ci est pour vous seul : il ouvre directement votre bannière sur l’autre appareil.</p>
          <input className="champ" readOnly value={lien} aria-label="Lien privé de votre bannière" onFocus={(x) => x.target.select()} style={{ margin: '8px 0 0', fontSize: '.86em' }} />
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────── La table en cours de partie ───────────────── */

type Demande = { quoi: 'passer' | 'confier'; j: PartySeatPublic } | { quoi: 'quitter' };

export function Tablee({ code }: { code: string }): ReactElement | null {
  const e = useSession(obtenirSession(code));
  const { travail, avis, faire } = useGeste(code);
  const [demande, setDemande] = useState<Demande | null>(null);
  const [invite, setInvite] = useState(false);
  const { salon } = e;
  if (!salon) return null;
  const moi = salon.joueurs.find((j) => j.moi) ?? null;
  const joue = salon.statut === 'en_cours';
  const depuis = tempsEcoule(e.majLe ?? salon.majLe);
  const lien = lienDePartage(code);
  const places = salon.joueurs.some((j) => j.kind === 'ia' && !j.confiee);
  return (
    <div className="tablee" id="tablee">
      {avis ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12 }}>{avis}</p> : null}
      {salon.joueurs.map((j) => {
        const actif = joue && j.slot === salon.activePlayer;
        const autre = joue && moi !== null && !moi.confiee && !j.moi && j.kind === 'humain';
        return (
          <div key={j.slot} className={`tuile siege${actif ? ' actif' : ''}`} data-slot={j.slot}>
            {j.heros ? <img src={imgHeros(j.heros)} alt="" style={{ borderColor: couleurDe(j.slot) }} /> : null}
            <div className="qui">
              <b className="ton-or">{j.nom ?? 'Ordinateur'}{j.moi ? ' (vous)' : ''}</b>
              <span className="petit doux">
                {j.confiee ? 'Absence : l’ordinateur tient la bannière.' : j.kind === 'ia' ? 'Joué par l’ordinateur' : actif ? (j.moi ? 'À vous de jouer' : `On l’attend depuis ${depuis}`) : (HEROES[j.heros ?? '']?.name ?? '')}
              </span>
            </div>
            {autre && actif ? (
              <div className="gestes">
                <WhatsApp mini texte={messageRappel(j.nom ?? 'Hé', depuis, lien)}>Rappeler</WhatsApp>
                <Bouton id="passer-tour" taille="mini" inactif={travail} onClick={() => setDemande({ quoi: 'passer', j })}>Passer son tour</Bouton>
              </div>
            ) : null}
            {autre ? <button type="button" className="lien" disabled={travail} onClick={() => setDemande({ quoi: 'confier', j })}>Longue absence ?</button> : null}
            {j.moi && j.confiee && joue ? <Bouton id="reprendre-main" taille="mini" genre="or" inactif={travail} onClick={() => void faire(() => reprendreMain(code))}>Reprendre ma bannière</Bouton> : null}
          </div>
        );
      })}
      {joue ? (
        <div className="rang-boutons">
          <Bouton id="inviter-encore" taille="mini" icone="banniere" onClick={() => setInvite(!invite)}>{places ? 'Inviter quelqu’un à la place d’un ordinateur' : 'Renvoyer le lien de la partie'}</Bouton>
          {moi ? <Bouton id="quitter-table" taille="mini" genre="nu" inactif={travail} onClick={() => setDemande({ quoi: 'quitter' })}>Quitter la partie…</Bouton> : null}
        </div>
      ) : null}
      {invite ? <Inviter code={code} lien={lien} /> : null}
      {demande?.quoi === 'quitter' ? (
        <Quitter code={code} fermer={() => setDemande(null)} />
      ) : demande ? (
        <Accord d={demande} depuis={depuis} travail={travail} fermer={() => setDemande(null)} oui={() => void faire(() => (demande.quoi === 'passer' ? passer(code, demande.j.slot) : confier(code, demande.j.slot))).then(() => setDemande(null))} />
      ) : null}
    </div>
  );
}

/** On ne joue pas à la place des gens sans leur demander. */
function Accord({ d, depuis, travail, fermer, oui }: { d: { quoi: 'passer' | 'confier'; j: PartySeatPublic }; depuis: string; travail: boolean; fermer: () => void; oui: () => void }): ReactElement {
  const nom = d.j.nom ?? 'cette personne';
  return (
    <Fenetre titre={`Avez-vous l’accord de ${nom} ?`} icone={<Icon name="sablier" size={34} />} large={470} onFermer={fermer} pied={<><Bouton id="accord-non" onClick={fermer}>Non, on attend</Bouton><Bouton id="accord-oui" genre="or" inactif={travail} son="clic_lourd" onClick={oui}>Oui, j’ai son accord</Bouton></>}>
      <p>{d.quoi === 'passer' ? `On attend ${nom} depuis ${depuis}. Son tour sera passé : ni marche, ni recrue, ni chantier aujourd’hui. Demain, la main lui revient.` : `L’ordinateur jouera pour ${nom} tour après tour, jusqu’à son retour. ${nom} reprendra sa bannière d’un geste, quand bon lui semblera.`}</p>
      <p className="doux" style={{ marginTop: 10 }}>{nom} le saura : la chronique le dit à toute la table, et un mot l’attendra à son retour. Avec votre nom dessus.</p>
    </Fenetre>
  );
}

function Quitter({ code, fermer }: { code: string; fermer: () => void }): ReactElement {
  const { travail, avis, faire } = useGeste(code);
  const partir = (): void =>
    void faire(async () => abandonner(code)).then((ok) => {
      if (!ok) return;
      retenirEnLigne(null);
      const enJeu = getState().enLigne === code;
      navigate({ name: 'accueil' }, true);
      if (enJeu) {
        regie().quitter();
        quitterPartie();
      }
    });
  return (
    <Fenetre titre="Quitter la partie ?" icone={<Icon name="banniere" size={34} />} large={450} onFermer={fermer} pied={<><Bouton onClick={fermer}>Rester</Bouton><Bouton id="quitter-oui" genre="rouge" inactif={travail} onClick={partir}>Oui, je quitte</Bouton></>}>
      <p>L’ordinateur prend votre bannière, et la partie continue sans vous. Personne n’est bloqué.</p>
      <p className="doux" style={{ marginTop: 10 }}>Un regret ? Le même lien vous ramène à la table, tant que votre maison tient debout.</p>
      <p className="petit doux" style={{ marginTop: 10 }}>Pour une simple pause, fermez la page : tout est gardé.</p>
      {avis ? <p className="ton-rouge" role="alert" style={{ marginTop: 10 }}>{avis}</p> : null}
    </Fenetre>
  );
}

/** La même table, en fenêtre, depuis la partie. */
export function FenetreTablee({ code, fermer }: { code: string; fermer: () => void }): ReactElement {
  return (
    <Fenetre titre="Autour de la table" icone={<Icon name="banniere" size={34} />} large={600} onFermer={fermer}>
      <Tablee code={code} />
      <div style={{ marginTop: 10 }}><AutreAppareil code={code} /></div>
    </Fenetre>
  );
}

/* ───────────────── Arriver en cours de route ───────────────── */

/** Personne ne connaît ce navigateur : est-ce un habitué, ou quelqu'un qui arrive ? */
export function Arrivee({ code, salon }: { code: string; salon: PartySalonPayload }): ReactElement {
  const { travail, avis, faire } = useGeste(code);
  const [prenom, setPrenom] = useState(prenomGarde);
  const [sur, setSur] = useState<PartySeatPublic | null>(null);
  const joue = salon.statut === 'en_cours';
  /* les maisons que l'ordinateur tient depuis le début d'abord ; celle d'un cousin parti attend un peu son regret */
  const laissee = (j: PartySeatPublic): string | null => (j.nom && !j.nom.endsWith('(ordinateur)') ? j.nom : null);
  const libres = joue ? salon.joueurs.filter((j) => j.kind === 'ia' && !j.confiee && !j.eteinte).sort((a, b) => Number(laissee(a) !== null) - Number(laissee(b) !== null)) : [];
  const tenues = salon.joueurs.filter((j) => j.kind === 'humain' || j.confiee);
  const asseoir = (j: PartySeatPublic, nouveau: boolean): void => {
    const nom = nomLibre(prenom || (j.nom ?? HEROES[j.heros ?? '']?.name ?? 'Un cousin'), salon.joueurs, j.slot);
    if (nouveau) garderPrenom(prenom);
    void faire(async () => (await prendre(code, { slot: j.slot as 'P1', ...(nouveau ? { nom } : {}) })).salon);
  };
  return (
    <div id="arrivee">
      {avis ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 12 }}>{avis}</p> : null}
      {libres.length ? (
        <div className="section">
          <p className="conte" style={{ marginBottom: 12 }}>La partie a commencé sans vous, mais pas longtemps. Choisissez une maison : l’ordinateur vous rend les clefs, avec ce qu’il a bâti.</p>
          <Prenom valeur={prenom} changer={setPrenom} defaut={HEROES[libres[0]!.heros ?? '']?.name ?? 'Votre prénom'} />
          <div className="choix" style={{ '--m': '250px' } as never}>
            {libres.map((j) => (
              <button key={j.slot} type="button" className="tuile carton partie" data-prendre={j.slot} disabled={travail} onClick={() => asseoir(j, true)}>
                <img src={imgHeros(j.heros ?? 'paul')} alt="" style={{ borderColor: couleurDe(j.slot) }} />
                <span><h3>{HEROES[j.heros ?? '']?.name ?? j.nom}</h3><span className="petit doux">{nomDepart(j.depart)}{laissee(j) ? ` · laissée par ${laissee(j)}` : ''}</span></span>
                <span className="puce bon">Prendre</span>
              </button>
            ))}
          </div>
        </div>
      ) : joue ? <p className="tuile" style={{ padding: 18, marginBottom: 14 }}>Toutes les places sont prises. Il fallait courir plus vite, comme Agathe.</p> : null}
      {tenues.length ? (
        <div className="section">
          <h3>{joue && !libres.length ? 'Vous êtes de la partie ?' : 'Vous aviez déjà une place ?'}</h3>
          <div className="rang-boutons">
            {tenues.map((j) => <Bouton key={j.slot} classe="c-est-moi" inactif={travail} onClick={() => setSur(j)}>C’est moi, {j.nom}</Bouton>)}
          </div>
        </div>
      ) : null}
      {sur ? (
        <Fenetre titre={`Vous êtes bien ${sur.nom ?? ''} ?`} large={430} onFermer={() => setSur(null)} pied={<><Bouton onClick={() => setSur(null)}>Non, pardon</Bouton><Bouton id="c-est-bien-moi" genre="or" inactif={travail} onClick={() => { asseoir(sur, false); setSur(null); }}>Oui, c’est moi</Bouton></>}>
          <p>Vous retrouvez votre bannière ici, là où vous l’aviez laissée. Votre autre appareil garde sa place aussi.</p>
          {joue ? <p className="petit doux" style={{ marginTop: 8 }}>La chronique le dira à toute la table. Les imposteurs sont priés de s’abstenir.</p> : null}
        </Fenetre>
      ) : null}
    </div>
  );
}

/* ───────────────── Le mot du retour ───────────────── */

/** « jours 3, 4 et 5 » */
function jours(l: readonly PartySeatNotice[]): string {
  const j = [...new Set(l.map((a) => a.jour))];
  return j.length === 1 ? `du jour ${String(j[0])}` : `des jours ${j.slice(0, -1).join(', ')} et ${String(j.at(-1))}`;
}

/** Une phrase par personne et par geste : quinze tours passés ne font pas quinze lignes. */
export function phrasesDuRetour(avis: readonly PartySeatNotice[]): string[] {
  const groupes = new Map<string, PartySeatNotice[]>();
  for (const a of avis) groupes.set(`${a.quoi}|${a.par}`, [...(groupes.get(`${a.quoi}|${a.par}`) ?? []), a]);
  return [...groupes.values()].map((l) => {
    const { quoi, par } = l[0]!;
    if (quoi === 'confie') return `${par} a confié votre bannière à l’ordinateur au jour ${String(l.at(-1)!.jour)}.`;
    return new Set(l.map((a) => a.jour)).size > 1 ? `${par} a passé vos tours ${jours(l)}.` : `${par} a passé votre tour ${jours(l)}.`;
  });
}

const avisDe = (e: EtatSession): readonly PartySeatNotice[] => e.etat?.avis ?? e.salon?.avis ?? [];

export function MotDuRetour({ code }: { code: string }): ReactElement | null {
  const session = obtenirSession(code);
  const e = useSession(session);
  const { travail, avis: erreur, faire } = useGeste(code);
  const l = avisDe(e);
  if (!l.length || jetonDe(code) === null && e.monSlot === null) return null;
  const confiee = e.statut === 'en_cours' && Boolean(e.salon?.joueurs.some((j) => j.moi && j.confiee));
  /* fermée tout de suite ; si le serveur ne l'apprend pas, il la remontrera la prochaine fois */
  const fermer = (): void => {
    session.oublierAvis();
    void vu(code).catch(() => undefined);
  };
  return (
    <Fenetre titre="Pendant votre absence" icone={<Icon name="sablier" size={34} />} large={470} onFermer={fermer} pied={confiee ? <><Bouton onClick={fermer}>Plus tard</Bouton><Bouton id="retour-reprendre" genre="or" inactif={travail} onClick={() => void faire(() => reprendreMain(code)).then((ok) => ok && fermer())}>Reprendre ma bannière</Bouton></> : <Bouton id="retour-vu" genre="or" onClick={fermer}>C’est noté</Bouton>}>
      <div id="mot-du-retour" style={{ display: 'grid', gap: 8 }}>
        {phrasesDuRetour(l).map((p) => <p key={p}>{p}</p>)}
        <p className="doux">Avec votre accord, paraît-il. Sinon, vous savez désormais qui assiéger en premier.</p>
        {erreur ? <p className="ton-rouge" role="alert">{erreur}</p> : null}
      </div>
    </Fenetre>
  );
}
