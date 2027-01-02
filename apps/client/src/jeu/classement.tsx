/** Le classement mondial : le podium de l'accueil, la page entière, et les points gagnés à la fin d'une partie. */
import { useEffect, useState, type ReactElement } from 'react';
import { BAREME, type ClassementPayload, type Compte, type ComptePayload, type LigneClassement } from '@auvergne/protocol';
import { standings, type GameState, type PlayerId } from '@auvergne/engine';
import { compterLaPartieGardee, compterMaPartie, joueurs, lireClassement, nomDuPays, renvoyer } from '../online/joueur.js';
import { forceOuverte, GRANDE_GUERRE, PUBLIQUE } from '../edition/index.js';
import { navigate } from '../router.js';
import { nombre, pluriel } from '../screens/format.js';
import { useApp } from '../state/store.js';
import { Bouton, Icon, sonner } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { DeuxiemeAppareil, Drapeau, MonNom } from './joueur.js';
import { Page } from './menus.js';
import { rentrer } from './revanche.js';

/** « 1er », « 12e » */
export const place = (n: number): string => (n === 1 ? '1er' : `${nombre(n)}e`);

/** Le dernier tableau lu, montré tout de suite pendant que le neuf arrive. */
const lus = new Map<string, ClassementPayload>();
function useTableau(pays: string | null): { t: ClassementPayload | null; muet: boolean } {
  const clef = pays ?? 'monde';
  const moi = utiliser(joueurs, (e) => `${e.joueur?.nom ?? ''}|${e.joueur?.pays ?? ''}`);
  const [etat, setEtat] = useState<{ clef: string; muet: boolean }>({ clef, muet: false });
  useEffect(() => {
    const c = new AbortController();
    /* d'abord ce qui attendait le réseau : on veut se voir à sa place d'aujourd'hui */
    void renvoyer().then(compterLaPartieGardee).then(() => lireClassement(pays, c.signal)).then(
      (t) => { lus.set(clef, t); if (!c.signal.aborted) setEtat({ clef, muet: false }); },
      () => { if (!c.signal.aborted) setEtat({ clef, muet: true }); },
    );
    return () => c.abort();
  }, [clef, moi]);
  return { t: lus.get(clef) ?? null, muet: etat.clef === clef && etat.muet };
}

const Medaille = ({ n }: { n: number }): ReactElement => <span className={`medaille m${n}`}>{n}</span>;

/** À l'accueil : les trois premiers, et moi. Toute la plaque mène au tableau. */
export function Podium(): ReactElement {
  const { t } = useTableau(null);
  const trois = [0, 1, 2].map((i) => t?.lignes[i] ?? null);
  const moi = t?.moi ?? null;
  return (
    <button type="button" id="podium" className="podium" onClick={() => { sonner('clic'); navigate({ name: 'classement' }); }}>
      <span className="podium-titre"><Icon name="etoile" size={22} /><b>Classement mondial</b><span className="voir">{moi?.rang ? <>vous : <b>{place(moi.rang)}</b></> : 'voir tout'}<Icon name="chevron" size={14} /></span></span>
      <span className="podium-trois">
        {trois.map((l, i) => (
          <span key={i} className={`podium-rang${l?.moi ? ' moi' : ''}${l ? '' : ' libre'}`}>
            <Medaille n={i + 1} />
            {l ? <><Drapeau pays={l.pays} /><b className="nom">{l.nom}</b><span className="nb">{nombre(l.points)}</span></> : <i className="nom">{t ? 'place libre' : '…'}</i>}
          </span>
        ))}
      </span>
      {moi && !trois.some((l) => l?.moi) ? (
        <span className="podium-rang moi en-dessous">{moi.rang ? <span className="numero">{moi.rang}</span> : null}<Drapeau pays={moi.pays} /><b className="nom">{moi.nom}</b><span className="nb">{moi.rang ? nombre(moi.points) : 'finissez une partie pour entrer'}</span></span>
      ) : null}
    </button>
  );
}

