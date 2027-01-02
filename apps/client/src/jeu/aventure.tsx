/** L'écran de campagne : ressources, héros, mini-carte, fiches, fin de tour. */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { anecdoteDe, BUILDINGS, CREATURES, HEROES } from '@auvergne/content';
import { HERO_RECALL_COST, armyPower, computePath, canBuild, dayOf, etatDuLieu, heroStats, joursAvantLaFin, peuventSEchanger, sermentEnCours, playerIncomeOf, regles, sameCoord, weatherName, weatherStory, weekOf, weekSummary, forecastSentence } from '@auvergne/engine';
import type { ArmyStack, GameState, HeroInstance, HeroUid, MapObject, PlayerId, ResourceKey, Resources, TownState, TownUid, WorldMap } from '@auvergne/engine';
import type { Cible, Touche } from '../carte/aventure.js';
import { etatEnMots } from '../logique/etat-en-mots.js';
import { sonner, Armee, Bouton, bulle, cacherBulle, couleurDe, Creature, Fanion, fenetreOuverte, Icon, Icone, imgCreature, imgHeros, Jauge, NOMS_RESSOURCES, Portrait, Ressource, RESSOURCES, style } from '../ui/bases.js';
import { magasin, useTelephone, utiliser } from '../ui/magasin.js';
import { reseauDepuisLaBorne } from '../screens/bornes.js';
import { ficheDeLaCite, ficheDuHeros, ficheDuLieu, ficheDuTerrain, LIBELLES_DIFFICULTE, sousTitreDe, TONS_DIFFICULTE, type Fiche, type Regard } from '../screens/estimation.js';
import { nombre, pluriel } from '../screens/format.js';
import { herosDisponibles, prochainHeros } from '../screens/heros-actions.js';
import { revisiteDe } from '../screens/visite.js';
import { annulerChemin, confirmerChemin, dispatch, effacerNotice, previsualiserChemin, selectionner, useApp } from '../state/store.js';
import type { PathPreview, Selection } from '../state/types.js';
import { Echange } from './echange.js';
import { Pancartes } from './pancartes.js';
import { FicheHeros, Grimoire, Niveau } from './heros.js';
import { connaitEnBas, Echelle, GrandeCarte, MiniCarte } from './minicarte.js';
import { AlerteAssaut } from './remparts.js';
import { nomNu } from './nouvelles.js';
import { Rencontre } from './rencontre.js';
import { SuiviQuetes } from './quetes.js';
import { regie } from './regie.js';
import { imageDuLieu, nomDuLieu } from './recits.js';
import { Journal, MenuPartie, Royaume } from './royaume.js';
import { FenetreTablee } from './tablee.js';
import { CommentGagner } from './victoire.js';

export type Volet = 'heros' | 'sorts' | 'royaume' | 'journal' | 'carte' | 'victoire' | 'menu' | 'table' | null;

/** Ce que l'on regarde : un lieu, une cité, un héros ou un coin de lande. */
type Regarde = { quoi: 'objet'; uid: string } | { quoi: 'heros'; uid: string } | { quoi: 'case'; col: number; row: number };

