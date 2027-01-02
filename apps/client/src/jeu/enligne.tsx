/** Jouer avec les cousins : ouvrir une partie, partager le lien, choisir sa bannière, attendre son tour. */
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { HEROES } from '@auvergne/content';
import { regles, type FactionId, type HeroId } from '@auvergne/engine';
import type { StartKey } from '@auvergne/map';
import { PLACES_D_UNE_SOIREE, deserializeState, libelleAttente, type MyPartiesPayload, type PartySalonPayload, type PartySeatPublic } from '@auvergne/protocol';
import { abandonner, codeValide, creerPartie, demanderRevanche, lancer, lienDePartage, mesPartiesSilencieuses, modifier, normaliserCode, reglerIa, rejoindre } from '../online/api.js';
import { joueurs } from '../online/joueur.js';
import { dire, installerPartieEnLigne, signalerRupture } from '../online/partie.js';
import { autorisationNotifications, demanderNotifications, verifierNotifications } from '../online/rappels.js';
import { useSession, useSessionDe } from '../online/session.js';
import { navigate } from '../router.js';
import { tempsEcoule } from '../screens/format.js';
import { Bouton, couleurDe, Fenetre, Icon, imgHeros } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { MonNom } from './joueur.js';
import { FORCE_PAR_DEFAUT, forceOuverte, GRANDE_GUERRE, PUBLIQUE } from '../edition/index.js';
import { mesurer } from '../edition/mesures.js';
import { Surnom, surnomGarde } from '../edition/surnom.js';
import { ChoixCousin, ChoixDepart, clanLibre, departLibre, heroDuPrenom, herosLibre, nomDepart } from './maison.js';
import { ChoixFormat, DUREES, graine, jouer, Page } from './menus.js';
import { regie } from './regie.js';
import { Arrivee, AutreAppareil, Inviter, MotDuRetour, nomLibre, Tablee, useGeste } from './tablee.js';

