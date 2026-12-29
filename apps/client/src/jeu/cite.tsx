/** La cité : on y bâtit, on y lève des troupes, on y boit un coup et on y marchande. */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { BUILDINGS, CREATURES, HEROES, SPELLS } from '@auvergne/content';
import { HERO_RECALL_COST, REGLES_DU_JOUR, regles, townIncome, weeklyGrowth } from '@auvergne/engine';
import type { BuildingId, CreatureId, GameState, PlayerId, Pouvoir, ResourceKey, Resources, TownState } from '@auvergne/engine';
import { apportDeDefense } from '../cite/defenses.js';
import { modeleDe } from '../cite/plan.js';
import { navigate } from '../router.js';
import { apercuEchange, conseilDeChantier, destinataireRecrues, lignees, marcheOuvert, minimumUtile, offresAmelioration, offresBatiments, offresRecrues, ongletDe, panierRecrues, taverneDe, type Lignee, type OffreBatiment, type OffreRecrue } from '../screens/cite-offres.js';
import { nombre } from '../screens/format.js';
import { specialiteDe } from '../logique/specialites.js';
import { herosAPortee, rangeesDArmee, type RangeeDArmee } from '../screens/heros-actions.js';
import { CHARTES, charteOffrable, commandeDeCharte } from '../screens/politiques.js';
import { dispatch, getState, selectionner, useApp } from '../state/store.js';
import { Bouton, bulle, cacherBulle, couleurDe, Cout, Creature, Curseur, Fenetre, fenetreOuverte, FicheCreature, Icon, Icone, NOMS_RESSOURCES, Portrait, Ressource, RESSOURCES, sonner } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { Tete } from './aventure.js';
import { FicheHeros, Niveau } from './heros.js';
import { regie } from './regie.js';
import { BandeEnVue } from './remparts.js';
import { Troupes } from './troupes.js';

type Panneau = 'batir' | 'ouvrage' | 'recruter' | 'taverne' | 'marche' | 'guilde' | 'charte' | 'heros' | null;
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

