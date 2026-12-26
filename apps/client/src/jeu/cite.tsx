/** La cité : on y bâtit, on y lève des troupes, on y boit un coup et on y marchande. */
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { BUILDINGS, CREATURES, HEROES, SPELLS } from '@auvergne/content';
import { townIncome, weeklyGrowth } from '@auvergne/engine';
import type { BuildingId, GameState, ResourceKey, TownState } from '@auvergne/engine';
import { modeleDe } from '../cite/plan.js';
import { navigate } from '../router.js';
import { apercuEchange, destinataireRecrues, marcheOuvert, minimumUtile, offresAmelioration, offresBatiments, offresRecrues, ongletDe, taverneDe, type OffreBatiment } from '../screens/cite-offres.js';
import { nombre } from '../screens/format.js';
import { specialiteDe } from '../logique/specialites.js';
import { rangeesDArmee, type RangeeDArmee } from '../screens/heros-actions.js';
import { CHARTES, charteOffrable, commandeDeCharte } from '../screens/politiques.js';
import { dispatch, selectionner, useApp } from '../state/store.js';
import { Bouton, bulle, couleurDe, Cout, Creature, Curseur, Fenetre, fenetreOuverte, FicheCreature, Icon, Icone, NOMS_RESSOURCES, Portrait, Ressource, RESSOURCES, sonner } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { Tete } from './aventure.js';
import { FicheHeros, Niveau } from './heros.js';
import { regie } from './regie.js';
import { Troupes } from './troupes.js';

type Panneau = 'batir' | 'recruter' | 'taverne' | 'marche' | 'guilde' | 'charte' | 'heros' | null;
export const imgBatiment = (id: BuildingId): string => `/img/batiments/${modeleDe(id)}.webp`;

export function EcranCite(): ReactElement | null {
  const lieu = utiliser(regie().etat, (e) => e.lieu);
  const uid = utiliser(regie().etat, (e) => e.cite);
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const t = uid ? g?.towns[uid] : null;
  if (lieu !== 'cite' || !g || !moi || !t) return null;
  return <Cite g={g} moi={moi} t={t} />;
}

