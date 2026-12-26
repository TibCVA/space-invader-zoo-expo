/** Jouer avec les cousins : ouvrir une partie, partager le lien, choisir sa bannière, attendre son tour. */
import { useEffect, useState, type ReactElement } from 'react';
import { HEROES } from '@auvergne/content';
import type { FactionId, HeroId } from '@auvergne/engine';
import type { StartKey } from '@auvergne/map';
import { DELAI_CONFIER_MS, libelleAttente, type MyPartiesPayload, type PartySalonPayload, type PartySeatPublic } from '@auvergne/protocol';
import { abandonner, codeValide, confier, copierDansPressePapier, creerPartie, lancer, lienDePartage, lienPrive, mesPartiesSilencieuses, modifier, normaliserCode, reglerIa, rejoindre, reprendreMain } from '../online/api.js';
import { dire, installerPartieEnLigne, signalerRupture } from '../online/partie.js';
import { autorisationNotifications, demanderNotifications, verifierNotifications } from '../online/rappels.js';
import { useSession, useSessionDe } from '../online/session.js';
import { navigate } from '../router.js';
import { tempsEcoule } from '../screens/format.js';
import { Bouton, couleurDe, Fenetre, Icon, imgHeros } from '../ui/bases.js';
import { ChoixCousin, ChoixDepart, departLibre, herosLibre, nomDepart } from './maison.js';
import { DUREES, graine, jouer, Page } from './menus.js';
import { regie } from './regie.js';

/** On ne promet un rappel que s'il peut partir, et on dit jusqu'où il porte. */
export function Prevenir(): ReactElement {
  const [a, setA] = useState(autorisationNotifications);
  useEffect(() => void verifierNotifications().then(setA), []);
  if (a === 'granted') return <p className="petit ton-vert">Gardez cette page ouverte, même cachée derrière une autre : elle vous sonnera quand ce sera à vous. Fermée, elle se tait.</p>;
  if (a !== 'default') return <p className="petit doux">{a === 'denied' ? 'Les rappels sont coupés dans les réglages de votre navigateur.' : 'Pas de rappel possible sur cet appareil.'} Repassez de temps en temps : l’accueil dira « à vous ! ».</p>;
  return (
    <Bouton taille="mini" icone="cloche" onClick={() => void demanderNotifications().then(setA)}>
      Me prévenir quand c’est à moi
    </Bouton>
  );
}