export function EcranAventure(): ReactElement | null {
  const g = useApp((s) => s.game);
  const monde = useApp((s) => s.world);
  const moi = useApp((s) => s.localPlayer);
  const sel = useApp((s) => s.selection);
  const chemin = useApp((s) => s.pathPreview);
  const occupe = utiliser(regie().etat, (e) => e.occupe);
  const lieu = utiliser(regie().etat, (e) => e.lieu);
  const attente = utiliser(regie().etat, (e) => e.attente);
  const enLigne = useApp((s) => s.enLigne);
  /* la scène naît pendant le chargement : on ne branche les clics qu'une fois la carte dressée */
  const pret = utiliser(regie().etat, (e) => e.chargement === null);
  const [volet, setVolet] = useState<Volet>(null);
  const [vise, viser] = useState<Regarde | null>(null);
  const [cibler, setCibler] = useState<string | null>(null);
  const visible = lieu === 'carte';
  const telephone = useTelephone();

  /* clics sur la carte */
  const etat = useRef({ g, monde, moi, sel, chemin, occupe, cibler, vise });
  etat.current = { g, monde, moi, sel, chemin, occupe, cibler, vise };
  useEffect(() => {
    const c = regie().carte;
    if (!c) return;
    c.evenements.clic = (q, bouton, ou) => {
      ouvrirTiroir('');
      surClic(auBut(q, ou, etat.current), bouton, etat.current, viser, setVolet, setCibler);
    };
    let dernier = '';
    c.evenements.survol = (q, x, y) => {
      const clef = q ? `${q.objet?.uid ?? q.heros?.uid ?? ''}` : '';
      if (clef === dernier) return;
      dernier = clef;
      poserEtiquette(q && (q.objet || q.heros) ? { q, x, y } : null);
    };
    return () => {
      c.evenements.clic = undefined;
      c.evenements.survol = undefined;
    };
  }, [lieu, pret]);

  useEffect(() => {
    regie().caler();
  }, [g, sel, chemin]);

  /* un voyage de plusieurs jours se retrouve chaque matin : la route est déjà tracée, il n'y a plus qu'à partir */
  const enRoute = sel?.kind === 'heros' ? sel.uid : null;
  useEffect(() => {
    const { g: jeu, moi: j, chemin: deja, occupe: o } = etat.current;
    const h = enRoute && jeu ? jeu.heroes[enRoute] : null;
    const but = h?.path?.at(-1);
    if (!jeu || !monde || !h || !but || deja || o || h.owner !== j || jeu.activePlayer !== j || jeu.phase !== 'aventure') return;
    if (computePath(monde, jeu, h, but)?.path.length) previsualiserChemin(h.uid, but);
  }, [enRoute, g?.turn, g?.activePlayer, monde, occupe]);

  /* Alt : le nom de tout ce que l'on voit, tant qu'on la tient */
  const [nommer, setNommer] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const lacher = (): void => setNommer(false);
    const alt = (e: KeyboardEvent): void => {
      if (e.key !== 'Alt' || fenetreOuverte()) return;
      e.preventDefault();
      if (!e.repeat) setNommer(e.type === 'keydown');
    };
    addEventListener('keydown', alt);
    addEventListener('keyup', alt);
    addEventListener('blur', lacher);
    return () => {
      removeEventListener('keydown', alt);
      removeEventListener('keyup', alt);
      removeEventListener('blur', lacher);
      lacher();
    };
  }, [visible]);

  /* clavier */
  useEffect(() => {
    if (!visible) return;
    const touche = (e: KeyboardEvent): void => {
      const { g: jeu, moi: j, sel: s, occupe: o } = etat.current;
      if (!jeu || !j || o || fenetreOuverte() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const h = s?.kind === 'heros' && surPied(jeu, jeu.heroes[s.uid]) ? jeu.heroes[s.uid] : null;
      switch (e.key.toLowerCase()) {
        case 'h':
        case 'n': {
          const u = prochainHeros(jeu, j, h?.uid ?? null);
          if (u) choisirHeros(u);
          break;
        }
        case 't': {
          const u = jeu.players[j]?.towns[0];
          if (u) regie().allerEnCite(u);
          break;
        }
        case 'enter':
          if (etat.current.chemin && !(e.target instanceof HTMLButtonElement)) partir();
          break;
        case 'escape':
          ouvrirTiroir('');
          annulerChemin();
          viser(null);
          setCibler(null);
          break;
        case 'c':
          if (h) regie().regarder(h.at);
          break;
        case 'i':
          if (h) setVolet('heros');
          break;
        case 'g':
          if (h) setVolet('sorts');
          break;
        case 'j':
          setVolet('journal');
          break;
        case 'r':
          setVolet('royaume');
          break;
        case 'm':
          setVolet('carte');
          break;
        case 'b':
          if (monde && connaitEnBas(jeu, monde, j)) void regie().changerDEtage();
          break;
        case 'v':
          setVolet('victoire');
          break;
        case 'e':
          document.getElementById('fin-du-tour')?.click();
          break;
        case ' ':
          if (h && monde) agirSurPlace(jeu, monde, h);
          e.preventDefault();
          break;
        default:
          return;
      }
    };
    addEventListener('keydown', touche);
    return () => removeEventListener('keydown', touche);
  }, [visible, monde]);

  if (!g || !monde || !moi || !visible) return null;
  const joueur = g.players[moi];
  if (!joueur) return null;
  const h = sel?.kind === 'heros' ? (g.heroes[sel.uid] ?? null) : null;
  const mien = h && h.owner === moi && surPied(g, h) ? h : null;
  /* une cité choisie, ou rien du tout : la mini-carte garde quand même un héros bien en vue */
  const repere = mien ?? joueur.heroes.map((u) => g.heroes[u]).find((x) => surPied(g, x)) ?? null;
  const tombe = mien ? null : (h?.owner === moi ? h : joueur.heroes.map((u) => g.heroes[u]).find((x) => x && !surPied(g, x))) ?? null;
  const niveau = occupe || g.activePlayer !== moi ? null : joueur.heroes.map((u) => g.heroes[u]).find((x) => x?.pendingLevelUp);
  const aMoi = g.activePlayer === moi;
  const route = occupe || niveau ? null : joueur.heroes.find((u) => g.heroes[u]?.rencontre);

  return (
    <>
      <div className="hud pays">
        {telephone ? <Entete g={g} moi={moi} /> : <Tete g={g} moi={moi} />}
        <div className="outils">
          <Icone nom="menu" titre="Menu" aide="Sauvegarder, options, retour à l’accueil." onClick={() => setVolet('menu')} />
          <Icone nom="banniere" titre="Royaume" touche="R" aide="Vos cités, vos héros, vos revenus et vos rivaux." onClick={() => setVolet('royaume')} />
          <Icone nom="parchemin" titre="Quêtes et journal" touche="J" aide="Les Trois Rochers, le Trésor de Cervières, et tout ce qui s’est passé." onClick={() => setVolet('journal')} />
          <Icone id="bouton-nommer" nom="information" titre="Tout nommer" touche="Alt" presse={nommer} aide="Le nom de chaque lieu en vue, et ce qu’il y reste à faire." onClick={() => setNommer((n) => !n)} />
          {telephone ? (
            <>
              <Icone id="bouton-carte" nom="carte" titre="Carte du pays" aide="Châteaux, héros et combats des terres connues." onClick={() => setVolet('carte')} />
              <Echelle g={g} monde={monde} moi={moi} />
              <Icone id="comment-gagner" nom="competence_seigneurie" titre="Comment gagner" aide="Le but du jeu, et où en est chaque clan." point={joueur.towns.length ? null : '!'} onClick={() => setVolet('victoire')} />
            </>
          ) : (
            <Icone nom="loupe" titre="Vue d’ensemble" aide="Prendre de la hauteur, puis revenir." onClick={() => vueLarge()} />
          )}
        </div>
        <aside className="flanc">
          <MiniCarte g={g} monde={monde} moi={moi} heros={repere} agrandir={() => setVolet('carte')} />
          <SuiviQuetes g={g} monde={monde} moi={moi} ouvrir={() => setVolet('journal')} gagner={() => setVolet('victoire')} />
          <div className="tuile rang" aria-label="Vos héros">
            {joueur.heroes.map((u) => {
              const x = g.heroes[u];
              return x ? <Jeton key={u} h={x} g={g} actif={u === (mien ?? tombe)?.uid} fiche={() => setVolet('heros')} /> : null;
            })}
          </div>
          <div className="tuile rang" aria-label="Vos cités">
            {joueur.towns.map((u) => {
              const t = g.towns[u];
              return t ? <JetonCite key={u} g={g} t={t} /> : null;
            })}
          </div>
        </aside>
        {mien ? <BarreHeros g={g} monde={monde} h={mien} aMoi={aMoi && !occupe} chemin={chemin?.hero === mien.uid ? chemin : null} ouvrir={setVolet} telephone={telephone} /> : tombe ? <BarreVaincu g={g} h={tombe} aMoi={aMoi && !occupe} /> : null}
        <FinDuTour g={g} moi={moi} occupe={occupe} attente={attente} table={enLigne ? () => setVolet('table') : null} />
        {vise ? <Carnet g={g} monde={monde} moi={moi} h={mien} chemin={chemin?.hero === mien?.uid ? chemin : null} vise={vise} fermer={() => viser(null)} /> : null}
        {cibler ? <div className="consigne">Choisissez une destination sur la carte, ou appuyez sur Échap.</div> : null}
      </div>
      {nommer ? <Pancartes g={g} monde={monde} moi={moi} h={mien} telephone={telephone} /> : null}
      <Etiquette g={g} moi={moi} monde={monde} h={mien} vise={vise} />
      {volet === 'heros' && mien ? <FicheHeros uid={mien.uid} fermer={() => setVolet(null)} /> : null}
      {volet === 'sorts' && mien ? <Grimoire uid={mien.uid} fermer={() => setVolet(null)} viser={setCibler} /> : null}
      {volet === 'royaume' ? <Royaume fermer={() => setVolet(null)} /> : null}
      {volet === 'journal' ? <Journal fermer={() => setVolet(null)} /> : null}
      {volet === 'carte' ? <GrandeCarte g={g} monde={monde} moi={moi} heros={repere} fermer={() => setVolet(null)} /> : null}
      {volet === 'victoire' ? <CommentGagner g={g} monde={monde} moi={moi} fermer={() => setVolet(null)} quetes={() => setVolet('journal')} /> : null}
      {volet === 'menu' ? <MenuPartie fermer={() => setVolet(null)} table={() => setVolet('table')} /> : null}
      {volet === 'table' && enLigne ? <FenetreTablee code={enLigne} fermer={() => setVolet(null)} /> : null}
      {niveau?.pendingLevelUp && !volet ? <Niveau uid={niveau.uid} /> : null}
      <Rencontre uid={aMoi && !volet ? (route ?? null) : null} />
      {niveau || route || volet ? null : <Echange />}
    </>
  );
}