/** Un iPhone ne laisse sonner que les jeux posés sur l'écran d'accueil. */
const iphoneSansIcone = (): boolean =>
  (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !matchMedia('(display-mode: standalone)').matches;

/** On ne promet un rappel que s'il peut partir, et on dit jusqu'où il porte. */
export function Prevenir(): ReactElement {
  const [a, setA] = useState(autorisationNotifications);
  useEffect(() => void verifierNotifications().then(setA), []);
  if (a === 'abonne') return <p className="petit ton-vert">C’est noté : cet appareil vous préviendra quand ce sera à vous, même page fermée.</p>;
  if (a === 'granted') return <p className="petit ton-vert">Gardez cette page ouverte, même cachée derrière une autre : elle vous sonnera quand ce sera à vous. Fermée, elle se tait.</p>;
  if (a === 'indisponible' && iphoneSansIcone()) return <p className="petit doux">Pour être prévenu sur iPhone : touchez <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>. Ouvrez le jeu par sa nouvelle icône et revenez ici.</p>;
  if (a !== 'default') return <p className="petit doux">{a === 'denied' ? 'Les rappels sont coupés dans les réglages de votre navigateur.' : 'Pas de rappel possible sur cet appareil.'} Repassez de temps en temps : l’accueil dira « à vous ! ».</p>;
  return (
    <Bouton taille="mini" icone="cloche" onClick={() => void demanderNotifications().then(setA)}>
      Me prévenir quand c’est à moi
    </Bouton>
  );
}

export function EnLigne(): ReactElement {
  const [cree, setCree] = useState(false);
  const [soiree, setSoiree] = useState(true);
  const [voulues, setN] = useState(PUBLIQUE ? 2 : 3);
  const n = soiree ? Math.min(voulues, PLACES_D_UNE_SOIREE) : voulues;
  const [duree, setDuree] = useState<'eclair' | 'standard' | 'saga'>('standard');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [travail, setTravail] = useState(false);
  const [mes, setMes] = useState<MyPartiesPayload | null | undefined>(undefined);
  useEffect(() => {
    const c = new AbortController();
    void mesPartiesSilencieuses(c.signal).then((m) => !c.signal.aborted && setMes(m));
    return () => c.abort();
  }, []);
  const creer = (): void => {
    setTravail(true);
    setErreur(null);
    void creerPartie({ bannieres: n, duree: soiree ? 'eclair' : duree, victoire: soiree ? 'conquerant' : 'derniere_banniere', graine: graine() })
      .then((c) => navigate({ name: 'en-ligne-partie', code: c.code }))
      .catch((e: unknown) => setErreur(dire(e)))
      .finally(() => setTravail(false));
  };
  const ouvrir = (): void => {
    const c = normaliserCode(code);
    if (!codeValide(c)) return setErreur('Ce code ne ressemble pas à un code de partie. Il a la forme « FOREZ-7K2P ».');
    navigate({ name: 'en-ligne-partie', code: c });
  };
  if (cree)
    return (
      <Page titre={PUBLIQUE ? 'A new table' : 'Quelle partie ?'} retour={() => setCree(false)} pied={<Bouton id="ouvrir-salon" genre="or" taille="grand" icone="banniere" inactif={travail} onClick={creer}>{travail ? 'On ouvre le salon…' : 'Ouvrir la table'}</Bouton>}>
        {erreur ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 14 }}>{erreur}</p> : null}
        {GRANDE_GUERRE ? <ChoixFormat soiree={soiree} choisir={setSoiree} /> : null}
        <div className="section reglages-table">
          <div className="rang-boutons" role="radiogroup" aria-label="Nombre de maisons">
            {[2, 3, 4, 5].filter((k) => !soiree || k <= PLACES_D_UNE_SOIREE).map((k) => <Bouton key={k} taille="mini" genre={n === k ? 'or' : ''} onClick={() => setN(k)}>{k} maisons</Bouton>)}
          </div>
          {soiree ? null : <select className="champ" aria-label="Durée de la partie" value={duree} onChange={(e) => setDuree(e.target.value as 'standard')}>
            {DUREES.map((d) => <option key={d.id} value={d.id}>{d.nom} : {d.texte}</option>)}
          </select>}
          <p className="petit doux">Vous aurez un lien à envoyer aux cousins. Les places vides peuvent être jouées par l’ordinateur.</p>
        </div>
      </Page>
    );
  const l = [...(mes?.parties ?? [])].sort((a, b) => Number(b.monTour || b.attaque) - Number(a.monTour || a.attaque) || (a.majLe < b.majLe ? 1 : -1));
  return (
    <Page titre="Avec les cousins" retour={() => navigate({ name: 'accueil' })}>
      {erreur ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 14 }}>{erreur}</p> : null}
      {mes === null ? <p className="tuile ton-rouge" role="status" style={{ padding: 12, marginBottom: 14 }}>{dire(null)}</p> : null}
      {l.length ? (
        <div className="section">
          <h3>Vos parties en cours</h3>
          <div className="choix" style={{ '--m': '330px' } as never}>
            {l.map((p) => (
              <button key={p.code} type="button" className={`tuile carton partie${p.monTour || p.attaque ? ' a-moi' : ''}`} onClick={() => navigate({ name: 'en-ligne-partie', code: p.code })}>
                {p.avatar ? <img src={imgHeros(p.avatar)} alt="" style={{ borderColor: couleurDe(p.monSlot) }} /> : <Icon name="banniere" size={44} />}
                <span>
                  <h3>{p.monNom || 'Place à prendre'}</h3>
                  <span className="petit doux">{p.code} · {p.joueurs} maisons</span>
                </span>
                <span className={`puce ${p.monTour ? 'bon' : p.attaque ? 'grenat' : ''}`}>{p.statut === 'salon' ? 'au salon' : p.statut === 'terminee' ? 'terminée' : p.monTour ? 'à vous !' : p.attaque ? 'on vous attaque !' : libelleAttente(p.attendu)}</span>
              </button>
            ))}
          </div>
          <Prevenir />
        </div>
      ) : null}
      <div className="voies">
        <section className="tuile voie">
          <Icon name="cloche" size={58} />
          <h3>Chacun chez soi</h3>
          <p className="conte">Chacun joue quand il peut, sur son téléphone ou son ordinateur. Trois jours de réflexion, c’est permis. Ricaner aussi.</p>
          <Bouton id="creer-partie" genre="or" taille="grand" classe="large" icone="banniere" onClick={() => setCree(true)}>Créer une partie</Bouton>
          {GRANDE_GUERRE ? <p className="petit doux">Une soirée ou la grande guerre : vous choisissez, puis vous envoyez le lien.</p> : null}
        </section>
        <section className="tuile voie">
          <Icon name="parchemin" size={58} />
          <h3>On m’a invité</h3>
          <p className="conte">Le plus simple : touchez le lien reçu. Sinon, recopiez le code.</p>
          <input className="champ code" aria-label="Code de la partie" placeholder="FOREZ-7K2P" maxLength={16} value={code} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && ouvrir()} />
          <Bouton taille="grand" classe="large" genre={code.trim() ? 'or' : ''} inactif={!code.trim()} onClick={ouvrir}>Entrer</Bouton>
        </section>
        <section className="tuile voie">
          <Icon name="coeur" size={58} />
          <h3>Autour du même écran</h3>
          <p className="conte">On se passe l’appareil à chaque tour. Celui qui regarde par-dessus l’épaule paie l’apéritif.</p>
          <div className="rang-boutons">
            {[2, 3, 4, 5].filter((k) => GRANDE_GUERRE || k <= PLACES_D_UNE_SOIREE).map((k) => <Bouton key={k} id={`autour-${k}`} genre={k === 2 ? 'or' : ''} onClick={() => jouer(k)}>{k} joueurs</Bouton>)}
          </div>
        </section>
      </div>
    </Page>
  );
}