export function EnLigne(): ReactElement {
  const [n, setN] = useState(3);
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
    void creerPartie({ bannieres: n, duree, victoire: 'derniere_banniere', graine: graine() })
      .then((c) => navigate({ name: 'en-ligne-partie', code: c.code }))
      .catch((e: unknown) => setErreur(dire(e)))
      .finally(() => setTravail(false));
  };
  const ouvrir = (): void => {
    const c = normaliserCode(code);
    if (!codeValide(c)) return setErreur('Ce code ne ressemble pas à un code de partie. Il a la forme « FOREZ-7K2P ».');
    navigate({ name: 'en-ligne-partie', code: c });
  };
  const l = [...(mes?.parties ?? [])].sort((a, b) => Number(b.monTour) - Number(a.monTour) || (a.majLe < b.majLe ? 1 : -1));
  return (
    <Page titre="Avec les cousins" retour={() => navigate({ name: 'accueil' })}>
      {erreur ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 14 }}>{erreur}</p> : null}
      {mes === null ? <p className="tuile ton-rouge" role="status" style={{ padding: 12, marginBottom: 14 }}>{dire(null)}</p> : null}
      {l.length ? (
        <div className="section">
          <h3>Vos parties en cours</h3>
          <div className="choix" style={{ '--m': '330px' } as never}>
            {l.map((p) => (
              <button key={p.code} type="button" className={`tuile carton partie${p.monTour ? ' a-moi' : ''}`} onClick={() => navigate({ name: 'en-ligne-partie', code: p.code })}>
                {p.avatar ? <img src={imgHeros(p.avatar)} alt="" style={{ borderColor: couleurDe(p.monSlot) }} /> : <Icon name="banniere" size={44} />}
                <span>
                  <h3>{p.monNom || 'Place à prendre'}</h3>
                  <span className="petit doux">{p.code} · {p.joueurs} maisons</span>
                </span>
                <span className={`puce ${p.monTour ? 'bon' : ''}`}>{p.statut === 'salon' ? 'au salon' : p.statut === 'terminee' ? 'terminée' : p.monTour ? 'à vous !' : libelleAttente(p.attendu)}</span>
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
          <div className="rang-boutons" role="radiogroup" aria-label="Nombre de maisons">
            {[2, 3, 4, 5].map((k) => <Bouton key={k} taille="mini" genre={n === k ? 'or' : ''} onClick={() => setN(k)}>{k} maisons</Bouton>)}
          </div>
          <select className="champ" aria-label="Durée de la partie" value={duree} onChange={(e) => setDuree(e.target.value as 'standard')}>
            {DUREES.map((d) => <option key={d.id} value={d.id}>{d.nom} : {d.texte}</option>)}
          </select>
          <Bouton id="ouvrir-salon" genre="or" taille="grand" classe="large" icone="banniere" inactif={travail} onClick={creer}>{travail ? 'On ouvre le salon…' : 'Créer la partie'}</Bouton>
          <p className="petit doux">Vous aurez un lien à envoyer aux cousins. Les places vides peuvent être jouées par l’ordinateur.</p>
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
            {[2, 3, 4, 5].map((k) => <Bouton key={k} id={`autour-${k}`} genre={k === 2 ? 'or' : ''} onClick={() => jouer(k)}>{k} joueurs</Bouton>)}
          </div>
        </section>
      </div>
    </Page>
  );
}

/** Le premier cousin libre du clan le moins fourni. */
function parDefaut(salon: PartySalonPayload | null, pris: readonly string[]): { hero: HeroId; faction: FactionId } {
  const n = (f: FactionId): number => salon?.joueurs.filter((j) => j.faction === f && j.kind !== 'libre').length ?? 0;
  const faction: FactionId = n('granit') > n('ermitage') ? 'ermitage' : 'granit';
  return { faction, hero: herosLibre(faction, pris) };
}
type Slot = 'P1' | 'P2' | 'P3' | 'P4' | 'P5';

export function Salon({ code }: { code: string }): ReactElement {
  const session = useSessionDe(code);
  const e = useSession(session);
  const [travail, setTravail] = useState(false);
  const [avis, setAvis] = useState<string | null>(null);
  const [elu, setElu] = useState<{ hero: HeroId; faction: FactionId; start: StartKey | null } | null>(null);
  const [regle, setRegle] = useState(false);
  const salon = e.salon;
  const moi = salon?.joueurs.find((j) => j.moi) ?? null;
  const pris = (l: PartySalonPayload, sauf: string, k: 'heros' | 'depart'): string[] => l.joueurs.filter((j) => j.slot !== sauf).map((j) => j[k]).filter((x): x is string => x !== null);

  const faire = async (f: () => Promise<PartySalonPayload | void>): Promise<void> => {
    setTravail(true);
    setAvis(null);
    try {
      const r = await f();
      if (r) session.adopterSalon(r);
      else await session.rafraichir(true);
    } catch (x) {
      setAvis(dire(x));
    } finally {
      setTravail(false);
    }
  };
  const entrer = (): void => {
    if (!e.etat) return;
    setTravail(true);
    regie().patienter('On déplie la carte du Forez…');
    void installerPartieEnLigne(e.etat)
      .then(() => navigate({ name: 'partie' }))
      .catch((x: unknown) => {
        regie().patienter(null);
        if (!signalerRupture(x)) setAvis(dire(x));
      })
      .finally(() => setTravail(false));
  };

  const retour = (): void => navigate({ name: 'en-ligne' });
  if (!codeValide(code)) return <Page titre="Code inconnu" retour={retour}><p>« {code} » n’a pas la forme d’un code de partie. Un code ressemble à « FOREZ-7K2P ».</p></Page>;
  const enSalon = e.statut === 'salon' || e.statut === 'inconnu';
  const libres = salon?.joueurs.filter((j) => j.kind === 'libre') ?? [];
  const place = libres[0] ?? null;
  const herosPris = salon ? pris(salon, '', 'heros') : [];
  /* le clan le moins fourni d'abord : la guerre des cousins se joue à deux clans */
  const mien = elu && !herosPris.includes(elu.hero) ? elu : { ...parDefaut(salon, herosPris), start: elu?.start ?? null };
  const prendre = (): void => {
    if (!salon || !place || travail) return;
    void faire(async () => {
      const r = await rejoindre(code, { slot: place.slot as Slot, nom: HEROES[mien.hero]?.name ?? 'Sans nom', faction: mien.faction, heros: mien.hero, depart: mien.start ?? departLibre(pris(salon, place.slot, 'depart')) });
      session.adopterSalon(r.salon);
      /* prendre une place, c'est être prêt : un clic de moins, et rien à oublier */
      const pret = await modifier(code, { pret: true }).catch(() => r.salon);
      document.querySelector('.page>.corps')?.scrollTo({ top: 0 });
      return pret;
    });
  };
  const aChoisir = Boolean(salon && enSalon && !moi && place);
  return (
    <Page pied={aChoisir ? <Bouton id="prendre-banniere" genre="or" taille="grand" icone="banniere" inactif={travail} son="clic_lourd" onClick={prendre}>{travail ? 'On vous installe…' : `Je suis ${HEROES[mien.hero]?.name}`}</Bouton> : undefined} titre={aChoisir ? 'Qui êtes-vous ?' : e.statut === 'terminee' ? 'Partie terminée' : enSalon ? `Salon ${code}` : `Partie ${code}`} retour={retour}>
      {e.horsLigne ? <p className="tuile ton-rouge" role="status" style={{ padding: 12, marginBottom: 12 }}>Le serveur ne répond plus. On réessaie tout seul.</p> : null}
      {e.erreur ?? avis ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 12 }}>{avis ?? e.erreur}</p> : null}
      {e.chargement && !salon ? <p className="doux">On ouvre la porte…</p> : null}

      {!enSalon && e.statut === 'en_cours' ? (
        <div className="tuile" style={{ padding: 26, textAlign: 'center', marginBottom: 20 }}>
          <Icon name={e.monTour ? 'epee' : 'sablier'} size={64} />
          <h2 style={{ color: '#ffe3a0', margin: '8px 0' }}>{e.monTour ? 'À vous de jouer' : (e.attente ?? libelleAttente(null))}</h2>
          <p className="doux" style={{ marginBottom: 16 }}>{e.monTour ? 'Prenez le temps qu’il faut. Personne ne voit votre carte.' : `Depuis ${tempsEcoule(e.majLe ?? '')}. Vous pouvez fermer cette page : la partie ne bouge pas.`}</p>
          {e.etat && e.monSlot ? <Bouton id="entrer-partie" genre="or" taille="grand" icone="carte" inactif={travail} onClick={entrer}>{e.monTour ? 'Entrer dans la partie' : 'Regarder la carte'}</Bouton> : null}
          {moi?.confiee ? <p style={{ marginTop: 14 }}>L’ordinateur tient votre bannière depuis votre longue absence. <Bouton id="reprendre-main" taille="mini" genre="or" inactif={travail} onClick={() => void faire(() => reprendreMain(code))}>La reprendre</Bouton></p> : null}
          {!e.monTour && e.monSlot && e.majLe ? <Retardataire majLe={e.majLe} qui={salon?.joueurs.find((j) => j.slot === e.activePlayer) ?? null} travail={travail} confier={() => void faire(() => confier(code))} /> : null}
          <div style={{ marginTop: 14 }}><Prevenir /></div>
          {e.monSlot ? <AutreAppareil code={code} /> : null}
        </div>
      ) : null}
      {e.codeErreur === 'versions_incompatibles' ? <p style={{ marginBottom: 12 }}><Bouton genre="or" onClick={() => location.reload()}>Recharger la page</Bouton></p> : null}
      {e.statut === 'terminee' ? <p className="tuile" style={{ padding: 20 }}>{salon?.gagnant ? `La maison ${salon.joueurs.find((j) => j.slot === salon.gagnant)?.nom ?? salon.gagnant} l’emporte.` : 'La partie est terminée.'}</p> : null}

      {salon && enSalon && !moi && place ? (
        <>
          <p className="conte" style={{ marginBottom: 12 }}>{salon.hote ? 'Choisissez votre cousin. Juste après, vous aurez le lien à envoyer.' : 'On vous attend ! Choisissez votre cousin, et vous êtes de la partie.'}</p>
          <ChoixCousin hero={mien.hero} faction={mien.faction} pris={herosPris} choisir={(hero, faction) => setElu({ ...mien, hero, faction })} valider={prendre} verrou={travail} />
        </>
      ) : null}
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
            <Lien code={salon.code} lien={salon.lien || lienDePartage(code)} />
            {salon.hote ? (
              <>
                <Bouton id="lever-bannieres" genre="or" classe="large" taille="grand" icone="banniere" inactif={travail ? true : libres.length ? false : (salon.obstacles[0] ?? false)} son="clic_lourd" onClick={() => void faire(async () => {
                  /* les chaises vides reviennent à l'ordinateur : personne n'attend personne */
                  for (const j of libres) session.adopterSalon(await reglerIa(code, { slot: j.slot, action: 'confier', profil: 'equilibre' }));
                  return lancer(code);
                })}>{libres.length ? 'Partir sans attendre' : 'Lever les bannières'}</Bouton>
                <p className="petit doux" style={{ marginTop: 8 }}>{libres.length ? `${libres.length > 1 ? `Les ${libres.length} places libres seront jouées` : 'La place libre sera jouée'} par l’ordinateur. Ou attendez vos cousins : la table se remplit toute seule.` : (salon.obstacles[0] ?? 'Tout le monde est là. On y va ?')}</p>
              </>
            ) : (
              <p className="doux">Votre place est gardée, même page fermée. C’est l’hôte qui donne le départ.</p>
            )}
            <div style={{ marginTop: 12 }}><Prevenir /></div>
            <AutreAppareil code={code} />
          </div>
        </div>
      ) : null}
      {salon && moi && regle ? (
        <Fenetre titre="Votre cousin, votre départ" large={1160} onFermer={() => setRegle(false)} pied={<Bouton genre="or" onClick={() => { setRegle(false); if (!moi.pret) void faire(() => modifier(code, { pret: true })); }}>C’est bon</Bouton>}>
          <ChoixCousin hero={moi.heros ?? mien.hero} faction={moi.faction ?? 'granit'} pris={pris(salon, moi.slot, 'heros')} verrou={travail} choisir={(hero, faction) => void faire(async () => modifier(code, { ...(faction !== moi.faction ? { faction } : {}), heros: hero, nom: HEROES[hero]?.name ?? 'Sans nom' }))} />
          <h3 style={{ color: '#f4d391', margin: '16px 0 8px' }}>Votre départ</h3>
          <ChoixDepart start={(moi.depart as StartKey | null) ?? null} pris={pris(salon, moi.slot, 'depart')} choisir={(k) => { if (k) void faire(() => modifier(code, { depart: k })); }} />
        </Fenetre>
      ) : null}
    </Page>
  );
}