function Rang({ l }: { l: LigneClassement }): ReactElement {
  return (
    <li className={`rang-mondial${l.moi ? ' moi' : ''}`}>
      <span className="numero">{l.rang ?? '–'}</span>
      <Drapeau pays={l.pays} />
      <b className="nom">{l.nom}{l.moi ? <small> (vous)</small> : null}</b>
      {l.rang ? <><span className="petit doux faits">{pluriel(l.victoires, 'victoire')} sur {nombre(l.parties)}</span><b className="nb">{nombre(l.points)}</b></> : <span className="petit doux">pas encore classé</span>}
    </li>
  );
}

export function PageClassement(): ReactElement {
  const pays = utiliser(joueurs, (e) => e.joueur?.pays ?? null);
  const [chez, setChez] = useState(false);
  const { t, muet } = useTableau(chez && pays ? pays : null);
  const trois = t?.lignes.slice(0, 3) ?? [];
  const reste = t?.lignes.slice(3) ?? [];
  const visible = t?.lignes.some((l) => l.moi) ?? false;
  return (
    <Page titre="Classement mondial" retour={() => navigate({ name: 'accueil' })}>
      <div className="classement">
        {pays ? (
          <div className="onglets" role="tablist">
            <button type="button" role="tab" aria-selected={!chez} onClick={() => setChez(false)}>Le monde</button>
            <button type="button" role="tab" id="mon-pays" aria-selected={chez} onClick={() => setChez(true)}><Drapeau pays={pays} /> {nomDuPays(pays)}</button>
          </div>
        ) : null}
        {muet ? <p className="tuile ton-rouge" role="status" style={{ padding: 12 }}>Le serveur ne répond pas. {t ? 'Voici le dernier tableau reçu.' : 'Repassez dans un moment.'}</p> : null}
        {!t && !muet ? <p className="doux">On compte les bannières…</p> : null}
        {t && !t.lignes.length ? (
          <div className="tuile trone-vide">
            <Icon name="banniere" size={64} />
            <h3>La première place est libre</h3>
            <p className="conte">{chez ? 'Personne n’a encore planté ce drapeau-là au sommet.' : 'Le trône est encore chaud, mais personne n’est assis dessus.'} Finissez une partie, et il est à vous.</p>
          </div>
        ) : null}
        {trois.length ? (
          <div className="marches">
            {trois.map((l) => (
              <div key={l.rang} className={`marche r${l.rang}${l.moi ? ' moi' : ''}`}>
                <Medaille n={l.rang!} />
                <Drapeau pays={l.pays} />
                <b className="nom">{l.nom}</b>
                <span className="socle"><b className="nb">{nombre(l.points)}</b><small>{pluriel(l.victoires, 'victoire')} sur {nombre(l.parties)}</small></span>
              </div>
            ))}
          </div>
        ) : null}
        {reste.length ? <ol className="rangs-mondiaux">{reste.map((l) => <Rang key={l.rang} l={l} />)}</ol> : null}
        {t?.moi && !visible ? <ol className="rangs-mondiaux a-part"><Rang l={t.moi} /></ol> : null}
        {t ? <p className="petit doux compte-rangs">{t.moi && !t.moi.rang ? 'Vous entrerez au classement à la fin de votre première partie. ' : ''}{t.classes ? `${pluriel(t.classes, 'joueur classé', 'joueurs classés')}. ` : ''}</p> : null}
        <Bareme />
        <div className="section">
          <MonNom avant="Vous jouez sous le nom de" />
          {PUBLIQUE && !pays ? <Bouton id="me-nommer" genre="or" icone="banniere" onClick={() => joueurs.poser({ demande: { suite: () => undefined } })}>Me présenter</Bouton> : null}
          {pays ? <DeuxiemeAppareil /> : null}
        </div>
      </div>
    </Page>
  );
}

const FORCES = ([['prudent', 'Promenade'], ['equilibre', 'Chevalier'], ['agressif', 'Baron'], ['expert', 'Comte']] as const).filter(([f]) => forceOuverte(f));
function Bareme(): ReactElement {
  return (
    <section className="tuile bareme">
      <h3>Comment marquer des points</h3>
      <p>À la fin d’une partie, chaque maison classée derrière la vôtre rapporte :</p>
      <ul>
        {FORCES.map(([f, n]) => <li key={n}><b className="nb">{BAREME.ordinateur[f]}</b><small>ordinateur</small><span>{n}</span></li>)}
        <li className="en-vrai"><b className="nb">{BAREME.cousin}</b><small>un vrai joueur</small><span>en ligne</span></li>
      </ul>
      <p><b className="ton-or">Victoire : points doublés.</b>{GRANDE_GUERRE ? <> <b className="ton-or">Grande guerre : doublés encore.</b></> : null}</p>
      <p className="petit doux">Il faut avoir joué au moins {BAREME.jours} jours, et finir debout. Chaque partie compte une fois. Le siège de dix minutes et les parties à plusieurs sur le même écran ne comptent pas.</p>
    </section>
  );
}