function Cite({ g, moi, t }: { g: GameState; moi: PlayerId; t: TownState }): ReactElement {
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
      regie().congedier();
      if (regie().etat.lire().occupe) regie().presser();
      if (!id || fenetreOuverte()) return;
      sonner('clic');
      setAccent(id);
      const o = ongletDe(id);
      ouvrir(BUILDINGS[id]?.grants.some((x) => x.kind === 'mage_guild') ? 'guilde' : /^hotel_ville/.test(id) ? 'batir' : o === 'batir' ? 'ouvrage' : o);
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
      else if (x === 't' && taverneDe(g, t).ouverte) ouvrir('taverne');
      else if (x === 'g' && t.spells.length) ouvrir('guilde');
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
    regie().regarder(visiteur?.owner === moi ? visiteur.at : g.objects[t.uid]?.entrance ?? t.at);
  };
  const chantiers = offresBatiments(g, t).filter((o) => o.possible).length;
  const recrues = offresRecrues(g, t).reduce((a, o) => a + Math.min(o.disponibles, o.abordables), 0);
  const niveau = visiteur?.pendingLevelUp && visiteur.owner === moi && main;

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
            <small>{apport(survol.id, t)}</small>
          </div>
        ) : null}
        {main && !t.builtThisTurn && !p ? <Reperes g={g} t={t} ouvrir={(id) => { setAccent(id); setSurvol(null); ouvrir('ouvrage'); }} /> : null}
        <div className="outils">
          <Icone id="cite-batir" nom="marteau" titre="Bâtir" touche="B" aide={t.builtThisTurn ? 'Un ouvrage par jour, et celui d’aujourd’hui est fait.' : chantiers ? `${chantiers} ouvrages à votre portée.` : 'Rien d’abordable pour l’instant.'} point={!t.builtThisTurn && chantiers ? chantiers : null} onClick={() => { setAccent(null); ouvrir('batir'); }} />
          <Icone id="cite-recruter" nom="epee" titre="Recruter" touche="R" aide="Lever les troupes disponibles dans vos demeures." point={recrues || null} onClick={() => { setAccent(null); ouvrir('recruter'); }} />
          <Icone nom="coeur" image="/img/batiments/taverne.webp" titre="Taverne" touche="T" aide="On y embauche des héros. On y boit, aussi." inactif={!taverneDe(g, t).ouverte} onClick={() => ouvrir('taverne')} />
          <Icone nom="coffre" image="/img/batiments/marche.webp" titre="Marché" touche="M" aide={marcheOuvert(t) ? 'Échanger une ressource contre une autre.' : 'Bâtissez d’abord la halle du marché.'} inactif={!marcheOuvert(t)} onClick={() => ouvrir('marche')} />
          <Icone nom="livre" image="/img/batiments/guilde-3.webp" titre="Guilde" touche="G" aide={t.spells.length ? 'Les sorts enseignés ici.' : 'Aucune guilde pour l’instant.'} inactif={!t.spells.length} onClick={() => ouvrir('guilde')} />
          {charteOffrable(t) ? <Icone nom="parchemin" titre="Accorder une charte" aide="Un choix définitif, qui donne son caractère à la cité." point="!" onClick={() => ouvrir('charte')} /> : null}
        </div>
        <div className="cite-bas">
          <BandeEnVue g={g} moi={moi} cite={t.uid} />
          <Attente g={g} t={t} main={main} ouvrir={(id) => { setAccent(id); ouvrir('recruter'); }} />
          <div className="tuile garnisons">
            <Troupes g={g} rangees={rangees} verrou={!main} tetes={[<span key="g" className="portrait" style={{ width: 'var(--t)', height: 'var(--t)', display: 'grid', placeItems: 'center' }} {...bulle('La garnison tient les murs quand vous n’y êtes pas.')}><Icon name="tour" size={32} /></span>, ...(visiteur && visiteur.owner === moi ? [<Portrait key="v" heros={visiteur.def} niveau={visiteur.level} taille={50} couleur={couleurDe(visiteur.owner)} onClick={() => ouvrir('heros')} aide={`${HEROES[visiteur.def]?.name} est dans la place : il la défend, et ses recrues le suivent.`} />] : [])]} />
            {main && !visiteur ? <ALaPorte g={g} moi={moi} t={t} /> : null}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {mienne.length > 1 ? <Icone nom="chevron" titre="Cité suivante" touche="→" onClick={() => voisine(1)} /> : null}
            <Bouton id="quitter-cite" genre="or" icone="carte" onClick={sortir} touche="Échap">
              Vers la carte
            </Bouton>
          </div>
        </div>
      </div>
      {p === 'batir' ? <Batir g={g} t={t} main={main} fermer={() => ouvrir(null)} /> : null}
      {p === 'ouvrage' && accent ? <Ouvrage g={g} t={t} id={accent} main={main} fermer={() => ouvrir(null)} /> : null}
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