/* ───────────────── Gestes ───────────────── */

/** Un vaincu rentre à pied : il n'est plus sur la carte tant que son jour n'est pas venu. */
const surPied = (g: GameState, h: HeroInstance | undefined): boolean => Boolean(h && h.downUntilTurn <= g.turn);

function vueLarge(): void {
  const c = regie().carte?.cam;
  if (!c) return;
  c.redresser();
  void c.voler(c.cible.x, c.cible.z, c.recul > 30 ? 15 : 42, 0.8);
}

function choisirHeros(u: HeroUid): void {
  sonner('clic');
  selectionner({ kind: 'heros', uid: u });
  regie().carte?.choisir(u, true);
  regie().parler(u, 'salut');
}

/** Son portrait : la caméra revient d'abord sur lui ; quand elle y est déjà, on ouvre sa fiche. */
function toucherPortrait(h: HeroInstance, actif: boolean, fiche: () => void): void {
  if (!actif) return choisirHeros(h.uid);
  const c = regie().carte;
  if (!c || c.tient(h.at)) return fiche();
  sonner('clic');
  regie().regarder(h.at, c.recul > 26 ? 15 : undefined);
}

function partir(): void {
  if (regie().etat.lire().occupe) return;
  cacherBulle();
  poserEtiquette(null);
  confirmerChemin();
}

/** On entre par la porte peinte : l'étiquette du lieu ne reste pas en travers. */
function franchir(cite: TownUid): void {
  cacherBulle();
  poserEtiquette(null);
  regie().allerEnCite(cite, true);
}

/** Un héros posé sur une échelle peut la reprendre : on le dit avec le bon verbe. */
const gesteDuPassage = (o: MapObject): string | null => (o.data['portail'] ? (o.uid.startsWith('P_') ? 'Descendre' : 'Remonter') : null);

function agirSurPlace(g: GameState, monde: WorldMap, h: HeroInstance): void {
  const o = Object.values(g.objects).find((x) => sameCoord(x.entrance, h.at) && revisiteDe(g, h, x, monde).possible);
  if (o) dispatch({ type: 'HeroInteract', hero: h.uid, object: o.uid });
}

/** La route que l'on a tracée, et le jour de chacun de ses pas. */
type Route = Readonly<PathPreview>;
const joursDe = (r: Route | null): number => (r ? (r.days.at(-1) ?? 0) + 1 : 0);

interface Etat {
  g: GameState | null;
  monde: WorldMap | null;
  moi: PlayerId | null;
  sel: Selection | null;
  chemin: Route | null;
  occupe: boolean;
  cibler: string | null;
  vise: Regarde | null;
}

/** À combien de points d'écran du but un second toucher compte encore : le doigt vise large, la souris juste. */
const VISEE = { doigt: 32, souris: 13 } as const;

/**
 * Le second toucher confirme la route : tombé juste à côté du but, il le confirme quand même. Mais s'il désigne autre
 * chose, un lieu, un héros, c'est de cela qu'il s'agit.
 */
function auBut(q: Cible, ou: Touche, { g, chemin }: Etat): Cible {
  const c = regie().carte;
  if (!g || !chemin || !c || q.objet || q.heros || sameCoord(chemin.to, q.case) || !c.sousLesYeux(chemin.to)) return q;
  const but = c.ecran(c.point(chemin.to));
  const voisine = c.ecran(c.point({ ...chemin.to, col: chemin.to.col + 1 }));
  if (!but || !voisine) return q;
  const loin = Math.min(ou.doigt ? VISEE.doigt : VISEE.souris, Math.hypot(voisine.x - but.x, voisine.y - but.y) * 0.95);
  return Math.hypot(ou.x - but.x, ou.y - but.y) <= loin ? { ...q, case: chemin.to } : q;
}

function surClic(q: Cible, bouton: number, e: Etat, viser: (r: Regarde | null) => void, volet: (v: Volet) => void, setCibler: (s: string | null) => void): void {
  const { g, moi, sel, chemin } = e;
  regie().congedier();
  if (e.occupe) regie().presser();
  if (!g || !moi || e.occupe) return;
  const h = sel?.kind === 'heros' ? g.heroes[sel.uid] : null;
  const mien = h && h.owner === moi && surPied(g, h) ? h : null;
  if (e.cibler && mien) {
    setCibler(null);
    if (bouton === 0) regie().incanter({ type: 'CastAdventureSpell', hero: mien.uid, spell: e.cibler, target: q.case });
    return;
  }
  const regarde: Regarde | null = q.heros ? { quoi: 'heros', uid: q.heros.uid } : q.objet ? { quoi: 'objet', uid: q.objet.uid } : null;
  if (bouton === 2) {
    viser(regarde ?? { quoi: 'case', ...q.case });
    return;
  }
  if (q.heros && q.heros.owner === moi) {
    if (q.heros.uid === mien?.uid) {
      if (q.heros.inTown) franchir(q.heros.inTown);
      else volet('heros');
    } else if (mien && chemin && sameCoord(chemin.to, q.case)) partir();
    else if (mien && g.activePlayer === moi && peuventSEchanger(g, mien, q.heros)) {
      /* la fiche propose déjà l'échange : un second toucher vaut pour un oui */
      if (e.vise?.quoi === 'heros' && e.vise.uid === q.heros.uid) regie().reunir(mien.uid, q.heros.uid);
      else {
        annulerChemin();
        viser(regarde);
      }
    } else if (mien && g.activePlayer === moi && mien.movement > 0 && previsualiserChemin(mien.uid, q.case)) {
      sonner('clic');
      viser(regarde);
    } else {
      effacerNotice();
      choisirHeros(q.heros.uid);
      viser(null);
    }
    return;
  }
  const cite = q.objet?.kind === 'ville' || q.objet?.kind === 'village' ? g.towns[String(q.objet.data['townUid'])] : null;
  if (cite?.owner === moi && (!mien || sameCoord(mien.at, q.case))) {
    franchir(cite.uid);
    return;
  }
  if (!mien || g.activePlayer !== moi) {
    viser(regarde);
    return;
  }
  if (chemin && chemin.hero === mien.uid && sameCoord(chemin.to, q.case)) {
    viser(null);
    partir();
    return;
  }
  viser(regarde);
  if (sameCoord(mien.at, q.case)) {
    annulerChemin();
    if (q.objet && e.monde) agirSurPlace(g, e.monde, mien);
    return;
  }
  sonner('clic');
  if (!previsualiserChemin(mien.uid, q.case)) sonner('alerte');
}