/**
 * Un cousin qui tarde. Passé 48 h, tout joueur assis peut confier la bannière à
 * l'ordinateur, et pas seulement l'hôte : l'absent, c'est peut-être lui.
 */
function Retardataire({ majLe, qui, travail, confier }: { majLe: string; qui: PartySeatPublic | null; travail: boolean; confier: () => void }): ReactElement | null {
  const [sur, setSur] = useState(false);
  if (qui?.kind !== 'humain' || Date.now() - Date.parse(majLe) < DELAI_CONFIER_MS) return null;
  return (
    <div style={{ marginTop: 14 }}>
      {sur ? <p className="petit" style={{ marginBottom: 8 }}>L’ordinateur jouera pour {qui.nom ?? 'cette maison'}, qui pourra reprendre sa bannière en revenant. Prévenez-le quand même, c’est la famille.</p> : null}
      <Bouton id="confier-banniere" taille="mini" genre={sur ? 'or' : ''} icone="sablier" inactif={travail} onClick={() => (sur ? confier() : setSur(true))}>{sur ? 'Oui, on avance' : 'Confier sa bannière à l’ordinateur'}</Bouton>
    </div>
  );
}

/** La clef de MA bannière, à garder pour soi : rien à voir avec le lien d'invitation. */
function AutreAppareil({ code }: { code: string }): ReactElement | null {
  const [ouvert, setOuvert] = useState(false);
  const [fait, setFait] = useState(false);
  const lien = lienPrive(code);
  if (!lien) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <Bouton id="autre-appareil" taille="mini" genre="nu" icone="coffre" onClick={() => { setOuvert(true); void copierDansPressePapier(lien).then(setFait); }}>Continuer sur un autre appareil</Bouton>
      {ouvert ? (
        <div className="tuile" style={{ padding: 12, marginTop: 8, textAlign: 'center' }}>
          <p className="ton-rouge">{fait ? 'Lien copié. ' : ''}Ce lien est la clef de votre bannière : ne l’envoyez qu’à vous-même. Un cousin qui l’ouvre joue à votre place.</p>
          <input className="champ" readOnly value={lien} aria-label="Lien privé de votre bannière" onFocus={(x) => x.target.select()} style={{ margin: '8px 0', fontSize: '.86em' }} />
          <p className="petit doux">Ouvrez-le sur l’autre appareil, et reprenez où vous en étiez.</p>
        </div>
      ) : null}
    </div>
  );
}