/** Le premier cousin libre du clan le moins fourni. */
function parDefaut(salon: PartySalonPayload | null, pris: readonly string[]): { hero: HeroId; faction: FactionId } {
  const faction = clanLibre(salon?.joueurs.flatMap((j) => (j.faction && j.kind !== 'libre' ? [j.faction] : [])) ?? []);
  return { faction, hero: herosLibre(faction, pris) };
}
type Slot = 'P1' | 'P2' | 'P3' | 'P4' | 'P5';

export function Salon({ code }: { code: string }): ReactElement {
  const session = useSessionDe(code);
  const e = useSession(session);
  const { travail: enCours, avis: refus, faire } = useGeste(code);
  const [ouvre, setOuvre] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const travail = enCours || ouvre;
  const avis = refus ?? echec;
  const monNom = utiliser(joueurs, (x) => x.joueur?.nom ?? '');
  const [surnom, setSurnom] = useState(surnomGarde);
  const [elu, setElu] = useState<{ hero: HeroId; faction: FactionId; start: StartKey | null } | null>(null);
  const [regle, setRegle] = useState(false);
  const salon = e.salon;
  const moi = salon?.joueurs.find((j) => j.moi) ?? null;
  /* une partie des règles d'avant finit comme elle a commencé : sans affiche ni revanche */
  const grandeFin = useMemo(() => {
    try {
      return e.statut === 'terminee' && e.etat !== null && regles(deserializeState(e.etat.etat)).grandeFin;
    } catch {
      return false; // un état d'un autre âge : la page de fin s'affiche quand même
    }
  }, [e.statut, e.etat]);
  const pris = (l: PartySalonPayload, sauf: string, k: 'heros' | 'depart'): string[] => l.joueurs.filter((j) => j.slot !== sauf).map((j) => j[k]).filter((x): x is string => x !== null);

  const entrer = (): void => {
    const { etat } = session.getSnapshot();
    if (!etat) return;
    setOuvre(true);
    setEchec(null);
    regie().patienter('On déplie la carte du Forez…');
    void installerPartieEnLigne(etat)
      .then(() => navigate({ name: 'partie' }))
      .catch((x: unknown) => {
        regie().patienter(null);
        if (!signalerRupture(x)) setEchec(dire(x));
      })
      .finally(() => setOuvre(false));
  };

  const retour = (): void => navigate({ name: 'en-ligne' });
  if (!codeValide(code)) return <Page titre="Code inconnu" retour={retour}><p>«&nbsp;{code}&nbsp;» n’a pas la forme d’un code de partie. Un code ressemble à « FOREZ-7K2P ».</p></Page>;
  const enSalon = e.statut === 'salon' || e.statut === 'inconnu';
  const libres = salon?.joueurs.filter((j) => j.kind === 'libre') ?? [];
  const place = libres[0] ?? null;
  const herosPris = salon ? pris(salon, '', 'heros') : [];
  /* le clan le moins fourni d'abord : une guerre où chacun a son camp est plus belle */
  const defaut = parDefaut(salon, herosPris);
  const mien = elu && !herosPris.includes(elu.hero) ? elu : { ...(heroDuPrenom(monNom.split(' ')[0] ?? '', herosPris, defaut.faction) ?? defaut), start: elu?.start ?? null };
  const nomHeros = HEROES[mien.hero]?.name ?? 'Un cousin';
  const prendre = (): void => {
    if (!salon || !place || travail) return;
    void faire(async () => {
      const r = await rejoindre(code, { slot: place.slot as Slot, nom: nomLibre(monNom || surnom.trim() || nomHeros, salon.joueurs), faction: mien.faction, heros: mien.hero, depart: mien.start ?? departLibre(salon.versions.carte, pris(salon, place.slot, 'depart')) });
      session.adopterSalon(r.salon);
      /* prendre une place, c'est être prêt : un clic de moins, et rien à oublier */
      const pret = await modifier(code, { pret: true }).catch(() => r.salon);
      document.querySelector('.page>.corps')?.scrollTo({ top: 0 });
      return pret;
    });
  };
  const aChoisir = Boolean(salon && enSalon && !moi && place);
  const attaque = e.etat?.defense !== undefined && e.etat.defense.joueur === e.monSlot && e.etat.defense.etat !== 'cede';
  const debout = salon !== null && e.statut === 'en_cours' && !moi;
  /* les chaises vides reviennent à l'ordinateur : personne n'attend personne */
  const lever = (): void =>
    void faire(async () => {
      for (const j of libres) session.adopterSalon(await reglerIa(code, { slot: j.slot, action: 'confier', profil: FORCE_PAR_DEFAUT }));
      return lancer(code);
    }).then((ok) => {
      if (PUBLIQUE && ok) mesurer('partie-lancee', 'en-ligne');
      if (ok && session.getSnapshot().monTour) entrer();
    });
  return (
    <Page pied={aChoisir ? <Bouton id="prendre-banniere" genre="or" taille="grand" icone="banniere" inactif={travail} son="clic_lourd" onClick={prendre}>{travail ? 'On vous installe…' : `Je joue ${nomHeros}`}</Bouton> : undefined} titre={aChoisir || debout ? 'Qui êtes-vous ?' : e.statut === 'terminee' ? 'Partie terminée' : enSalon ? `Salon ${code}` : `Partie ${code}`} retour={retour}>
      {e.horsLigne ? <p className="tuile ton-rouge" role="status" style={{ padding: 12, marginBottom: 12 }}>Le serveur ne répond plus. On réessaie tout seul.</p> : null}
      {e.erreur ?? avis ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 12 }}>{avis ?? e.erreur}</p> : null}
      {e.chargement && !salon ? <p className="doux">On ouvre la porte…</p> : null}

      {debout && salon ? <Arrivee code={code} salon={salon} /> : null}
      {e.statut === 'en_cours' && moi ? (
        <div className="duo">
          <div className="tuile" style={{ padding: 24, textAlign: 'center', alignSelf: 'start' }}>
            <Icon name={attaque ? 'bouclier' : e.monTour ? 'epee' : 'sablier'} size={64} />
            <h2 style={{ color: '#ffe3a0', margin: '8px 0' }}>{attaque ? 'On vous attaque !' : e.monTour ? 'À vous de jouer' : (e.attente ?? libelleAttente(null))}</h2>
            <p className="doux" style={{ marginBottom: 16 }}>{attaque ? 'Courez aux remparts : vous mènerez vos troupes vous-même. Sinon, vos capitaines s’en chargent.' : e.monTour ? 'Prenez le temps qu’il faut. Personne ne voit votre carte.' : `Depuis ${tempsEcoule(e.majLe ?? '')}. Vous pouvez fermer cette page : tout est gardé, et le même lien vous ramène ici.`}</p>
            {e.etat ? <Bouton id="entrer-partie" genre="or" taille="grand" icone="carte" inactif={travail} onClick={entrer}>{attaque ? 'Aux remparts !' : e.monTour ? 'Entrer dans la partie' : 'Regarder la carte'}</Bouton> : null}
            <div style={{ marginTop: 14 }}><Prevenir /></div>
          </div>
          <div>
            <div className="section">
              <h3>Autour de la table</h3>
              <Tablee code={code} />
            </div>
            <AutreAppareil code={code} />
          </div>
        </div>
      ) : null}
      {moi ? <MotDuRetour code={code} /> : null}
      {e.codeErreur === 'versions_incompatibles' ? <p style={{ marginBottom: 12 }}><Bouton genre="or" onClick={() => location.reload()}>Recharger la page</Bouton></p> : null}
      {e.statut === 'terminee' ? <p className="tuile" style={{ padding: 20 }}>{salon?.gagnant ? `La maison ${salon.joueurs.find((j) => j.slot === salon.gagnant)?.nom ?? salon.gagnant} l’emporte.` : 'La partie est terminée.'}</p> : null}
      {grandeFin && moi ? (
        <div className="rang-boutons" style={{ marginTop: 16 }}>
          <Bouton id="revanche" genre="or" taille="grand" icone="epee" inactif={travail} onClick={() => void faire(async () => navigate({ name: 'en-ligne-partie', code: (await demanderRevanche(code)).code }))}>Revanche !</Bouton>
          <Bouton id="revoir-la-fin" taille="grand" icone="parchemin" inactif={travail} onClick={entrer}>Voir la fin et l’affiche</Bouton>
        </div>
      ) : null}

      {enSalon && salon?.victoire === 'conquerant' ? <p className="tuile conte table-courte" style={{ padding: 12, marginBottom: 12 }}>C’est la partie d’une soirée : un petit pays, cinq semaines, et le meilleur conquérant l’emporte.</p> : null}

      {salon && enSalon && !moi && place ? (
        <>
          <p className="conte" style={{ marginBottom: 12 }}>{salon.hote ? 'Choisissez votre cousin. Juste après, vous aurez le lien à envoyer.' : 'On vous attend ! Choisissez votre cousin, et vous êtes de la partie.'}</p>
          {PUBLIQUE && !monNom ? <Surnom valeur={surnom} poser={setSurnom} /> : <MonNom avant="À table, vous serez" />}
          <ChoixCousin hero={mien.hero} faction={mien.faction} pris={herosPris} choisir={(hero, faction) => setElu({ ...mien, hero, faction })} valider={prendre} verrou={travail} />
        </>
      ) : null}
      {salon && enSalon && !moi && salon.joueurs.some((j) => j.kind === 'humain') ? <Arrivee code={code} salon={salon} /> : null}
      {salon && enSalon && !moi && !place ? <p className="tuile" style={{ padding: 18 }}>Toutes les places sont prises. Il fallait courir plus vite, comme Agathe.</p> : null}
      {salon && enSalon && moi ? (
        <div className="duo">
          <div>
            <div className="section">
              <h3>Autour de la table</h3>
              {salon.joueurs.map((j) => <Banniere key={j.slot} j={j} salon={salon} travail={travail} confier={(p) => void faire(() => (p ? reglerIa(code, { slot: j.slot, action: 'confier', profil: p }) : reglerIa(code, { slot: j.slot, action: 'retirer' })))} />)}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Bouton id="pret" taille="mini" inactif={travail} onClick={() => setRegle(true)}>Changer de cousin ou de départ</Bouton>
              <Bouton genre="nu" taille="mini" inactif={travail} onClick={() => void faire(() => abandonner(code))}>Quitter la partie</Bouton>
            </div>
          </div>
          <div>
            <Inviter code={salon.code} lien={lienDePartage(code)} complete={!libres.length} />
            {salon.hote ? (
              <>
                <Bouton id="lever-bannieres" genre="or" classe="large" taille="grand" icone="banniere" inactif={travail ? true : libres.length ? false : (salon.obstacles[0] ?? false)} son="clic_lourd" onClick={lever}>{libres.length ? 'Partir sans attendre' : 'Lever les bannières'}</Bouton>
                <p className="petit doux" style={{ marginTop: 8 }}>{libres.length ? `${libres.length > 1 ? `Les ${libres.length} places libres seront jouées` : 'La place libre sera jouée'} par l’ordinateur. Les retardataires toucheront le même lien et prendront sa place, même en pleine partie.` : (salon.obstacles[0] ?? 'Tout le monde est là. On y va ?')}</p>
              </>
            ) : (
              <p className="doux">Votre place est gardée, même page fermée. {salon.joueurs.find((j) => j.kind === 'humain' && !j.moi)?.nom ?? 'L’hôte'} et les autres vous attendent : celui qui a créé la partie donne le départ.</p>
            )}
            <div style={{ marginTop: 12 }}><Prevenir /></div>
            <AutreAppareil code={code} />
          </div>
        </div>
      ) : null}
      {salon && moi && regle ? (
        <Fenetre titre="Votre cousin, votre départ" large={1160} onFermer={() => setRegle(false)} pied={<Bouton genre="or" onClick={() => { setRegle(false); if (!moi.pret) void faire(() => modifier(code, { pret: true })); }}>C’est bon</Bouton>}>
          <ChoixCousin hero={moi.heros ?? mien.hero} faction={moi.faction ?? 'granit'} pris={pris(salon, moi.slot, 'heros')} verrou={travail} choisir={(hero, faction) => void faire(async () => modifier(code, { ...(faction !== moi.faction ? { faction } : {}), heros: hero, ...(moi.nom === HEROES[moi.heros ?? '']?.name ? { nom: nomLibre(HEROES[hero]?.name ?? 'Un cousin', salon.joueurs, moi.slot) } : {}) }))} />
          <h3 style={{ color: '#f4d391', margin: '16px 0 8px' }}>Votre départ</h3>
          <ChoixDepart carte={salon.versions.carte} start={(moi.depart as StartKey | null) ?? null} pris={pris(salon, moi.slot, 'depart')} choisir={(k) => { if (k) void faire(() => modifier(code, { depart: k })); }} />
        </Fenetre>
      ) : null}
    </Page>
  );
}