function Cite({ g, moi, t }: { g: GameState; moi: NonNullable<GameState['activePlayer']>; t: TownState }): ReactElement {
  const [p, ouvrir] = useState<Panneau>(null);
  const [accent, setAccent] = useState<string | null>(null);
  const [survol, setSurvol] = useState<{ id: string; x: number; y: number } | null>(null);
  const occupe = utiliser(regie().etat, (e) => e.occupe);
  const main = t.owner === moi && g.activePlayer === moi && !occupe;
  const revenu = useMemo(() => townIncome(g, t), [g, t]);
  const mienne = g.players[moi]!.towns;
  const visiteur = t.visitingHero ? g.heroes[t.visitingHero] : null;
  const rangees = useMemo<RangeeDArmee[]>(() => {
    const garnison: RangeeDArmee = { ref: { kind: 'garrison', uid: t.uid }, titre: 'Garnison', piles: t.garrison };
    if (!visiteur || visiteur.owner !== moi) return [garnison];
    const r = rangeesDArmee(g, visiteur);
    return [garnison, ...r.filter((x) => x.ref.kind === 'hero')];
  }, [g, t, visiteur, moi]);

  useEffect(() => {
    const c = regie().cite;
    if (!c) return;
    c.evenements.survol = (id) => {
      const a = id ? c.ancre(id) : null;
      setSurvol(id && a ? { id, ...a } : null);
    };
    c.evenements.clic = (id) => {
      if (!id || fenetreOuverte()) return;
      sonner('clic');
      const d = BUILDINGS[id];
      setAccent(id);
      ouvrir(d?.grants.some((x) => x.kind === 'mage_guild') ? 'guilde' : ongletDe(id));
    };
    return () => {
      c.evenements.survol = undefined;
      c.evenements.clic = undefined;
    };
  }, [t.uid]);

  useEffect(() => {
    void regie().cite?.synchroniser(t);
  }, [t]);

  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (fenetreOuverte()) return;
      const x = e.key.toLowerCase();
      if (x === 'escape') sortir();
      else if (x === 'b') ouvrir('batir');
      else if (x === 'r') ouvrir('recruter');
      else if (x === 'm' && marcheOuvert(t)) ouvrir('marche');
      else if (x === 'arrowright' || x === 'arrowleft') voisine(x === 'arrowright' ? 1 : -1);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  const voisine = (d: number): void => {
    const i = mienne.indexOf(t.uid);
    const u = mienne[(i + d + mienne.length) % mienne.length];
    if (u && u !== t.uid) navigate({ name: 'partie-cite', uid: u });
  };
  const sortir = (): void => {
    sonner('page');
    if (visiteur && visiteur.owner === moi) selectionner({ kind: 'heros', uid: visiteur.uid });
    navigate({ name: 'partie' });
  };
  const chantiers = offresBatiments(g, t).filter((o) => o.possible).length;
  const recrues = offresRecrues(g, t).reduce((a, o) => a + Math.min(o.disponibles, o.abordables), 0);
  const niveau = visiteur?.pendingLevelUp && visiteur.owner === moi;

  return (
    <>
      <div className="hud cite">
        <Tete g={g} moi={moi} />
        <div className="cite-nom">
          <h1>{t.name}</h1>
          <div>
            <Cout cout={revenu} signe /> <span className="petit doux">par jour</span>
          </div>
        </div>
        {survol && !p ? (
          <div className="bat-nom" style={{ left: survol.x, top: survol.y }}>
            {BUILDINGS[survol.id]?.name}
          </div>
        ) : null}
        <div className="outils">
          <Icone id="cite-batir" nom="marteau" titre="Bâtir" touche="B" aide={t.builtThisTurn ? 'Un ouvrage par jour, et celui d’aujourd’hui est fait.' : chantiers ? `${chantiers} ouvrages à votre portée.` : 'Rien d’abordable pour l’instant.'} point={!t.builtThisTurn && chantiers ? chantiers : null} onClick={() => { setAccent(null); ouvrir('batir'); }} />
          <Icone id="cite-recruter" nom="epee" titre="Recruter" touche="R" aide="Lever les troupes disponibles dans vos demeures." point={recrues || null} onClick={() => { setAccent(null); ouvrir('recruter'); }} />
          <Icone nom="coeur" titre="Taverne" aide="On y embauche des héros. On y boit, aussi." inactif={!taverneDe(g, t).ouverte} onClick={() => ouvrir('taverne')} />
          <Icone nom="coffre" titre="Marché" touche="M" aide={marcheOuvert(t) ? 'Échanger une ressource contre une autre.' : 'Il faut d’abord bâtir le marché.'} inactif={!marcheOuvert(t)} onClick={() => ouvrir('marche')} />
          <Icone nom="livre" titre="Guilde" aide={t.spells.length ? 'Les sorts enseignés ici.' : 'Aucune guilde pour l’instant.'} inactif={!t.spells.length} onClick={() => ouvrir('guilde')} />
          {charteOffrable(t) ? <Icone nom="parchemin" titre="Accorder une charte" aide="Un choix définitif, qui donne son caractère à la cité." point="!" onClick={() => ouvrir('charte')} /> : null}
        </div>
        <div className="cite-bas">
          <div className="tuile garnisons">
            <Troupes g={g} rangees={rangees} verrou={!main} tetes={[<span key="g" className="portrait" style={{ width: 50, height: 50, display: 'grid', placeItems: 'center' }} {...bulle('La garnison tient les murs quand vous n’y êtes pas.')}><Icon name="tour" size={32} /></span>, ...(visiteur && visiteur.owner === moi ? [<Portrait key="v" heros={visiteur.def} niveau={visiteur.level} taille={50} couleur={couleurDe(visiteur.owner)} onClick={() => ouvrir('heros')} aide={`${HEROES[visiteur.def]?.name}, en visite`} />] : [])]} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {mienne.length > 1 ? <Icone nom="chevron" titre="Cité suivante" touche="→" onClick={() => voisine(1)} /> : null}
            <Bouton id="quitter-cite" genre="or" icone="carte" onClick={sortir} touche="Échap">
              Vers la carte
            </Bouton>
          </div>
        </div>
      </div>
      {p === 'batir' ? <Batir g={g} t={t} main={main} accent={accent} fermer={() => ouvrir(null)} /> : null}
      {p === 'recruter' ? <Recruter g={g} t={t} main={main} accent={accent} fermer={() => ouvrir(null)} batir={() => ouvrir('batir')} /> : null}
      {p === 'taverne' ? <Taverne g={g} t={t} main={main} fermer={() => ouvrir(null)} /> : null}
      {p === 'marche' ? <Marche g={g} moi={moi} main={main} fermer={() => ouvrir(null)} /> : null}
      {p === 'guilde' ? <Guilde t={t} fermer={() => ouvrir(null)} /> : null}
      {p === 'charte' ? <Charte t={t} main={main} fermer={() => ouvrir(null)} /> : null}
      {p === 'heros' && visiteur ? <FicheHeros uid={visiteur.uid} fermer={() => ouvrir(null)} /> : null}
      {niveau && !p && !occupe ? <Niveau uid={visiteur.uid} /> : null}
    </>
  );
}