/** La chambre est libre et un des siens peut y être ce soir : on le voit d'ici, et un seul toucher le fait entrer. */
function ALaPorte({ g, moi, t }: { g: GameState; moi: PlayerId; t: TownState }): ReactElement | null {
  const monde = useApp((s) => s.world);
  const choisi = useApp((s) => (s.selection?.kind === 'heros' ? s.selection.uid : null));
  const l = useMemo(() => (monde ? herosAPortee(g, monde, moi, t, choisi) : []), [g, monde, moi, t, choisi]);
  const x = l[0];
  if (!x) return null;
  const nom = HEROES[x.h.def]?.name ?? 'Votre héros';
  const entrer = (): void => {
    if (x.pas === 1) {
      if (dispatch({ type: 'MoveHero', hero: x.h.uid, to: t.at }).ok) sonner('page');
      return;
    }
    /* de plus loin, on le regarde venir : à l'arrivée, la cité se rouvre sur lui */
    selectionner({ kind: 'heros', uid: x.h.uid });
    navigate({ name: 'partie' });
    regie().faireVenir(x.h.uid, t.at);
  };
  return (
    <div className="ligne a-la-porte">
      <Portrait heros={x.h.def} niveau={x.h.level} taille={50} couleur={couleurDe(x.h.owner)} aide={`${nom}, dehors`} />
      <span className="petit">{x.pas === 1 ? `${nom} attend devant la porte.` : `${nom} est à ${x.pas} cases d’ici.`}</span>
      <Bouton id="faire-entrer" genre="or" taille="mini" onClick={entrer}>
        {x.pas === 1 ? 'Faire entrer' : 'Faire venir'}
      </Bouton>
    </div>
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
/** Les ouvrages d'exception ont chacun leur pouvoir, dans les parties qui les connaissent. */
const POUVOIRS: Record<Pouvoir, string> = {
  caravanserail: 'Vos échanges au marché rapportent un dixième de plus, dans toutes vos cités',
  capitaine_de_place: 'Sans héros dans les murs, un capitaine mène la garnison : elle frappe et résiste un cinquième de mieux',
  porte_farges: 'La porte tient deux fois plus longtemps',
  mur_de_racines: 'Une seconde haie de ronces devant le mur : qui la traverse saigne deux fois',
  serment_des_comtes: '+1 au moral de tous vos héros, où qu’ils soient',
  coeur_des_bois_noirs: '+3 mana par jour à tous vos héros, où qu’ils soient',
  porte_eau: 'Le ruisseau remplit un second bassin devant le mur : qui le traverse s’y arrête et y laisse des plumes',
  palais_de_la_cascade: '+1 à la fortune de tous vos héros, où qu’ils soient',
  scriptorium: 'La guilde retrouve ses pages : les quatre écoles à chaque cercle',
};

/** Ce que rapporte un ouvrage, dit en une ligne ; une défense se compare à ce que la cité `t` a déjà. */
export function apport(id: BuildingId, t?: TownState): string {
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
          return apportDeDefense(id, t);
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
        case 'blacksmith':
          return 'Faire monter ses troupes en grade coûte un quart de moins';
        case 'special':
          return regles(getState().game ?? { regles: REGLES_DU_JOUR }).pouvoirs ? (POUVOIRS[x.key as Pouvoir] ?? '') : '';
        default:
          return '';
      }
    })
    .filter(Boolean)
    .join(' · ');
}

/** Les ouvrages qui attendent celui-ci, et que la cité n'a pas encore. */
export function ouvre(id: BuildingId, t: TownState): string {
  const l = Object.values(BUILDINGS).filter((b) => b.requires.includes(id) && (b.faction === 'commun' || b.faction === t.faction) && !t.built.includes(b.id));
  return l.length ? `Permet de bâtir : ${l.map((b) => b.name).join(', ')}` : '';
}

const RANG_FAMILLE = { troupes: 0, cite: 1, savoir: 2, defense: 3 } as const;

/** Une case par emplacement : l'ouvrage à venir, son prix, et ce qui est déjà fait. */
function Case({ l, choisi, avoir, montrerRefus, choisir, batir }: { l: Lignee; choisi: boolean; avoir: Resources | undefined; montrerRefus: boolean; choisir: () => void; batir: () => void }): ReactElement {
  const id = (l.suite?.id ?? l.debout)!;
  return (
    <button type="button" className={`tuile lot${l.suite ? (l.suite.possible ? ' pret' : ' non') : ' fait'}`} aria-pressed={choisi} data-batiment={id} onClick={choisir} onDoubleClick={batir}>
      <img src={imgBatiment(id)} alt="" loading="lazy" />
      <b>{BUILDINGS[id]?.name}</b>
      {l.suite ? <Cout cout={l.suite.cout} avoir={avoir} /> : <span className="petit ton-vert">Achevé</span>}
      {l.suite?.refus && montrerRefus && !manque(l.suite, avoir) ? <span className="refus">{l.suite.refus}</span> : null}
      {l.total > 1 ? <span className="crans" aria-label={`${l.faits} sur ${l.total}`}>{Array.from({ length: l.total }, (_, k) => <i key={k} className={k < l.faits ? 'plein' : ''} />)}</span> : null}
    </button>
  );
}
const manque = (o: OffreBatiment, avoir: Resources | undefined): boolean => Object.entries(o.cout).some(([c, v]) => (v ?? 0) > (avoir?.[c as ResourceKey] ?? 0));