function Banniere({ j, salon, travail, confier }: { j: PartySeatPublic; salon: PartySalonPayload; travail: boolean; confier: (p: 'prudent' | 'equilibre' | 'agressif' | 'expert' | null) => void }): ReactElement {
  return (
    <div className="tuile" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 9, marginBottom: 8, flexWrap: 'wrap', borderColor: j.moi ? '#ffe09a' : undefined }} data-slot={j.slot}>
      {j.heros ? <img src={imgHeros(j.heros)} alt="" style={{ width: 52, height: 62, objectFit: 'cover', objectPosition: '50% 10%', borderRadius: 6, border: `2px solid ${couleurDe(j.slot)}` }} /> : <span style={{ width: 52, height: 62, borderRadius: 6, border: `2px dashed ${couleurDe(j.slot)}`, display: 'grid', placeItems: 'center' }}><Icon name="banniere" size={26} /></span>}
      <div style={{ flex: 1, minWidth: 130 }}>
        <div className="ton-or">{j.nom ?? (j.kind === 'ia' ? 'Ordinateur' : 'Place libre')}</div>
        <div className="petit doux">{j.kind === 'libre' ? 'On attend quelqu’un…' : HEROES[j.heros ?? '']?.name === j.nom ? nomDepart(j.depart) : `${HEROES[j.heros ?? '']?.name ?? ''} · ${nomDepart(j.depart)}`}</div>
      </div>
      {j.kind === 'libre' ? (
        <>
          {salon.hote ? <Bouton taille="mini" inactif={travail} onClick={() => confier(FORCE_PAR_DEFAUT)}>Donner à l’ordinateur</Bouton> : null}
        </>
      ) : j.kind === 'ia' ? (
        salon.hote ? (
          <>
            <select className="champ" style={{ width: 'auto' }} aria-label="Caractère de l’ordinateur" value={j.profilIa ?? 'equilibre'} disabled={travail} onChange={(e) => confier(e.target.value as 'prudent')}>
              <option value="prudent">Promenade</option>
              <option value="equilibre">Chevalier</option>
              {forceOuverte('agressif') ? <option value="agressif">Baron</option> : null}
              {forceOuverte('expert') ? <option value="expert">Comte</option> : null}
            </select>
            <Bouton taille="mini" genre="nu" inactif={travail} onClick={() => confier(null)}>Libérer</Bouton>
          </>
        ) : null
      ) : (
        <span className={`puce ${j.pret ? 'bon' : ''}`}>{j.pret ? 'prêt' : 'réfléchit'}</span>
      )}
    </div>
  );
}