/* ───────────────── Tête : trésor et calendrier ───────────────── */

/** Le trésor montré : il attend que le butin y tombe. */
const useTresor = (g: GameState, moi: PlayerId): { montre: Resources; revenu: Partial<Resources> } => ({
  montre: utiliser(regie().etat, (e) => e.caisse) ?? g.players[moi]!.resources,
  revenu: useMemo(() => playerIncomeOf(g, moi), [g, moi]),
});

const aideDe = (k: ResourceKey, reserve: number, revenu: number | undefined): ReactElement => (
  <>
    <strong>{NOMS_RESSOURCES[k]}</strong>
    <div>
      {nombre(reserve)} en réserve
      {revenu ? <span className="ton-vert"> · +{nombre(revenu)} par jour</span> : null}
    </div>
    <div className="petit doux">{USAGE[k]}</div>
  </>
);

export function Tete({ g, moi }: { g: GameState; moi: PlayerId }): ReactElement {
  const { montre, revenu } = useTresor(g, moi);
  return (
    <div className="tuile tete">
      {RESSOURCES.map((k) => (
        <span key={k} className="res" data-res={k} {...bulle(aideDe(k, g.players[moi]!.resources[k], revenu[k]))}>
          <Icon name={`ressource_${k}`} size={22} />
          <span>{nombre(montre[k])}</span>
          {revenu[k] ? <small>+{nombre(revenu[k]!)}</small> : null}
        </span>
      ))}
      <Calendrier g={g} classe="date" />
    </div>
  );
}

function Calendrier({ g, classe }: { g: GameState; classe: string }): ReactElement {
  const semaine = weekSummary(g);
  /* au téléphone, c'est la seule place où une soirée dit sans qu'on demande combien il en reste */
  const fin = joursAvantLaFin(g);
  const serment = sermentEnCours(g);
  return (
    <button
      type="button"
      className={classe}
      {...bulle(
        <>
          <strong>
            Semaine {weekOf(g.turn)}, jour {dayOf(g.turn)}
          </strong>
          <div className="petit">Les demeures se repeuplent chaque lundi (jour 1).</div>
          {semaine.name ? (
            <div className="petit ton-or">
              {semaine.name} : <span className="doux">{semaine.text}</span>
            </div>
          ) : null}
          <hr className="filet" />
          <strong>{weatherName(g.weather.current)}</strong>
          <div className="petit doux">{weatherStory(g.weather.current)}</div>
          <div className="petit">{forecastSentence(g)}</div>
        </>,
      )}
    >
      <span>
        Sem. {weekOf(g.turn)} · J{dayOf(g.turn)}
      </span>
      {serment ? <span className="petit ton-or">Serment {serment.reste} j</span> : fin === null ? <span className="petit doux">{weatherName(g.weather.current)}</span> : <span className={`petit ${fin > 7 ? 'doux' : 'ton-or'}`}>{fin > 1 ? `Reste ${fin} j` : fin ? 'Dernier jour' : 'C’est fini'}</span>}
    </button>
  );
}
const USAGE: Record<string, string> = {
  ecus: 'Pour tout : recruter, bâtir, payer le meunier.',
  bois: 'Le premier des matériaux. Les scieries en donnent.',
  granit: 'Murs, tours et demeures. Se trouve en carrière.',
  fer: 'Armes et armures des troupes de haut rang.',
  sel: 'Conserve la viande, les traités et les amitiés.',
  essence: 'La sève des Bois Noirs. Les Ermites en sont friands.',
  filDor: 'La fierté des passementières. Les créatures légendaires n’acceptent rien d’autre.',
};

/* ───────────────── Au téléphone : trésor et troupe dans leur tiroir ───────────────── */

type Tiroir = 'tresor' | 'troupe' | '';
const CLEF_TIROIR = 'auvergne.tiroir.v1';
/** Un seul s'ouvre à la fois : la carte garde la plus grande part de l'écran. */
const tiroirs = magasin<{ ouvert: Tiroir }>({ ouvert: tiroirGarde() });

function tiroirGarde(): Tiroir {
  try {
    const t = localStorage.getItem(CLEF_TIROIR);
    return t === 'tresor' || t === 'troupe' ? t : '';
  } catch {
    return '';
  }
}

function ouvrirTiroir(ouvert: Tiroir): void {
  if (tiroirs.lire().ouvert === ouvert) return;
  tiroirs.poser({ ouvert });
  try {
    localStorage.setItem(CLEF_TIROIR, ouvert);
  } catch {
    /* sans importance */
  }
}

/** Publie la hauteur d'une pièce : fin du tour, fiche et conseil s'écartent quand elle s'ouvre. */
const publierHauteur = (variable: string) => (el: HTMLElement | null): (() => void) | undefined => {
  if (!el) return undefined;
  const { style: racine } = document.documentElement;
  const o = new ResizeObserver(() => racine.setProperty(variable, `${el.offsetHeight}px`));
  o.observe(el);
  return () => {
    o.disconnect();
    racine.removeProperty(variable);
  };
};
const mesurerBarre = publierHauteur('--barre');
const mesurerTresor = publierHauteur('--tresor');