/* ───────────────── À la fin d'une partie ───────────────── */

/** D'où viennent les points : « 2 ordinateurs battus · victoire ×2 » */
export function detail(c: Compte): string {
  if (!c.points) return c.cousins + c.ordinateurs ? `Une partie compte à partir du jour ${BAREME.jours}.` : 'Il faut finir debout, avec au moins une maison derrière soi.';
  const derriere = [c.cousins ? pluriel(c.cousins, 'joueur') : '', c.ordinateurs ? pluriel(c.ordinateurs, 'ordinateur') : ''].filter(Boolean).join(' et ');
  return [`${derriere} derrière vous`, c.victoire ? `victoire ×${BAREME.victoire}` : '', c.guerre ? `grande guerre ×${BAREME.guerre}` : ''].filter(Boolean).join(' · ');
}

/** Y a-t-il quelqu'un derrière ? Même ordre que le serveur : le vainqueur, les maisons debout, les tombées. */
export function desPointsAttendent(g: GameState, moi: PlayerId): boolean {
  if (!g.players[moi]?.alive || g.turn < BAREME.jours) return false;
  const place = (p: PlayerId): number => (p === g.winner ? 0 : g.players[p].alive ? 1 : 2);
  return standings(g).map((r) => r.player).sort((a, b) => place(a) - place(b)).at(-1) !== moi;
}

export function PointsGagnes({ g, moi }: { g: GameState; moi: PlayerId }): ReactElement | null {
  const enLigne = useApp((s) => s.enLigne !== null);
  const connu = utiliser(joueurs, (e) => e.joueur !== null);
  const [r, setR] = useState<ComptePayload | 'attente' | 'plus-tard'>('attente');
  /* seul contre l'ordinateur, sa maison tombée, personne ne jouera la suite */
  const finie = g.phase === 'termine' || (!enLigne && g.players[moi]?.alive === false);
  useEffect(() => {
    if (!finie || !connu) return;
    let parti = false;
    setR('attente');
    void compterMaPartie().then((c) => !parti && setR(c ?? 'plus-tard'));
    return () => { parti = true; };
  }, [finie, connu]);
  if (!finie) return null;
  const voir = <Bouton id="voir-classement" taille="mini" icone="etoile" onClick={() => rentrer({ name: 'classement' })}>Le classement</Bouton>;
  if (!connu && !desPointsAttendent(g, moi)) return <div className="points-gagnes">{voir}</div>;
  if (!connu) return <div className="points-gagnes"><p>Vos points attendent un nom.</p><Bouton taille="mini" genre="or" onClick={() => joueurs.poser({ demande: { suite: () => undefined } })}>Me présenter</Bouton></div>;
  if (r === 'attente') return <div className="points-gagnes"><p className="doux">On compte vos points…</p></div>;
  if (r === 'plus-tard') return <div className="points-gagnes"><p className="doux">Le serveur ne répond pas. Vos points seront comptés à votre prochain passage à l’accueil.</p></div>;
  if (!r.compte) return <div className="points-gagnes"><p className="doux">{r.raison}</p>{voir}</div>;
  return (
    <div className="points-gagnes" id="points-gagnes">
      <p><b className="gros nb">{r.compte.points ? `+${nombre(r.compte.points)}` : '0'}</b> <b>{r.compte.points > 1 ? 'points' : 'point'} au classement mondial</b><small>{detail(r.compte)}{r.moi?.rang ? <>{r.compte.points ? ' · vous êtes ' : ' Vous êtes '}<b className="ton-or">{place(r.moi.rang)}</b></> : null}</small></p>
      {voir}
    </div>
  );
}