function Lien({ code, lien }: { code: string; lien: string }): ReactElement {
  const [fait, setFait] = useState(false);
  const partage = typeof navigator !== 'undefined' && 'share' in navigator;
  return (
    <div className="section">
      <h3>Le lien à envoyer</h3>
      <div className="tuile" style={{ padding: 14, textAlign: 'center' }}>
        <div style={{ font: '700 1.7em var(--titre)', color: '#ffe3a0', letterSpacing: '.06em' }}>{code}</div>
        <input className="champ" readOnly value={lien} aria-label="Lien de la partie" onFocus={(e) => e.target.select()} style={{ margin: '8px 0', fontSize: '.86em' }} />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <Bouton taille="mini" genre="or" onClick={() => void copierDansPressePapier(lien).then(setFait)}>{fait ? 'Copié !' : 'Copier'}</Bouton>
          {partage ? <Bouton taille="mini" onClick={() => void navigator.share({ title: 'Une partie dans le Forez', text: 'Viens défendre ton honneur, ou ce qu’il en reste.', url: lien }).catch(() => undefined)}>Partager</Bouton> : null}
        </div>
      </div>
    </div>
  );
}

function Banniere({ j, salon, travail, confier }: { j: PartySeatPublic; salon: PartySalonPayload; travail: boolean; confier: (p: 'prudent' | 'equilibre' | 'agressif' | 'expert' | null) => void }): ReactElement {
  return (
    <div className="tuile" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 9, marginBottom: 8, flexWrap: 'wrap', borderColor: j.moi ? '#ffe09a' : undefined }} data-slot={j.slot}>
      {j.heros ? <img src={imgHeros(j.heros)} alt="" style={{ width: 52, height: 62, objectFit: 'cover', objectPosition: '50% 10%', borderRadius: 6, border: `2px solid ${couleurDe(j.slot)}` }} /> : <span style={{ width: 52, height: 62, borderRadius: 6, border: `2px dashed ${couleurDe(j.slot)}`, display: 'grid', placeItems: 'center' }}><Icon name="banniere" size={26} /></span>}
      <div style={{ flex: 1, minWidth: 130 }}>
        <div className="ton-or">{j.nom ?? (j.kind === 'ia' ? 'Ordinateur' : 'Place libre')}</div>
        <div className="petit doux">{j.kind === 'libre' ? 'On attend un cousin…' : `${HEROES[j.heros ?? '']?.name ?? ''} · ${nomDepart(j.depart)}`}</div>
      </div>
      {j.kind === 'libre' ? (
        <>
          {salon.hote ? <Bouton taille="mini" inactif={travail} onClick={() => confier('equilibre')}>Donner à l’ordinateur</Bouton> : null}
        </>
      ) : j.kind === 'ia' ? (
        salon.hote ? (
          <>
            <select className="champ" style={{ width: 'auto' }} aria-label="Caractère de l’ordinateur" value={j.profilIa ?? 'equilibre'} disabled={travail} onChange={(e) => confier(e.target.value as 'prudent')}>
              <option value="prudent">Promenade</option>
              <option value="equilibre">Chevalier</option>
              <option value="agressif">Baron</option>
              <option value="expert">Comte</option>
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