/** L'ouvrage choisi, sa raison d'être, et le bouton qui le lève. */
function Devis({ t, id, offre, avoir, main, batir }: { t: TownState; id: BuildingId; offre: OffreBatiment | null; avoir: Resources | undefined; main: boolean; batir: (o: OffreBatiment) => void }): ReactElement {
  const d = BUILDINGS[id];
  return (
    <div className="devis">
      <img src={imgBatiment(id)} alt="" />
      <div className="dit">
        <h3>{d?.name}</h3>
        <p className="ton-vert">{apport(id, t)}</p>
        {t.built.includes(id) ? null : <p className="petit doux">{ouvre(id, t)}</p>}
        <p className="conte petit">{d?.description.replace(/ (Recrutement hebdomadaire|Permet d'élever) .*$/, '')}</p>
        {offre?.refus ? <p className="petit ton-rouge">{offre.refus}</p> : null}
      </div>
      {offre ? (
        <div className="payer">
          <Cout cout={offre.cout} avoir={avoir} />
          <Bouton id="confirmer-batir" genre="or" icone="marteau" inactif={!main ? true : offre.possible ? false : (offre.refus ?? true)} son="construction" onClick={() => batir(offre)}>
            Bâtir
          </Bouton>
        </div>
      ) : null}
    </div>
  );
}

const leverOuvrage = (t: TownState, o: OffreBatiment): void => {
  dispatch({ type: 'BuildInTown', town: t.uid, building: o.id });
};

function Batir({ g, t, main, fermer }: { g: GameState; t: TownState; main: boolean; fermer: () => void }): ReactElement {
  const l = useMemo(() => lignees(g, t).sort((a, b) => RANG_FAMILLE[familleDe((a.suite?.id ?? a.debout)!)] - RANG_FAMILLE[familleDe((b.suite?.id ?? b.debout)!)] || a.clef.localeCompare(b.clef)), [g, t]);
  const conseil = conseilDeChantier(l);
  const [clef, choisir] = useState<string>(() => l.find((x) => x.suite && x.suite.id === conseil?.id)?.clef ?? l.find((x) => x.suite)?.clef ?? l[0]!.clef);
  const vu = l.find((x) => x.clef === clef)!;
  const avoir = t.owner ? g.players[t.owner]!.resources : undefined;
  const batir = (o: OffreBatiment | null): void => {
    if (!o?.possible || !main) return;
    fermer();
    leverOuvrage(t, o);
  };
  return (
    <Fenetre titre={`Bâtir à ${t.name}`} icone={<Icon name="marteau" size={34} />} onFermer={fermer} large={1060} pied={<Devis t={t} id={(vu.suite?.id ?? vu.debout)!} offre={vu.suite} avoir={avoir} main={main} batir={batir} />}>
      <p className="petit doux" style={{ marginBottom: 8 }}>
        {t.builtThisTurn ? 'Les compagnons ont fini leur journée : un seul ouvrage par jour. Revenez demain.' : conseil ? 'Un ouvrage par jour. Les cases dorées sont à votre portée.' : 'Un ouvrage par jour, et rien d’abordable aujourd’hui. Les caisses font grise mine.'}
      </p>
      <div className="lots">
        {l.map((x) => (
          <Case key={x.clef} l={x} choisi={x.clef === clef} avoir={avoir} montrerRefus={!t.builtThisTurn} batir={() => batir(x.suite)} choisir={() => { sonner('clic'); choisir(x.clef); }} />
        ))}
      </div>
    </Fenetre>
  );
}

/** Touché depuis la cité : l'ouvrage debout ou à venir, la scène restant visible. */
function Ouvrage({ g, t, id, main, fermer }: { g: GameState; t: TownState; id: BuildingId; main: boolean; fermer: () => void }): ReactElement {
  const suite = useMemo(() => lignees(g, t).find((x) => x.suite?.id === id || x.debout === id)?.suite ?? null, [g, t, id]);
  const vu = t.built.includes(id) ? id : (suite?.id ?? id);
  const aVenir = suite && suite.id === vu ? suite : null;
  useEffect(() => {
    const c = regie().cite;
    if (aVenir) c?.previsualiser(vu);
    return () => c?.previsualiser(null);
  }, [vu, aVenir]);
  return (
    <Fenetre basse titre={BUILDINGS[vu]?.name ?? ''} onFermer={fermer} large={720}>
      <Devis t={t} id={vu} offre={aVenir} avoir={t.owner ? g.players[t.owner]!.resources : undefined} main={main} batir={(o) => { fermer(); leverOuvrage(t, o); }} />
    </Fenetre>
  );
}

/** Trois planches, une échelle, un palan : le terrain attend ses maçons. */
const ECHAFAUDAGE = (
  <svg viewBox="0 0 44 42" aria-hidden="true">
    <ellipse cx="22" cy="38.5" rx="20" ry="3" fill="#0008" />
    <g stroke="#26160a" strokeWidth="1.1" strokeLinejoin="round">
      <path d="M10 37L35 26.5v-3L10 34z M35 24.5L10 13v3l25 11z" fill="#9a6c38" />
      <path d="M8 5h3.4v33H8z M33 1h3.4v37H33z" fill="#c08d50" />
      <path d="M4 12.5h36V16H4z M4 24h36v3.5H4z" fill="#dfb272" />
      <path d="M14 3.2h26v3H14z" fill="#c08d50" />
      <path d="M16.6 6.2V9M13.4 9h6.4v3.5h-6.4z" fill="#b9b1a0" />
      <path d="M24.6 38l1.7-22M31 38l-1.4-22M25.3 32.5h5.2M25.6 28.9h4.7M25.9 21h4M26.2 18.5h3.5" fill="none" stroke="#26160a" strokeWidth="2.6" />
      <path d="M24.6 38l1.7-22M31 38l-1.4-22M25.3 32.5h5.2M25.6 28.9h4.7M25.9 21h4M26.2 18.5h3.5" fill="none" stroke="#f0cd90" strokeWidth="1.2" />
      <path d="M3 33.4h7.4v4.8H3z M10.8 33.4H18v4.8h-7.2z M6.6 28.8H14v4.6H6.6z" fill="#b9b1a0" />
    </g>
  </svg>
);

/** Les échafaudages dressés dans la cité, là où l'on peut bâtir aujourd'hui. */
function Reperes({ g, t, ouvrir }: { g: GameState; t: TownState; ouvrir: (id: BuildingId) => void }): ReactElement {
  const l = useMemo(() => lignees(g, t).flatMap((x) => (x.suite?.possible ? [x.suite] : [])), [g, t]);
  const conseil = useMemo(() => conseilDeChantier(lignees(g, t))?.id, [g, t]);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = regie().cite;
    if (!c) return;
    let [pris, ecran]: [DOMRect[], string] = [[], ''];
    c.evenements.image = () => {
      if (ecran !== (ecran = `${innerWidth} ${innerHeight}`)) pris = ['.tete', '.cite-nom'].flatMap((s) => document.querySelector(s)?.getBoundingClientRect() ?? []);
      for (const b of boite.current?.children ?? []) {
        const e = b as HTMLElement;
        const a = c.chantier(e.dataset.chantier!);
        /* un échafaudage ne se cache pas sous la barre du haut ni ne masque le revenu : il se dresse juste dessous */
        if (a) for (const r of pris) if (a.x > r.left - 12 && a.x < r.right + 12 && a.y > r.top && a.y < r.bottom + 38) a.y = r.bottom + 38;
        e.style.transform = a ? `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)` : 'scale(0)';
      }
    };
    return () => {
      c.evenements.image = undefined;
    };
  }, [t.uid]);
  return (
    <div className="reperes" ref={boite}>
      {l.map((o) => (
        <button key={o.id} type="button" className={`repere${o.id === conseil ? ' conseil' : ''}`} data-chantier={o.id} aria-label={`Bâtir ${o.nom}`} onClick={() => { cacherBulle(); sonner('clic'); ouvrir(o.id); }} {...bulle(<><strong>{o.nom}</strong><div className="petit ton-vert">{apport(o.id, t)}</div><Cout cout={o.cout} /></>)}>
          {ECHAFAUDAGE}
        </button>
      ))}
    </div>
  );
}

/** Les recrues qui attendent, toujours sous les yeux : un clic les lève toutes. */
function Attente({ g, t, main, ouvrir }: { g: GameState; t: TownState; main: boolean; ouvrir: (id: string | null) => void }): ReactElement | null {
  const l = offresRecrues(g, t).filter((o) => o.disponibles > 0);
  const panier = panierRecrues(g, t);
  if (!l.length) return null;
  return (
    <div className="tuile renfort">
      <span className="petit doux">À recruter</span>
      <div className="armee">
        {l.map((o) => <Creature key={o.id} pile={{ creature: o.id, count: o.disponibles }} onClick={() => ouvrir(o.id)} aide={<FicheCreature id={o.id} compte={o.disponibles} />} />)}
      </div>
      <Bouton id="tout-lever" genre="or" taille="mini" icone="epee" inactif={!main ? true : panier.leves.length ? false : 'La bourse est trop légère.'} onClick={() => leverTout(t)}>
        Tout recruter
      </Bouton>
      <Cout cout={panier.cout} />
    </div>
  );
}

const leverTout = (t: TownState): void => {
  const g = regie().jeu();
  const ville = g?.towns[t.uid];
  if (!g || !ville) return;
  for (const x of panierRecrues(g, ville).leves) lever(ville, x.id, x.compte);
};

/** Les recrues suivent le héros présent ; s'il n'a plus de place dans ses rangs, elles gardent les murs. */
function lever(t: TownState, creature: CreatureId, count: number): void {
  const vers = destinataireRecrues(t);
  const ordre = { type: 'RecruitCreatures', town: t.uid, creature, count } as const;
  if (!vers || !dispatch({ ...ordre, toHero: vers }).ok) dispatch(ordre);
}

/* ───────────────── Recruter ───────────────── */

function Recruter({ g, t, main, accent, fermer, batir }: { g: GameState; t: TownState; main: boolean; accent: string | null; fermer: () => void; batir: () => void }): ReactElement {
  const l = offresRecrues(g, t);
  const am = offresAmelioration(g, t);
  const [n, setN] = useState<Record<string, number>>({});
  /** demeures dont on veut les recrues sans la promotion */
  const [simples, setSimples] = useState<ReadonlySet<string>>(new Set());
  const vers = destinataireRecrues(t);
  const avoir = t.owner ? g.players[t.owner]!.resources : undefined;
  const vedette = accent ? BUILDINGS[accent]?.grants.find((x) => x.kind === 'dwelling' || x.kind === 'upgrade') : undefined;
  const cle = vedette?.kind === 'dwelling' ? vedette.creature : vedette?.kind === 'upgrade' ? vedette.to : accent && CREATURES[accent] ? accent : null;
  const vise = (o: OffreRecrue): boolean => cle !== null && (o.id === cle || o.simple?.id === cle);
  const croissance = weeklyGrowth(t, 10000);
  const panier = panierRecrues(g, t);
  return (
    <Fenetre titre={`Lever des troupes à ${t.name}`} icone={<Icon name="epee" size={34} />} onFermer={fermer} large={1000} pied={l.length ? <><span className="petit doux" style={{ marginRight: 'auto' }}>{vers ? `Elles rejoindront ${HEROES[g.heroes[vers]?.def ?? '']?.name}.` : 'Elles rejoindront la garnison.'}</span><Cout cout={panier.cout} /><Bouton id="tout-recruter" genre="or" icone="epee" inactif={!main || !panier.leves.length} onClick={() => leverTout(t)}>Tout recruter</Bouton></> : undefined}>
      {l.length ? (
        <div className="choix" style={{ '--m': '300px' } as never}>
          {[...l].sort((a, b) => Number(vise(b)) - Number(vise(a)) || a.rang - b.rang).map((o) => {
            const s = o.simple && simples.has(o.id) ? o.simple : o;
            const max = Math.min(o.disponibles, s.abordables);
            const k = Math.min(max, n[o.id] ?? max);
            return (
              <div key={o.id} className="tuile" style={{ padding: 12, borderColor: vise(o) ? '#ffe09a' : undefined }} data-recrue={s.id}>
                <div style={{ display: 'flex', gap: 12 }}>
                  <Creature pile={{ creature: s.id, count: Math.max(1, o.disponibles) }} taille={92} classe={o.disponibles ? '' : 'flou'} aide={<FicheCreature id={s.id} />} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ color: '#ffe3a0' }}>{s.nomPluriel}</h4>
                    <div className="petit doux">
                      Rang {o.rang} · {o.disponibles} disponibles · +{croissance[o.simple?.id ?? o.id] ?? 0} par semaine
                    </div>
                    <Cout cout={s.coutUnitaire} avoir={avoir} />
                    {o.simple && o.disponibles ? (
                      <label className="petit doux grade">
                        <input type="checkbox" checked={s === o} onChange={() => setSimples(new Set(s === o ? [...simples, o.id] : [...simples].filter((x) => x !== o.id)))} /> Déjà montés en grade
                      </label>
                    ) : null}
                  </div>
                </div>
                {max > 0 ? (
                  <>
                    <Curseur nom={`Nombre de ${s.nomPluriel}`} min={0} max={max} valeur={k} onChange={(v) => setN({ ...n, [o.id]: v })} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Cout cout={Object.fromEntries(Object.entries(s.coutUnitaire).map(([c, v]) => [c, (v ?? 0) * k]))} avoir={avoir} />
                      <Bouton taille="mini" genre="or" inactif={!main || k === 0} onClick={() => { lever(t, s.id, k); setN(({ [o.id]: _, ...r }) => r); }}>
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
      <p className="conte" style={{ marginBottom: 14 }}>«&nbsp;{RUMEURS[g.turn % RUMEURS.length]}&nbsp;»</p>
      {(g.players[t.owner!]?.heroes ?? []).map((u) => g.heroes[u]).filter((h) => h && h.downUntilTurn > g.turn).map((h) => (
        <div key={h!.uid} className="tuile revenant">
          <Portrait heros={h!.def} niveau={h!.level} taille={64} />
          <p>
            <b className="ton-or">{HEROES[h!.def]?.name}</b> a perdu la bataille et rentre à pied. On l’attend au jour {h!.downUntilTurn}.
          </p>
          <Bouton taille="mini" genre="or" inactif={!main ? true : g.players[t.owner!]!.resources.ecus < HERO_RECALL_COST ? 'Pas assez d’écus : il faudra l’attendre.' : false} onClick={() => { if (dispatch({ type: 'RecallHero', hero: h!.uid }).ok) fermer(); }}>
            Envoyer la calèche <Ressource clef="ecus" valeur={HERO_RECALL_COST} />
          </Bouton>
        </div>
      ))}
      {v.refus ? <p className="ton-rouge" style={{ marginBottom: 10 }}>{v.refus}</p> : null}
      <div className="choix" style={{ '--m': '350px' } as never}>
        {v.offres.map((o) => (
          <div key={o.id} className="tuile" style={{ display: 'flex', gap: 14, padding: 12 }}>
            <Portrait heros={o.id} taille={112} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h4 style={{ color: '#ffe3a0' }}>{o.nom}</h4>
              <div className="petit doux">{o.classe}, {o.titre}</div>
              {o.devise ? <p className="conte petit">«&nbsp;{o.devise}&nbsp;»</p> : null}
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
              <span className="fond-sort"><Icon name={s.icon} size={52} /></span>
              <strong>{s.name}</strong>
              <span className="effet">{s.description}</span>
              <span className="mana"><Icon name="goutte" size={16} /> {s.cost}</span>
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