function BoutonTiroir({ de, image, valeur, nom, titre }: { de: 'tresor' | 'troupe'; image: string; valeur: string; nom: string; titre: string }): ReactElement {
  const ouvert = utiliser(tiroirs, (t) => t.ouvert === de);
  return (
    <button
      type="button"
      id={`bouton-${de}`}
      className="tiroir"
      aria-label={titre}
      aria-expanded={ouvert}
      aria-controls={de}
      onClick={() => {
        cacherBulle();
        sonner('clic');
        ouvrirTiroir(ouvert ? '' : de);
      }}
    >
      <img src={image} alt="" draggable={false} />
      <span>
        <b>{valeur}</b>
        <small>{nom}</small>
      </span>
      <Icon name="chevron" size={16} />
    </button>
  );
}

/** Tiroir fermé, la ressource qui vient de tomber se montre un instant sur le bouton ; puis l'or reprend sa place. */
function useDernierGain(r: Resources): ResourceKey {
  const [montree, montrer] = useState<ResourceKey>('ecus');
  const avant = useRef(r);
  const neuves = useRef(new Set<ResourceKey>());
  useEffect(() => {
    for (const k of RESSOURCES) if (r[k] > avant.current[k]) neuves.current.add(k);
    avant.current = r;
    /* le revenu du matin tombe partout à la fois : là, rien à montrer en particulier */
    const seule = setTimeout(() => {
      const [k, autre] = neuves.current;
      neuves.current.clear();
      if (k && !autre) montrer(k);
    }, 150);
    const fin = setTimeout(() => montrer('ecus'), 2800);
    return () => {
      clearTimeout(seule);
      clearTimeout(fin);
    };
  }, [r]);
  return montree;
}