/* ───────────────── Bâtir ───────────────── */

function familleDe(id: BuildingId): 'cite' | 'troupes' | 'defense' | 'savoir' {
  const d = BUILDINGS[id];
  if (!d) return 'cite';
  if (d.grants.some((x) => x.kind === 'dwelling' || x.kind === 'upgrade')) return 'troupes';
  if (d.grants.some((x) => x.kind === 'defense')) return 'defense';
  if (d.grants.some((x) => x.kind === 'mage_guild' || x.kind === 'mana')) return 'savoir';
  return 'cite';
}
const FAMILLES = [
  ['troupes', 'Demeures des troupes'],
  ['cite', 'Commerce et gouvernement'],
  ['savoir', 'Savoir'],
  ['defense', 'Défense'],
] as const;

/** Ce que rapporte un ouvrage, dit en une ligne. */
export function apport(id: BuildingId): string {
  const d = BUILDINGS[id];
  if (!d) return '';
  return d.grants
    .map((x) => {
      switch (x.kind) {
        case 'dwelling':
          return `Recrute : ${CREATURES[x.creature]?.namePlural}, ${x.growth} par semaine`;
        case 'upgrade':
          return `Améliore : ${CREATURES[x.from]?.namePlural} en ${CREATURES[x.to]?.namePlural}`;
        case 'income':
          return `+${x.amount} ${NOMS_RESSOURCES[x.resource].toLowerCase()} par jour`;
        case 'mage_guild':
          return `Sorts du cercle ${x.level}`;
        case 'defense':
          return x.towers ? `Murs et ${x.towers} tours pour les sièges` : 'Des murs pour les sièges';
        case 'tavern':
          return 'Embauche de héros';
        case 'market':
          return 'Échange de ressources';
        case 'stables':
          return `+${x.movement} points de marche aux héros de passage`;
        case 'mana':
          return `+${x.amount} mana aux héros de passage`;
        case 'growth_bp':
          return `+${Math.round(x.bp / 100)} % de recrues chaque semaine`;
        case 'morale':
          return `+${x.value} au moral des défenseurs`;
        default:
          return '';
      }
    })
    .filter(Boolean)
    .join(' · ');
}

