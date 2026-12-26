/** Jouer avec les cousins : ouvrir une partie, partager le lien, choisir sa bannière, attendre son tour. */
import { useEffect, useState, type ReactElement } from 'react';
import { HEROES } from '@auvergne/content';
import type { FactionId } from '@auvergne/engine';
import type { StartKey } from '@auvergne/map';
import { libelleAttente, type MyPartiesPayload, type PartySalonPayload, type PartySeatPublic } from '@auvergne/protocol';
import { abandonner, codeValide, copierDansPressePapier, creerPartie, ErreurPartie, jetonDe, lancer, lienDePartage, mesPartiesSilencieuses, modifier, normaliserCode, reglerIa, rejoindre } from '../online/api.js';
import { ErreurEntree, installerPartieEnLigne } from '../online/partie.js';
import { autorisationNotifications, demanderNotifications } from '../online/rappels.js';
import { useSession, useSessionDe } from '../online/session.js';
import { navigate } from '../router.js';
import { Bouton, couleurDe, Icon, imgHeros, sonner } from '../ui/bases.js';
import { ChoixMaison, departLibre, herosLibre, nomDepart, type Maison } from './maison.js';
import { graine, Page } from './menus.js';
import { regie } from './regie.js';

const PANNE = 'Le serveur des parties est injoignable. Réessayez dans un instant : rien n’est perdu.';
const dire = (e: unknown): string => (e instanceof ErreurPartie || e instanceof ErreurEntree ? e.message : PANNE);

export function Prevenir(): ReactElement | null {
  const [a, setA] = useState(autorisationNotifications);
  if (a !== 'default') return a === 'granted' ? <p className="petit ton-vert">Votre navigateur vous préviendra quand ce sera à vous.</p> : null;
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
      <div className="duo">
        <div>
          <div className="section">
            <h3>Mes parties</h3>
            {mes === undefined ? <p className="doux">On demande au serveur…</p> : mes === null ? <p className="doux">{PANNE}</p> : l.length === 0 ? <p className="conte">Aucune partie. Il suffit d’un cousin et d’un peu de mauvaise foi.</p> : (
              l.map((p) => (
                <button key={p.code} type="button" className="tuile carton" style={{ marginBottom: 8, display: 'flex', gap: 14, alignItems: 'center' }} onClick={() => navigate({ name: 'en-ligne-partie', code: p.code })}>
                  {p.avatar ? <img src={imgHeros(p.avatar)} alt="" style={{ width: 52, height: 62, objectFit: 'cover', objectPosition: '50% 10%', borderRadius: 6, border: `2px solid ${couleurDe(p.monSlot)}` }} /> : <Icon name="banniere" size={40} />}
                  <div style={{ flex: 1 }}>
                    <h3>{p.code}</h3>
                    <div className="petit doux">{p.monNom || 'Bannière à choisir'} · {p.joueurs} maisons</div>
                  </div>
                  <span className={`puce ${p.monTour ? 'bon' : ''}`}>{p.statut === 'salon' ? 'au salon' : p.statut === 'terminee' ? 'terminée' : p.monTour ? 'à vous de jouer' : libelleAttente(p.attendu)}</span>
                </button>
              ))
            )}
            <Prevenir />
          </div>
        </div>
        <div>
          <div className="section">
            <h3>Ouvrir une partie</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              {[2, 3, 4, 5].map((k) => <Bouton key={k} taille="mini" genre={n === k ? 'or' : ''} onClick={() => setN(k)}>{k} maisons</Bouton>)}
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              {([['eclair', 'Éclair'], ['standard', 'Standard'], ['saga', 'Saga']] as const).map(([k, t]) => <Bouton key={k} taille="mini" genre={duree === k ? 'or' : ''} onClick={() => setDuree(k)}>{t}</Bouton>)}
            </div>
            <Bouton id="ouvrir-salon" genre="or" classe="large" icone="banniere" inactif={travail} onClick={creer}>{travail ? 'On ouvre le salon…' : 'Créer et obtenir le lien'}</Bouton>
          </div>
          <div className="section">
            <h3>Rejoindre avec un code</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="champ" aria-label="Code de la partie" placeholder="FOREZ-7K2P" maxLength={16} value={code} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && ouvrir()} />
              <Bouton inactif={!code.trim()} onClick={ouvrir}>Entrer</Bouton>
            </div>
          </div>
          <p className="conte petit">Chacun chez soi, chacun à son rythme. La partie dort sur le serveur entre deux tours. Trois jours de réflexion, c’est permis. Ricaner aussi.</p>
        </div>
      </div>
    </Page>
  );
}

const rang = (slot: string): number => Number(slot.slice(1));
type Slot = 'P1' | 'P2' | 'P3' | 'P4' | 'P5';