function Entete({ g, moi }: { g: GameState; moi: PlayerId }): ReactElement {
  const { montre, revenu } = useTresor(g, moi);
  const ouvert = utiliser(tiroirs, (t) => t.ouvert === 'tresor');
  const k = useDernierGain(montre);
  return (
    <div className="entete">
      <BoutonTiroir de="tresor" image={`/img/carte/ressource-${k}.webp`} valeur={nombre(montre[k])} nom={k === 'ecus' ? 'Trésor' : NOMS_RESSOURCES[k].replace(' sylvestre', '')} titre={`Trésor : ${nombre(montre.ecus)} écus`} />
      <Calendrier g={g} classe="tuile date" />
      {ouvert ? (
        <div className="tuile tresor" id="tresor" ref={mesurerTresor}>
          {RESSOURCES.map((x) => (
            <div key={x} data-res={x} {...bulle(aideDe(x, g.players[moi]!.resources[x], revenu[x]))}>
              <img src={`/img/carte/ressource-${x}.webp`} alt="" draggable={false} />
              <span>
                <b>{nombre(montre[x])}</b>{' '}
                {revenu[x] ? <i>+{nombre(revenu[x]!)}{x === 'ecus' ? ' par jour' : ''}</i> : null}
                <small>{NOMS_RESSOURCES[x]}</small>
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const pilesDe = (h: HeroInstance): ArmyStack[] => h.army.filter((p): p is ArmyStack => Boolean(p && p.count > 0));

function BoutonTroupe({ h }: { h: HeroInstance }): ReactElement {
  const piles = pilesDe(h);
  const total = piles.reduce((n, p) => n + p.count, 0);
  /* le tiroir s'ouvre sur ses images, pas sur des cases vides */
  const especes = piles.map((p) => p.creature).join();
  useEffect(() => {
    for (const c of especes.split(',')) if (c) new Image().src = imgCreature(c);
  }, [especes]);
  const meilleure = piles.reduce<ArmyStack | null>((a, p) => (a && CREATURES[a.creature]!.tier >= CREATURES[p.creature]!.tier ? a : p), null);
  return <BoutonTiroir de="troupe" image={meilleure ? imgCreature(meilleure.creature) : imgHeros(h.def)} valeur={total > 9999 ? `${Math.floor(total / 1000)}k` : nombre(total)} nom="Troupe" titre={`Troupe : ${pluriel(total, 'créature')}`} />;
}

/* ───────────────── Jetons de droite ───────────────── */

function Jeton({ h, g, actif, fiche }: { h: HeroInstance; g: GameState; actif: boolean; fiche: () => void }): ReactElement {
  const d = HEROES[h.def];
  const s = heroStats(g, h);
  const retour = h.downUntilTurn > g.turn ? h.downUntilTurn : 0;
  return (
    <div className={`jh${actif ? ' actif' : ''}${h.movement <= 0 ? ' dort' : ''}`}>
      <Portrait
        heros={h.def}
        niveau={h.level}
        couleur={couleurDe(h.owner)}
        taille={undefined}
        onClick={() => (retour ? selectionner({ kind: 'heros', uid: h.uid }) : toucherPortrait(h, actif, fiche))}
        aide={
          <>
            <strong>{d?.name}</strong>
            {retour ? <div className="petit ton-rouge">Vaincu : de retour à la cité au jour {retour}.</div> : null}
            <div className="petit doux">
              {d?.class}, niveau {h.level}
            </div>
            <div className="petit">
              Marche {nombre(h.movement)} / {nombre(s.movementMax)} · Mana {h.mana} / {s.manaMax}
            </div>
          </>
        }
      />
      {retour ? <span className="retour">J{retour}</span> : h.inTown ? <span className="abri"><Icon name="cite" size={17} /></span> : null}
      <div className="barres">
        <i style={style({ '--b': '#8fd45a', '--k': `${Math.min(100, (h.movement / Math.max(1, s.movementMax)) * 100)}%` })} />
        <i style={style({ '--b': '#5fa8ff', '--k': `${Math.min(100, (h.mana / Math.max(1, s.manaMax)) * 100)}%` })} />
      </div>
    </div>
  );
}

function JetonCite({ g, t }: { g: GameState; t: TownState }): ReactElement {
  const chantier = !t.builtThisTurn && Object.keys(BUILDINGS).some((b) => canBuild(g, t, b).ok);
  return (
    <div className="jh">
      <button type="button" className="portrait" style={style({ '--c': couleurDe(t.owner) })} aria-label={t.name} onClick={() => regie().allerEnCite(t.uid)} {...bulle(<><strong>{t.name}</strong><div className="petit">{t.builtThisTurn ? 'Un ouvrage a été bâti aujourd’hui.' : chantier ? 'On peut bâtir ici aujourd’hui.' : 'Rien d’abordable à bâtir pour l’instant.'}</div></>)}>
        <img src={`/img/batiments/${t.faction}-capitole.webp`} alt="" style={{ objectFit: 'contain' }} />
        {chantier ? (
          <span className="niv" style={{ padding: '0 3px' }}>
            <Icon name="marteau" size={16} />
          </span>
        ) : null}
      </button>
    </div>
  );
}

/* ───────────────── Barre du héros ───────────────── */

/** Le héros vaincu : où il est, quand il revient, et de quoi abréger l'attente. */
function BarreVaincu({ g, h, aMoi }: { g: GameState; h: HeroInstance; aMoi: boolean }): ReactElement {
  const nom = HEROES[h.def]?.name ?? 'Votre héros';
  const p = g.players[h.owner]!;
  const jours = h.downUntilTurn - g.turn;
  const cite = p.towns[0];
  const autre = herosDisponibles(g, h.owner)[0];
  return (
    <div className="tuile barre-heros vaincu" id="barre-vaincu" role="status" ref={mesurerBarre}>
      <Portrait heros={h.def} niveau={h.level} couleur={couleurDe(h.owner)} taille={66} />
      <div className="recit">
        <h3>{nom} a perdu la bataille</h3>
        <p className="petit">
          Retour à pied, sans une égratignure, sauf à l’orgueil. À la cité <b className="ton-or">{jours > 1 ? `dans ${jours} jours` : 'demain matin'}</b> avec une petite escorte.
        </p>
      </div>
      <div className="issues">
        <Bouton id="caleche" taille="mini" genre="or" inactif={!aMoi ? true : !cite ? 'Vous n’avez plus de cité où le déposer.' : p.resources.ecus < HERO_RECALL_COST ? 'Pas assez d’écus : il faudra l’attendre.' : false} aide={`Une calèche va chercher ${nom} et le dépose à la cité tout de suite.`} onClick={() => dispatch({ type: 'RecallHero', hero: h.uid })}>
          Le ramener tout de suite <Ressource clef="ecus" valeur={HERO_RECALL_COST} />
        </Bouton>
        {autre ? (
          <Bouton taille="mini" onClick={() => choisirHeros(autre)}>Voir {HEROES[g.heroes[autre]!.def]?.name}</Bouton>
        ) : cite ? (
          <Bouton taille="mini" onClick={() => regie().allerEnCite(cite)}>Aller à la cité</Bouton>
        ) : null}
      </div>
    </div>
  );
}

function BarreHeros({ g, monde, h, aMoi, chemin, ouvrir, telephone }: { g: GameState; monde: WorldMap; h: HeroInstance; aMoi: boolean; telephone: boolean; chemin: Route | null; ouvrir: (v: Volet) => void }): ReactElement {
  const d = HEROES[h.def];
  const s = heroStats(g, h);
  const ici = Object.values(g.objects).find((o) => sameCoord(o.entrance, h.at) && revisiteDe(g, h, o, monde).possible);
  const passage = ici && gesteDuPassage(ici);
  const parole = utiliser(regie().etat, (e) => e.parole);
  const jours = joursDe(chemin);
  const ouverte = utiliser(tiroirs, (t) => t.ouvert === 'troupe') && telephone;
  return (
    <div className="tuile barre-heros" id="barre-heros" ref={mesurerBarre}>
      {parole?.heros === h.uid ? <p key={parole.clef} className="parole" role="status">{parole.texte}</p> : null}
      <Portrait heros={h.def} niveau={h.level} couleur={couleurDe(h.owner)} taille={66} onClick={() => toucherPortrait(h, true, () => ouvrir('heros'))} aide={<><strong>{d?.name}</strong><div className="petit">Un clic : la carte revient sur lui. Un second : sa fiche<span className="raccourci"> (I)</span>.</div></>} />
      <div className="qui">
        <h3>{d?.name}</h3>
        <div className="petit doux un-ligne">{d?.title}</div>
        <div style={{ display: 'grid', gap: 3, marginTop: 4 }}>
          <div {...bulle(<><strong>Marche</strong>{nombre(h.movement)} points sur {nombre(s.movementMax)}. La route coûte moins, la forêt davantage.</>)}>
            <Jauge valeur={h.movement} max={s.movementMax} couleur="#8fd45a" />
          </div>
          <div {...bulle(<><strong>Mana</strong>{h.mana} sur {s.manaMax}. Se regagne en dormant, en ville ou à la source.</>)}>
            <Jauge valeur={h.mana} max={s.manaMax} couleur="#5fa8ff" />
          </div>
        </div>
      </div>
      {telephone ? null : <Armee piles={h.army} />}
      <div className="actions">
        {telephone ? <BoutonTroupe h={h} /> : null}
        <Icone id="bouton-partir" nom="pas" point={jours > 1 ? `${jours} j` : null} titre={chemin ? `En route ! ${jours > 1 ? `(${jours} jours)` : '(aujourd’hui)'}` : 'En route'} touche="Entrée" aide={chemin ? 'Ou cliquez une seconde fois sur la destination.' : 'Cliquez d’abord une destination sur la carte.'} inactif={!chemin || !aMoi} presse={Boolean(chemin)} onClick={partir} />
        <Icone nom="livre" titre="Grimoire" touche="G" aide="Les sorts à lancer sur la carte." onClick={() => ouvrir('sorts')} />
        <Icone nom="oeil" titre={passage ? `${passage} par ${nomDuLieu(ici!)}` : ici ? `Agir ici : ${nomDuLieu(ici)}` : 'Agir sur place'} touche="Espace" aide={passage ? 'Reprendre ce passage, sans bouger d’un pas.' : ici ? 'Interagir de nouveau avec ce lieu.' : 'Rien à faire là où se tient le héros.'} inactif={!ici || !aMoi} presse={Boolean(passage)} onClick={() => agirSurPlace(g, monde, h)} />
        <Icone nom="bouclier" titre="Fiche du héros" touche="I" aide="Caractéristiques, artefacts, compétences, armée." onClick={() => ouvrir('heros')} />
      </div>
      {ouverte ? (
        <div className="troupe" id="troupe">
          {pilesDe(h).map((p, i) => <Creature key={i} pile={p} />)}
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────── Fin du tour ───────────────── */

function FinDuTour({ g, moi, occupe, attente, table }: { g: GameState; moi: PlayerId; occupe: boolean; attente: string | null; table: (() => void) | null }): ReactElement {
  const [demande, setDemande] = useState(false);
  const mien = g.activePlayer === moi;
  const libres = g.players[moi]!.heroes.map((u) => g.heroes[u]).filter((h): h is HeroInstance => Boolean(h && h.movement >= 100 && !h.inTown));
  const niveau = g.players[moi]!.heroes.some((u) => g.heroes[u]?.pendingLevelUp);
  /* un tiroir ouvert prend la place de la question */
  const tiroir = utiliser(tiroirs, (t) => t.ouvert);
  useEffect(() => setDemande(false), [g.turn, g.activePlayer, tiroir]);
  const finir = (): void => {
    setDemande(false);
    sonner('page');
    dispatch({ type: 'EndTurn' });
  };
  return (
    <div className="fin">
      {mien && !demande ? <AlerteAssaut g={g} moi={moi} /> : null}
      {demande ? (
        <div className="tuile" style={{ padding: 14, width: 290 }}>
          <p style={{ marginBottom: 10 }}>
            {libres.length > 1 ? `${libres.length} héros peuvent encore marcher` : `${HEROES[libres[0]?.def ?? '']?.name ?? 'Un héros'} peut encore marcher`}. Finir quand même ?
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Bouton taille="mini" onClick={() => { setDemande(false); if (libres[0]) choisirHeros(libres[0].uid); }}>
              Me montrer
            </Bouton>
            <Bouton taille="mini" genre="or" onClick={finir}>
              Finir le tour
            </Bouton>
          </div>
        </div>
      ) : null}
      {mien ? (
        <button
          id="fin-du-tour"
          type="button"
          className={`btn or sablier${libres.length === 0 && !occupe ? ' appel' : ''}`}
          disabled={occupe || niveau}
          onClick={() => {
            if (libres.length && !demande) {
              sonner('clic');
              ouvrirTiroir('');
              setDemande(true);
            } else finir();
          }}
          {...bulle(<><strong>Fin du tour<span className="raccourci"> (E)</span></strong>Les autres maisons jouent, puis un nouveau jour se lève.</>)}
        >
          <Icon name="sablier" size={38} />
          Fin du tour
        </button>
      ) : (
        <div className="tuile attente">
          <Icon name="sablier" size={26} />
          <div>
            <Fanion de={g.activePlayer} /> {attente ?? `${nomNu(g, g.activePlayer)}${g.players[g.activePlayer]?.kind === 'ia' ? ' (ordinateur)' : ''}`} réfléchit…
          </div>
          {table ? <Bouton id="voir-table" taille="mini" onClick={table} aide="Rappeler, passer un tour avec accord, inviter quelqu’un.">La table</Bouton> : null}
        </div>
      )}
    </div>
  );
}

/* ───────────────── Fiche d'un lieu ───────────────── */

function regardDe(g: GameState, monde: WorldMap, moi: PlayerId, h: HeroInstance | null): Regard {
  return { moi, fog: g.players[moi]?.fog ?? null, cols: monde.cols, heros: h };
}

function ficheDe(g: GameState, monde: WorldMap, moi: PlayerId, h: HeroInstance | null, v: Regarde): { f: Fiche; image: string | null; objet: MapObject | null } | null {
  const r = regardDe(g, monde, moi, h);
  if (v.quoi === 'heros') {
    const x = g.heroes[v.uid];
    return x ? { f: ficheDuHeros(g, x, r), image: `/img/portraits/${x.def}.webp`, objet: null } : null;
  }
  if (v.quoi === 'case') {
    const f = ficheDuTerrain(monde, { col: v.col, row: v.row }, r);
    return f ? { f, image: null, objet: null } : null;
  }
  const o = g.objects[v.uid];
  if (!o) return null;
  const t = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
  return { f: t ? ficheDeLaCite(g, t, r) : ficheDuLieu(g, o, r), image: imageDuLieu(o), objet: o };
}

function Carnet({ g, monde, moi, h, chemin, vise, fermer }: { g: GameState; monde: WorldMap; moi: PlayerId; h: HeroInstance | null; chemin: Route | null; vise: Regarde; fermer: () => void }): ReactElement | null {
  const x = ficheDe(g, monde, moi, h, vise);
  const boite = useRef<HTMLDivElement>(null);
  /* le temps d'un double toucher, la fiche laisse passer le doigt ; ensuite seulement la carte s'écarte */
  const [posee, setPosee] = useState(false);
  const clef = vise.quoi === 'case' ? `${vise.col},${vise.row}` : vise.uid;
  useEffect(() => {
    setPosee(false);
    const t = setTimeout(() => {
      setPosee(true);
      const o = vise.quoi === 'objet' ? g.objects[vise.uid] : null;
      const at = vise.quoi === 'case' ? { col: vise.col, row: vise.row } : (o?.entrance ?? (vise.quoi === 'heros' ? g.heroes[vise.uid]?.at : undefined));
      if (at && boite.current) regie().carte?.degager(at, boite.current.getBoundingClientRect());
    }, 420);
    return () => clearTimeout(t);
  }, [clef]);
  if (!x) return null;
  const { f, image, objet } = x;
  const st = sousTitreDe(f);
  const bornes = objet?.kind === 'borne' ? reseauDepuisLaBorne(g, h, objet) : null;
  const revient = objet && h && g.activePlayer === moi ? revisiteDe(g, h, objet, monde).possible : false;
  const cite = objet && (objet.kind === 'ville' || objet.kind === 'village') ? g.towns[String(objet.data['townUid'])] : null;
  const vrai = objet ? anecdoteDe(f.titre) : null;
  const guette = Boolean(objet?.kind === 'garde' && h && h.owner === moi && regles(g).aguets && armyPower(objet.guard ?? []) > armyPower(h.army));
  const vu = vise.quoi === 'heros' ? g.heroes[vise.uid] : null;
  const cousin = vu && h && vu.owner === moi && vu.uid !== h.uid && g.activePlayer === moi ? vu : null;
  const voisins = Boolean(cousin && h && peuventSEchanger(g, h, cousin));
  const juge = objet ? etatDuLieu(g, monde, objet, moi, h) : null;
  const etat = objet && !cite ? etatEnMots(g, objet, juge, h?.uid ?? null) : null;
  /* la route mène ici : partir se fait aussi d'ici, sans avoir à viser la case une seconde fois */
  const but = objet?.entrance ?? vu?.at;
  const mene = chemin && but && !cousin && cite?.owner !== moi && sameCoord(chemin.to, but) ? joursDe(chemin) : 0;
  const combat = Boolean((juge?.garde && juge.de !== moi) || (vu && vu.owner !== moi));
  return (
    <div className="tuile fiche" ref={boite} style={posee ? undefined : { pointerEvents: 'none' }}>
      <button type="button" className="fermer" aria-label="Fermer" onClick={fermer}>
        ✕
      </button>
      {image ? <img className="vignette" src={image} alt="" /> : null}
      <h3>{f.titre}</h3>
      {st ? <div className="petit doux">{st}</div> : null}
      {f.proprietaire ? (
        <div className="petit" style={{ marginTop: 4 }}>
          <Fanion de={f.proprietaire.id} /> {f.proprietaire.id === moi ? 'À vous' : f.proprietaire.nom}
        </div>
      ) : null}
      {etat && !(f.proprietaire && !etat.suite) ? (
        <div className="etat-lieu">
          {f.proprietaire ? null : <span className={`puce ${etat.ton}`}>{etat.mot}</span>}
          {etat.suite ? <span className="petit doux">{etat.suite}</span> : null}
        </div>
      ) : null}
      {f.difficulte && f.difficulte !== 'inconnue' ? (
        <div style={{ margin: '7px 0' }}>
          <span className={`puce ${TONS_DIFFICULTE[f.difficulte]}`}>
            <Icon name="combat" size={16} /> {LIBELLES_DIFFICULTE[f.difficulte]}
          </span>
          {guette ? <span className="puce grenat" style={{ marginLeft: 6 }}>Attaque à un pas</span> : null}
        </div>
      ) : null}
      {f.piles.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0', clear: 'both' }}>
          {f.piles.map((p, i) => (
            <div key={i} style={{ textAlign: 'center', width: 66 }}>
              <Creature pile={{ creature: p.creature, count: p.effectif ?? 1 }} taille={52} classe={p.effectif === null ? 'flou' : ''} />
              <div className="petit doux" style={{ lineHeight: 1.1 }}>
                {p.effectif === null ? p.quantite.replace(/ d[e’']$/, '') : ''}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {f.notes.map((n, i) => (
        <p key={i} className={i === 0 && !f.piles.length ? 'conte' : 'petit doux'} style={{ marginTop: 6 }}>
          {n}
        </p>
      ))}
      {vrai ? (
        <details className="anecdote">
          <summary>{vrai.invente ? 'Vrai lieu, fausse histoire' : 'Le saviez-vous ?'}</summary>
          <p>
            <b>{vrai.titre}.</b> {vrai.texte}
          </p>
          <small>Source : {vrai.url ? <a href={vrai.url} target="_blank" rel="noreferrer">{vrai.source}</a> : vrai.source}</small>
        </details>
      ) : null}
      {bornes?.surLaBorne && bornes.offres.length ? (
        <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
          <strong className="ton-or">Voyager vers</strong>
          {bornes.offres.map((o) => (
            <Bouton key={o.vers} taille="mini" classe="large" inactif={o.possible ? false : (o.refus ?? true)} onClick={() => h && dispatch({ type: 'UseBorne', hero: h.uid, to: o.vers })}>
              {o.nom} {o.gratuit ? '' : <Ressource clef="ecus" valeur={o.coutEcus} />}
            </Bouton>
          ))}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        {cousin && h ? (
          <>
            <Bouton id="rejoindre" taille="mini" genre="or" onClick={() => { fermer(); if (voisins) regie().reunir(h.uid, cousin.uid); else if (previsualiserChemin(h.uid, cousin.at)) partir(); }}>
              {voisins ? 'Échanger' : 'Rejoindre'}
            </Bouton>
            <Bouton id="le-choisir" taille="mini" onClick={() => { fermer(); choisirHeros(cousin.uid); }}>Choisir</Bouton>
          </>
        ) : null}
        {cite?.owner === moi ? (
          <>
            {h && h.inTown !== cite.uid && g.activePlayer === moi && !cite.visitingHero ? (
              <Bouton id="y-entrer" taille="mini" genre="or" onClick={() => { fermer(); if (previsualiserChemin(h.uid, cite.at)) partir(); }}>
                {HEROES[h.def]?.name} y va
              </Bouton>
            ) : null}
            <Bouton taille="mini" icone="cite" onClick={() => regie().allerEnCite(cite.uid)}>Voir la cité</Bouton>
          </>
        ) : null}
        {mene ? (
          <Bouton id="y-aller" taille="mini" genre="or" icone={combat ? 'combat' : 'pas'} onClick={() => { fermer(); partir(); }}>
            {combat ? 'À l’attaque' : 'Y aller'} · {mene > 1 ? `${mene} jours` : 'aujourd’hui'}
          </Bouton>
        ) : null}
        {revient && objet ? (
          <Bouton taille="mini" genre="or" onClick={() => h && dispatch({ type: 'HeroInteract', hero: h.uid, object: objet.uid })}>
            {gesteDuPassage(objet) ?? 'Interagir'}
          </Bouton>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────────── Étiquette au survol ───────────────── */

let poserEtiquette: (e: { q: Cible; x: number; y: number } | null) => void = () => undefined;

function Etiquette({ g, moi, monde, h, vise }: { g: GameState; moi: PlayerId; monde: WorldMap; h: HeroInstance | null; vise: Regarde | null }): ReactElement | null {
  const [e, poser] = useState<{ q: Cible; x: number; y: number } | null>(null);
  useEffect(() => {
    poserEtiquette = poser;
    return () => {
      poserEtiquette = () => undefined;
    };
  }, []);
  /* la fiche ouverte dit déjà tout de ce lieu */
  if (!e || (vise && vise.quoi !== 'case' && vise.uid === (e.q.heros ?? e.q.objet)?.uid)) return null;
  const x = ficheDe(g, monde, moi, h, e.q.heros ? { quoi: 'heros', uid: e.q.heros.uid } : { quoi: 'objet', uid: e.q.objet!.uid });
  if (!x) return null;
  const { f } = x;
  const o = e.q.heros ? null : g.objects[e.q.objet!.uid];
  const etat = o ? etatEnMots(g, o, etatDuLieu(g, monde, o, moi, h), h?.uid ?? null) : null;
  return (
    <div className="bulle" style={{ transform: `translate(${Math.min(innerWidth - 300, e.x + 18)}px,${Math.min(innerHeight - 130, e.y + 20)}px)`, maxWidth: 280 }}>
      <strong>{f.titre}</strong>
      {sousTitreDe(f) ? <div className="petit doux">{sousTitreDe(f)}</div> : null}
      {f.piles.length ? <div className="petit">{f.piles.slice(0, 3).map((p) => `${p.quantite} ${p.nom}`).join(', ')}</div> : null}
      {f.difficulte && f.difficulte !== 'inconnue' ? <span className={`puce ${TONS_DIFFICULTE[f.difficulte]}`}>{LIBELLES_DIFFICULTE[f.difficulte]}</span> : null}
      {etat && !(etat.mot === 'Gardé' && f.difficulte) ? (
        <div className="etat-lieu">
          <span className={`puce ${etat.ton}`}>{etat.mot}</span>
          {etat.suite ? <span className="petit doux">{etat.suite}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