function Batir({ g, t, main, accent, fermer }: { g: GameState; t: TownState; main: boolean; accent: string | null; fermer: () => void }): ReactElement {
  const l = offresBatiments(g, t);
  const [vu, voir] = useState<OffreBatiment | null>(null);
  const avoir = t.owner ? g.players[t.owner]!.resources : undefined;
  const faits = [...t.built].filter((b) => BUILDINGS[b]);
  const batir = (o: OffreBatiment): void => {
    fermer();
    dispatch({ type: 'BuildInTown', town: t.uid, building: o.id });
  };
  const d = vu ? BUILDINGS[vu.id] : accent ? BUILDINGS[accent] : null;
  /* l'ouvrage choisi se dresse en transparence à sa place, dans la cité */
  useEffect(() => {
    const c = regie().cite;
    c?.previsualiser(vu?.id ?? null);
    return () => c?.previsualiser(null);
  }, [vu]);
  if (vu && d)
    return (
      <Fenetre key="apercu" basse titre={vu.nom} onFermer={() => voir(null)} large={620} pied={<><Bouton onClick={() => voir(null)}>Voir autre chose</Bouton><Bouton id="confirmer-batir" genre="or" icone="marteau" inactif={!main ? true : vu.possible ? false : (vu.refus ?? true)} son="construction" onClick={() => batir(vu)}>Bâtir</Bouton></>}>
        <div className="apercu">
          <img src={imgBatiment(vu.id)} alt="" />
          <div>
            <p className="conte petit">{d.description}</p>
            <p className="ton-vert" style={{ margin: '5px 0' }}>{apport(vu.id)}</p>
            <Cout cout={vu.cout} avoir={avoir} />
            {vu.refus ? <p className="petit ton-rouge" style={{ marginTop: 5 }}>{vu.refus}</p> : null}
          </div>
        </div>
      </Fenetre>
    );
  return (
    <Fenetre key="liste" titre={`Bâtir à ${t.name}`} icone={<Icon name="marteau" size={34} />} onFermer={fermer} large={1000}>
      <p className="petit doux" style={{ marginBottom: 10 }}>
        {t.builtThisTurn ? 'Les compagnons ont fini leur journée : un seul ouvrage par jour. Revenez demain.' : 'Un ouvrage par jour. Choisissez bien, les compagnons détestent les hésitants.'}
      </p>
      {accent && d ? (
        <div className="tuile ecu fait" style={{ marginBottom: 14, cursor: 'default' }}>
          <img src={imgBatiment(accent)} alt="" />
          <div>
            <h4>{d.name}</h4>
            <p className="conte petit">{d.description}</p>
            <div className="petit ton-vert">{apport(accent)}</div>
          </div>
        </div>
      ) : null}
      {FAMILLES.map(([f, nom]) => {
        const m = l.filter((o) => familleDe(o.id) === f).sort((a, b) => Number(b.possible) - Number(a.possible));
        return m.length ? (
          <div className="section" key={f}>
            <h3>{nom}</h3>
            <div className="choix" style={{ '--m': '290px' } as never}>
              {m.map((o) => (
                <button key={o.id} type="button" className={`tuile ecu${o.possible ? '' : ' non'}`} data-batiment={o.id} onClick={() => { sonner('clic'); voir(o); }}>
                  <img src={imgBatiment(o.id)} alt="" loading="lazy" />
                  <div style={{ minWidth: 0 }}>
                    <h4>{o.nom}</h4>
                    <div className="petit">{apport(o.id)}</div>
                    <Cout cout={o.cout} avoir={avoir} />
                    {o.refus && !t.builtThisTurn ? <div className="petit ton-rouge">{o.refus}</div> : null}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null;
      })}
      {l.length === 0 ? <p className="conte">Tout est bâti. On peut enfin repeindre les volets.</p> : null}
      <details>
        <summary className="ton-or" style={{ cursor: 'pointer', padding: '6px 0' }}>Déjà debout ({faits.length})</summary>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {faits.map((b) => (
            <span key={b} className="tuile" style={{ padding: 5 }} {...bulle(<><strong>{BUILDINGS[b]?.name}</strong><div className="petit">{apport(b)}</div></>)}>
              <img src={imgBatiment(b)} alt={BUILDINGS[b]?.name} style={{ width: 62, height: 54, objectFit: 'contain' }} />
            </span>
          ))}
        </div>
      </details>
    </Fenetre>
  );
}

/* ───────────────── Recruter ───────────────── */

function Recruter({ g, t, main, accent, fermer, batir }: { g: GameState; t: TownState; main: boolean; accent: string | null; fermer: () => void; batir: () => void }): ReactElement {
  const l = offresRecrues(g, t);
  const am = offresAmelioration(g, t);
  const [n, setN] = useState<Record<string, number>>({});
  const vers = destinataireRecrues(t);
  const avoir = t.owner ? g.players[t.owner]!.resources : undefined;
  const vedette = accent ? BUILDINGS[accent]?.grants.find((x) => x.kind === 'dwelling' || x.kind === 'upgrade') : undefined;
  const cle = vedette?.kind === 'dwelling' ? vedette.creature : vedette?.kind === 'upgrade' ? vedette.to : null;
  const lever = (id: string, k: number): void => {
    if (k > 0) dispatch({ type: 'RecruitCreatures', town: t.uid, creature: id, count: k, ...(vers ? { toHero: vers } : {}) });
  };
  const tout = (): void => {
    for (const o of [...l].sort((a, b) => b.rang - a.rang)) {
      const g2 = regie().jeu();
      const t2 = g2?.towns[t.uid];
      const o2 = g2 && t2 ? offresRecrues(g2, t2).find((x) => x.id === o.id) : null;
      const k = o2 ? Math.min(o2.disponibles, o2.abordables) : 0;
      if (k > 0) lever(o.id, k);
    }
  };
  const croissance = weeklyGrowth(t, 10000);
  const total = l.reduce((a, o) => a + Math.min(o.disponibles, o.abordables), 0);
  return (
    <Fenetre titre={`Lever des troupes à ${t.name}`} icone={<Icon name="epee" size={34} />} onFermer={fermer} large={1000} pied={l.length ? <><span className="petit doux" style={{ marginRight: 'auto' }}>{vers ? `Elles rejoindront ${HEROES[g.heroes[vers]?.def ?? '']?.name}.` : 'Elles rejoindront la garnison.'}</span><Bouton id="tout-recruter" genre="or" icone="epee" inactif={!main || total === 0} onClick={tout}>Tout recruter</Bouton></> : undefined}>
      {l.length ? (
        <div className="choix" style={{ '--m': '300px' } as never}>
          {[...l].sort((a, b) => Number(b.id === cle) - Number(a.id === cle) || a.rang - b.rang).map((o) => {
            const max = Math.min(o.disponibles, o.abordables);
            const k = Math.min(max, n[o.id] ?? max);
            return (
              <div key={o.id} className="tuile" style={{ padding: 12, borderColor: o.id === cle ? '#ffe09a' : undefined }} data-recrue={o.id}>
                <div style={{ display: 'flex', gap: 12 }}>
                  <Creature pile={{ creature: o.id, count: Math.max(1, o.disponibles) }} taille={92} aide={<FicheCreature id={o.id} />} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ color: '#ffe3a0' }}>{o.nomPluriel}</h4>
                    <div className="petit doux">
                      Rang {o.rang} · {o.disponibles} disponibles · +{croissance[o.id] ?? 0} par semaine
                    </div>
                    <Cout cout={o.coutUnitaire} avoir={avoir} />
                  </div>
                </div>
                {max > 0 ? (
                  <>
                    <Curseur nom={`Nombre de ${o.nomPluriel}`} min={0} max={max} valeur={k} onChange={(v) => setN({ ...n, [o.id]: v })} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Cout cout={Object.fromEntries(Object.entries(o.coutUnitaire).map(([c, v]) => [c, (v ?? 0) * k]))} avoir={avoir} />
                      <Bouton taille="mini" genre="or" inactif={!main || k === 0} onClick={() => { lever(o.id, k); setN(({ [o.id]: _, ...r }) => r); }}>
                        Recruter {k}
                      </Bouton>
                    </div>
                  </>
                ) : (
                  <p className="petit doux" style={{ marginTop: 8 }}>{o.disponibles === 0 ? 'Plus personne avant lundi.' : 'La bourse est trop légère.'}</p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: 24 }}>
          <p className="conte" style={{ marginBottom: 14 }}>Aucune demeure debout. Les volontaires dorment à la belle étoile, et ils râlent.</p>
          <Bouton icone="marteau" onClick={batir}>Bâtir une demeure</Bouton>
        </div>
      )}
      {am.length ? (
        <div className="section" style={{ marginTop: 20 }}>
          <h3>Monter en grade</h3>
          <div className="choix" style={{ '--m': '320px' } as never}>
            {am.map((o) => (
              <div key={o.de} className="tuile" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
                <Creature pile={{ creature: o.de, count: o.presentes }} taille={62} />
                <Icon name="chevron" size={22} />
                <Creature pile={{ creature: o.vers, count: Math.max(1, o.abordables) }} taille={62} aide={<FicheCreature id={o.vers} />} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="petit ton-vert">{o.gain}</div>
                  <Cout cout={Object.fromEntries(Object.entries(o.coutUnitaire).map(([c, v]) => [c, (v ?? 0) * Math.max(1, o.abordables)]))} avoir={avoir} />
                  <Bouton taille="mini" genre="or" inactif={!main || o.abordables === 0} onClick={() => { if (dispatch({ type: 'UpgradeCreatures', town: t.uid, from: o.de, count: o.abordables }).ok) sonner('niveau'); }}>
                    Promouvoir {o.abordables || ''}
                  </Bouton>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Fenetre>
  );
}

/* ───────────────── Taverne, marché, guilde, charte ───────────────── */

const RUMEURS = [
  'On dit que la bête des Bois Noirs a peur des poules. Personne n’a de poule assez brave pour vérifier.',
  'Un colporteur jure avoir vendu deux fois la même jument. À la jument.',
  'Les gardes du col jouent leurs bottes aux dés. C’est pour ça qu’ils marchent mal.',
  'Il paraît qu’un trésor dort sous Noirétable. Il ronfle, même.',
  'La semaine dernière, le brouillard a volé un clocher. Il l’a rendu, mais à l’envers.',
  'Une borne pèlerine a répondu à un voyageur. Elle était de mauvaise humeur.',
  'Le meilleur chemin est celui où quelqu’un d’autre est tombé avant vous.',
];

function Taverne({ g, t, main, fermer }: { g: GameState; t: TownState; main: boolean; fermer: () => void }): ReactElement {
  const v = taverneDe(g, t);
  return (
    <Fenetre titre="La taverne" icone={<Icon name="coeur" size={34} />} onFermer={fermer} large={860}>
      <p className="conte" style={{ marginBottom: 14 }}>« {RUMEURS[g.turn % RUMEURS.length]} »</p>
      {v.refus ? <p className="ton-rouge" style={{ marginBottom: 10 }}>{v.refus}</p> : null}
      <div className="choix" style={{ '--m': '350px' } as never}>
        {v.offres.map((o) => (
          <div key={o.id} className="tuile" style={{ display: 'flex', gap: 14, padding: 12 }}>
            <Portrait heros={o.id} taille={112} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h4 style={{ color: '#ffe3a0' }}>{o.nom}</h4>
              <div className="petit doux">{o.classe}, {o.titre}</div>
              {o.devise ? <p className="conte petit">« {o.devise} »</p> : null}
              <div className="petit"><b className="ton-or">{specialiteDe(HEROES[o.id]!).nom}</b> : {specialiteDe(HEROES[o.id]!).effet}</div>
              <div className="petit">{o.caracteristiques}</div>
              <div className="petit doux">{o.armee}</div>
              <Bouton taille="mini" genre="or" inactif={!main ? true : o.engage ? 'Déjà au service d’une maison.' : (v.refus ?? false)} onClick={() => { if (dispatch({ type: 'HireHero', town: t.uid, hero: o.id }).ok) { sonner('recrutement'); fermer(); } }}>
                Engager <Ressource clef="ecus" valeur={v.cout} />
              </Bouton>
            </div>
          </div>
        ))}
      </div>
      {v.offres.length === 0 ? <p className="conte">Personne au comptoir. Même le chien est sorti.</p> : null}
    </Fenetre>
  );
}

function Marche({ g, moi, main, fermer }: { g: GameState; moi: NonNullable<GameState['activePlayer']>; main: boolean; fermer: () => void }): ReactElement {
  const r = g.players[moi]!.resources;
  const [de, setDe] = useState<ResourceKey>(() => [...RESSOURCES].filter((k) => k !== 'ecus').sort((a, b) => r[b] - r[a])[0]!);
  const [vers, setVers] = useState<ResourceKey>('ecus');
  const [n, setN] = useState(0);
  const mini = minimumUtile(g, moi, de, vers) ?? 0;
  const q = Math.max(Math.min(n || mini, r[de]), Math.min(mini, r[de]));
  const a = de !== vers && q > 0 ? apercuEchange(g, moi, de, q, vers) : null;
  const Choix = (p: { val: ResourceKey; poser: (k: ResourceKey) => void; nom: string }): ReactElement => (
    <div>
      <h4 style={{ color: '#f4d391', marginBottom: 6 }}>{p.nom}</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 6 }}>
        {RESSOURCES.map((k) => (
          <button key={k} type="button" className="tuile carton" style={{ padding: 8, display: 'flex', gap: 8, alignItems: 'center' }} aria-pressed={p.val === k} onClick={() => { sonner('clic'); p.poser(k); setN(0); }}>
            <Icon name={`ressource_${k}`} size={26} />
            <span>
              {NOMS_RESSOURCES[k]}
              <br />
              <b className="petit nb">{nombre(r[k])}</b>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <Fenetre titre="Le marché" icone={<Icon name="coffre" size={34} />} onFermer={fermer} large={760}>
      <p className="conte" style={{ marginBottom: 12 }}>« Je perds de l’argent sur chaque sac, mais je me rattrape sur la quantité. »</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 20 }}>
        <Choix nom="Je donne" val={de} poser={setDe} />
        <Choix nom="Je reçois" val={vers} poser={setVers} />
      </div>
      <div style={{ marginTop: 16, textAlign: 'center' }}>
        {de === vers ? (
          <p className="conte">Échanger la même chose contre la même chose : un grand classique local, mais non.</p>
        ) : mini === 0 ? (
          <p className="doux">Pas assez de {NOMS_RESSOURCES[de].toLowerCase()} pour intéresser quelqu’un.</p>
        ) : (
          <>
            <Curseur nom="Quantité à donner" min={mini} max={Math.max(mini, r[de])} valeur={q} onChange={setN} />
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', justifyContent: 'center', margin: '10px 0', fontSize: '1.2em' }}>
              <Ressource clef={de} valeur={q} />
              <Icon name="chevron" size={24} />
              {a?.ok ? <Ressource clef={vers} valeur={a.recu} /> : <span className="ton-rouge">{a && !a.ok ? a.raison : ''}</span>}
            </div>
            <Bouton genre="or" inactif={!main || !a?.ok} son="piece" onClick={() => { dispatch({ type: 'TradeResources', give: de, giveAmount: q, take: vers }); setN(0); }}>
              Tope là
            </Bouton>
          </>
        )}
      </div>
    </Fenetre>
  );
}

function Guilde({ t, fermer }: { t: TownState; fermer: () => void }): ReactElement {
  return (
    <Fenetre titre="La guilde" icone={<Icon name="livre" size={34} />} onFermer={fermer} large={760}>
      <p className="doux" style={{ marginBottom: 12 }}>Tout héros qui passe la nuit ici recopie ces pages, si sa tête est assez grande.</p>
      <div className="grimoire">
        {t.spells.map((id) => {
          const s = SPELLS[id];
          return s ? (
            <div key={id} className="tuile sort" style={{ cursor: 'default' }}>
              <Icon name={s.icon} size={52} />
              <strong>{s.name}</strong>
              <span className="petit doux">{s.description}</span>
              <span className="petit ton-bleu">Cercle {s.level} · {s.cost} mana</span>
            </div>
          ) : null;
        })}
      </div>
    </Fenetre>
  );
}

function Charte({ t, main, fermer }: { t: TownState; main: boolean; fermer: () => void }): ReactElement {
  return (
    <Fenetre titre={`Une charte pour ${t.name}`} icone={<Icon name="parchemin" size={34} />} onFermer={fermer} large={760}>
      <p className="doux" style={{ marginBottom: 12 }}>Ce choix est définitif. Le notaire a une très bonne mémoire.</p>
      <div className="choix">
        {CHARTES.map((c) => (
          <button key={c.id} type="button" className="tuile carton" disabled={!main} onClick={() => { if (dispatch(commandeDeCharte(t.uid, c.id)).ok) { sonner('niveau'); fermer(); } }}>
            <h3>{c.nom}</h3>
            <div className="petit">{c.effet}</div>
          </button>
        ))}
      </div>
    </Fenetre>
  );
}