export function Salon({ code }: { code: string }): ReactElement {
  const session = useSessionDe(code);
  const e = useSession(session);
  const [travail, setTravail] = useState(false);
  const [avis, setAvis] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<{ slot: string; m: Maison } | null>(null);
  const [nom, setNom] = useState<string | null>(null);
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
        setAvis(dire(x));
      })
      .finally(() => setTravail(false));
  };

  const retour = (): void => navigate({ name: 'en-ligne' });
  if (!codeValide(code)) return <Page titre="Code inconnu" retour={retour}><p>« {code} » n’a pas la forme d’un code de partie. Un code ressemble à « FOREZ-7K2P ».</p></Page>;
  const enSalon = e.statut === 'salon' || e.statut === 'inconnu';
  return (
    <Page titre={e.statut === 'terminee' ? 'Partie terminée' : enSalon ? `Salon ${code}` : `Partie ${code}`} retour={retour}>
      {e.horsLigne ? <p className="tuile ton-rouge" role="status" style={{ padding: 12, marginBottom: 12 }}>Le serveur ne répond plus. On réessaie tout seul.</p> : null}
      {e.erreur ?? avis ? <p className="tuile ton-rouge" role="alert" style={{ padding: 12, marginBottom: 12 }}>{avis ?? e.erreur}</p> : null}
      {e.chargement && !salon ? <p className="doux">On ouvre la porte…</p> : null}

      {!enSalon && e.statut === 'en_cours' ? (
        <div className="tuile" style={{ padding: 26, textAlign: 'center', marginBottom: 20 }}>
          <Icon name={e.monTour ? 'epee' : 'sablier'} size={64} />
          <h2 style={{ color: '#ffe3a0', margin: '8px 0' }}>{e.monTour ? 'À vous de jouer' : (e.attente ?? libelleAttente(null))}</h2>
          <p className="doux" style={{ marginBottom: 16 }}>{e.monTour ? 'Prenez le temps qu’il faut. Personne ne voit votre carte.' : 'Rien à faire pour l’instant. Vous pouvez fermer cette page : la partie ne bouge pas.'}</p>
          {e.etat && jetonDe(code) ? <Bouton id="entrer-partie" genre="or" taille="grand" icone="carte" inactif={travail} onClick={entrer}>{e.monTour ? 'Entrer dans la partie' : 'Regarder la carte'}</Bouton> : null}
          <div style={{ marginTop: 14 }}><Prevenir /></div>
        </div>
      ) : null}
      {e.statut === 'terminee' ? <p className="tuile" style={{ padding: 20 }}>{salon?.gagnant ? `La maison ${salon.joueurs.find((j) => j.slot === salon.gagnant)?.nom ?? salon.gagnant} l’emporte.` : 'La partie est terminée.'}</p> : null}

      {salon && enSalon ? (
        <div className="duo">
          <div>
            {brouillon ? (
              <>
                <ChoixMaison m={brouillon.m} rang={rang(brouillon.slot)} herosPris={pris(salon, brouillon.slot, 'heros')} departsPris={pris(salon, brouillon.slot, 'depart')} changer={(p) => setBrouillon({ ...brouillon, m: { ...brouillon.m, ...p, ...(p.hero && brouillon.m.nom === HEROES[brouillon.m.hero]?.name ? { nom: HEROES[p.hero]?.name ?? '' } : {}) } })} />
                <div style={{ display: 'flex', gap: 10 }}>
                  <Bouton id="prendre-banniere" genre="or" inactif={travail ? true : brouillon.m.nom.trim() ? false : 'Donnez un nom à votre bannière.'} onClick={() => void faire(async () => {
                    const r = await rejoindre(code, { slot: brouillon.slot as Slot, nom: brouillon.m.nom.trim(), faction: brouillon.m.faction, heros: brouillon.m.hero, depart: brouillon.m.start });
                    setBrouillon(null);
                    session.adopterSalon(r.salon);
                    /* prendre une bannière, c'est être prêt : un clic de moins, et rien à oublier */
                    const pret = await modifier(code, { pret: true }).catch(() => r.salon);
                    document.querySelector('.page>.corps')?.scrollTo({ top: 0 });
                    return pret;
                  })}>Prendre cette bannière</Bouton>
                  <Bouton onClick={() => setBrouillon(null)}>Annuler</Bouton>
                </div>
              </>
            ) : (
              <>
                <div className="section">
                  <h3>Les bannières</h3>
                  {salon.joueurs.map((j) => <Banniere key={j.slot} j={j} salon={salon} libre={!moi} travail={travail} prendre={() => {
                    const f: FactionId = rang(j.slot) % 2 ? 'granit' : 'ermitage';
                    sonner('clic');
                    const h = herosLibre(f, pris(salon, j.slot, 'heros'));
                    setBrouillon({ slot: j.slot, m: { nom: HEROES[h]?.name ?? '', faction: f, hero: h, start: departLibre(pris(salon, j.slot, 'depart')) } });
                  }} confier={(p) => void faire(() => (p ? reglerIa(code, { slot: j.slot, action: 'confier', profil: p }) : reglerIa(code, { slot: j.slot, action: 'retirer' })))} />)}
                </div>
                {moi ? (
                  <>
                    {moi.pret ? null : <ChoixMaison
                      verrou={travail}
                      rang={rang(moi.slot)}
                      m={{ nom: nom ?? moi.nom ?? '', faction: moi.faction ?? 'granit', hero: moi.heros ?? '', start: (moi.depart ?? '') as StartKey }}
                      herosPris={pris(salon, moi.slot, 'heros')}
                      departsPris={pris(salon, moi.slot, 'depart')}
                      changer={(p) => {
                        if (p.nom !== undefined) return setNom(p.nom);
                        void faire(() => modifier(code, { ...(p.faction ? { faction: p.faction } : {}), ...(p.hero ? { heros: p.hero } : {}), ...(p.start ? { depart: p.start } : {}) }));
                      }}
                    />}
                    {nom !== null && nom !== moi.nom ? <Bouton taille="mini" onClick={() => void faire(async () => { const r = await modifier(code, { nom: nom.trim() || 'Sans nom' }); setNom(null); return r; })}>Garder ce nom</Bouton> : null}
                    <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                      <Bouton id="pret" genre={moi.pret ? '' : 'or'} inactif={travail} onClick={() => void faire(() => modifier(code, { pret: !moi.pret }))}>{moi.pret ? 'Changer de héros' : 'Je suis prêt'}</Bouton>
                      <Bouton genre="nu" inactif={travail} onClick={() => void faire(() => abandonner(code))}>Quitter la partie</Bouton>
                    </div>
                  </>
                ) : null}
              </>
            )}
          </div>
          <div>
            <Lien code={salon.code} lien={salon.lien || lienDePartage(code)} />
            {salon.obstacles.length ? (
              <div className="section">
                <h3>Avant de partir</h3>
                {salon.obstacles.map((o) => <p key={o} className="petit doux">• {o}</p>)}
              </div>
            ) : null}
            {salon.hote ? (
              <Bouton id="lever-bannieres" genre="or" classe="large" taille="grand" icone="banniere" inactif={travail ? true : salon.obstacles[0] ?? false} son="clic_lourd" onClick={() => void faire(() => lancer(code))}>Lever les bannières</Bouton>
            ) : (
              <p className="doux">{jetonDe(code) ? 'C’est l’hôte qui lève les bannières. Votre place est gardée, même page fermée.' : 'Prenez une bannière libre pour rejoindre la partie.'}</p>
            )}
            <div style={{ marginTop: 12 }}><Prevenir /></div>
          </div>
        </div>
      ) : null}
    </Page>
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

function Banniere({ j, salon, libre, travail, prendre, confier }: { j: PartySeatPublic; salon: PartySalonPayload; libre: boolean; travail: boolean; prendre: () => void; confier: (p: 'prudent' | 'equilibre' | 'agressif' | 'expert' | null) => void }): ReactElement {
  return (
    <div className="tuile" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 9, marginBottom: 8, flexWrap: 'wrap', borderColor: j.moi ? '#ffe09a' : undefined }} data-slot={j.slot}>
      {j.heros ? <img src={imgHeros(j.heros)} alt="" style={{ width: 52, height: 62, objectFit: 'cover', objectPosition: '50% 10%', borderRadius: 6, border: `2px solid ${couleurDe(j.slot)}` }} /> : <span style={{ width: 52, height: 62, borderRadius: 6, border: `2px dashed ${couleurDe(j.slot)}`, display: 'grid', placeItems: 'center' }}><Icon name="banniere" size={26} /></span>}
      <div style={{ flex: 1, minWidth: 130 }}>
        <div className="ton-or">{j.nom ?? (j.kind === 'ia' ? 'Ordinateur' : 'Bannière libre')}</div>
        <div className="petit doux">{j.kind === 'libre' ? 'À prendre' : `${HEROES[j.heros ?? '']?.name ?? ''} · ${nomDepart(j.depart)}`}</div>
      </div>
      {j.kind === 'libre' ? (
        <>
          {libre ? <Bouton taille="mini" genre="or" inactif={travail} onClick={prendre}>Choisir</Bouton> : null}
          {salon.hote ? <Bouton taille="mini" inactif={travail} onClick={() => confier('equilibre')}>Ordinateur</Bouton> : null}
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
