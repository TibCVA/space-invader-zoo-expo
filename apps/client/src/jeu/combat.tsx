/** L'écran de combat : viser, frapper, tirer, lancer un sort. Tout ce qui est chiffré vient du moteur. */
import { choisirAllure, pauseApres } from '../logique/rythme.js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import * as THREE from 'three';
import { ARTIFACTS, HEROES, provocation, replique } from '@auvergne/content';
import { HEX_COLS, HERO_DOWN_DAYS, HERO_RECALL_COST, SIEGE_WALL_COL, abilityTargets, activeAbilityOf, activeUnit, abilityOf, armyPower, boulderUses, canCastSpell, canUseAbility, casesPermises, cibleDeCatapulte, coutDuSort, creatureSpells, findUnit, fortificationAt, fortificationUid, heroOfSide, heroStats, hexDistance, hexEquals, hexKey, nomDOuvrage, parseFortificationUid, reachableHexes, refusDeFuir, regles, spellDef, spellPowerOf, spellTargets, unboundArtifacts, unitDef, unitHexes, unitLabel, zoneDePlacement, prixDeLaRancon, refusDeRancon } from '@auvergne/engine';
import type { CombatAction, CombatLogEntry, CombatState, CombatUnit, GameState, HexCoord, ResourceKey, SpellDef } from '@auvergne/engine';
import { centreHex } from '../combat/grille.js';
import type { Teinte } from '../combat/grille.js';
import { aRaconter, actionAttaque, actionDuMoteur, apercu, apercuMur, approches, blessureEnChemin, campDeLaLigne, campDuJoueur, effetsVisibles, enBref, essayer, freins, meilleureApproche, menaces, moteurJoue, mursPrenables, ordreDuRoundSuivant, peutTirer, refusDAttaque, tirEmpeche, viseeDuSort, type Apercu, type Approche, type Blessure, type Camp, type Essai } from '../logique/combat.js';
import { capacite } from '../logique/mots.js';
import { effetsSort } from '../logique/effets.js';
import { difficulteDe, LIBELLES_DIFFICULTE, TONS_DIFFICULTE } from '../screens/estimation.js';
import { nombre, pluriel } from '../screens/format.js';
import { PUBLIQUE } from '../edition/index.js';
import { QuitterLeSiege } from '../edition/quitter.js';
import { navigate, route } from '../router.js';
import { repondreAuxRemparts } from '../online/partie.js';
import { duel, enPersonne, patience } from '../state/duel.js';
import { getState, poserNotice, useApp } from '../state/store.js';
import { Bouton, bulle, couleurDe, Cout, Creature, Fanion, Fenetre, fenetreOuverte, FicheCreature, Icon, Icone, Portrait, sonner, style } from '../ui/bases.js';
import { livreeDe } from '../ui/blason.js';
import { utiliser } from '../ui/magasin.js';
import { Piece } from './eclat.js';
import { ConseilDeBataille } from './guide.js';
import { nomNu } from './nouvelles.js';
import { regie, type Bilan } from './regie.js';
import { AuxRemparts, SaDefense, useReste } from './remparts.js';

type Mode = { m: 'normal' } | { m: 'sort'; sort: SpellDef } | { m: 'capacite'; murs: boolean } | { m: 'pointer' };
interface Visee {
  u: string;
  approche: Approche | null;
  x: number;
  y: number;
  /** la porte, le mur ou la tour qu'on va frapper : `u` est alors vide */
  mur?: HexCoord;
}
/** Un sort ou un pouvoir qu'on s'apprête à lancer : ce qu'on en verra, avant que rien ne parte. */
interface Projet {
  clef: string;
  action: CombatAction;
  e: Essai;
  /** les cases qu'il prend, et la hauteur de l'écran où l'on vise */
  cases: readonly number[];
  y: number;
}
let doigt = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => (doigt = e.pointerType !== 'mouse'), { capture: true });

const DES_LE_DEUXIEME = 'À partir du deuxième round. Le premier, c’est vous qui le menez.';
const NOMS_ANGLES = { face: 'De face', flanc: 'De flanc', dos: 'Dans le dos' } as const;

export function EcranCombat(): ReactElement | null {
  const c = utiliser(regie().etat, (e) => e.combat);
  const lieu = utiliser(regie().etat, (e) => e.lieu);
  const occupe = utiliser(regie().etat, (e) => e.occupe);
  const bilan = utiliser(regie().etat, (e) => e.bilan);
  const arene = utiliser(regie().etat, (e) => e.arene);
  if (lieu !== 'combat' || !c) return null;
  /* un autre champ, un autre écran : les gestes se branchent sur la scène qu'on a sous les yeux */
  return <Bataille key={arene} c={c} occupe={occupe} fini={Boolean(bilan) || c.finished} />;
}

function Bataille({ c, occupe, fini }: { c: CombatState; occupe: boolean; fini: boolean }): ReactElement {
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer)!;
  const camp = campDuJoueur(c, moi);
  const [mode, setMode] = useState<Mode>({ m: 'normal' });
  const [visee, viser] = useState<Visee | null>(null);
  const [vers, setVers] = useState<HexCoord | null>(null);
  const [projet, projeter] = useState<Projet | null>(null);
  /** la case où l'on n'ira qu'au second toucher : elle se cache sous le nombre d'un ami, ou son chemin blesse */
  const [pas_, hesiter] = useState<HexCoord | null>(null);
  const [danger, setDanger] = useState(false);
  const [livre, setLivre] = useState(false);
  const [auto, setAuto] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const [rapide, setRapide] = useState(regie().vitesse > 1);
  const [rendre, setRendre] = useState(false);
  const [recit, setRecit] = useState(false);
  /** « Finir » touché pendant qu'une troupe bouge : on finit dès qu'elle a fini */
  const [hate, setHate] = useState(false);
  const coup = utiliser(regie().etat, (e) => e.coup);
  /** la troupe qu'on est en train de ranger, et où elle peut aller */
  const [tenue, tenir] = useState<{ u: string; cases: readonly HexCoord[] } | null>(null);
  /** la troupe dont on a déjà lancé le sort : il lui reste son tour */
  const [enchantee, enchanter] = useState<string | null>(null);

  /* en ligne, un cousin peut mener le camp d'en face ; et l'attaqué ne mène que le sien, s'il a pris le commandement */
  const d = utiliser(duel, (x) => (x.d?.combat === c.id ? x.d : null));
  const enGarde = useApp((s) => s.enLigne !== null) && camp === 1;
  const tenu = enPersonne(d);
  const commande = !enGarde || tenu;

  const u = activeUnit(c);
  const machine = moteurJoue(c, camp);
  /* avant le premier coup, chacun range ses troupes : aucune n'a encore la main */
  const range = c.placement !== undefined && camp !== null && !fini && !occupe && (enGarde ? d?.etat === 'range' : !auto);
  const aMoi = !occupe && !fini && !machine && !auto && !c.placement && commande && u !== null && u.side === camp;
  /* l'attaquant laisse au cousin d'en face le temps de ranger, puis de jouer */
  const lui = !enGarde && d && (c.placement ? d.etat === 'range' : machine && d.etat === 'tient') ? d : null;
  const reste = useReste(lui);
  /* et moi qui défends, je vois filer le mien */
  const monReste = useReste(enGarde && (range || aMoi) ? d : null);
  const portee = useMemo(() => (u && aMoi ? new Map(reachableHexes(c, u).map((h) => [hexKey(h), h])) : new Map<number, HexCoord>()), [c, u, aMoi]);
  /** ce que la pile en jeu peut frapper, et comment */
  const cibles = useMemo(() => {
    const m = new Map<string, { tir: boolean; l: Approche[] }>();
    if (u && aMoi) for (const e of c.units) if (e.alive && e.side !== u.side) {
      const tir = peutTirer(c, u, e);
      const l = approches(c, u, e);
      if (tir || l.length) m.set(e.uid, { tir, l });
    }
    return m;
  }, [c, u, aMoi]);
  /** la porte, les murs et les tours qu'elle peut frapper, et d'où */
  const murs = useMemo(() => (u && aMoi ? mursPrenables(c, u) : new Map<number, HexCoord>()), [c, u, aMoi]);
  const peril = useMemo(() => (danger && camp !== null ? menaces(c, camp) : null), [danger, c, camp]);
  const visables = useMemo(() => (mode.m === 'sort' && camp !== null ? new Set(c.units.filter((x) => x.alive && spellTargets(c, mode.sort, camp, x.uid).length).map((x) => x.uid)) : new Set<string>()), [mode, c, camp]);

  /** les troupes que le pouvoir de la pile en jeu peut viser : l'ennemi pour un rocher, les siens pour un sort qui aide */
  const touchables = useMemo(() => new Set(mode.m === 'capacite' && u ? abilityTargets(c, u).map((x) => x.uid) : []), [mode, c, u]);

  const sortilege = u ? activeAbilityOf(u)?.kind === 'caster' : false;

  const zone = useMemo(() => new Set(range ? zoneDePlacement(c, camp).map(hexKey) : []), [range, c, camp]);
  const mire = c.catapulte ? cibleDeCatapulte(c) : null;

  /** On change d'outil : ce qu'on tenait en joue avec le précédent ne vaut plus rien. */
  const passerA = useCallback((m: Mode): void => {
    viser(null);
    setVers(null);
    projeter(null);
    hesiter(null);
    setMode(m);
  }, []);
  /* remise à zéro à chaque changement de main */
  useEffect(() => {
    passerA({ m: 'normal' });
    tenir(null);
  }, [c, occupe, passerA]);

  const agir = useCallback((a: CombatAction): void => {
    passerA({ m: 'normal' });
    if (a.kind === 'cast') {
      const x = getState().game?.combat;
      enchanter(x ? (activeUnit(x)?.uid ?? null) : null);
    } else enchanter(null);
    void regie().agir(a);
  }, [passerA]);

  /** Le signal du départ, ou « mes troupes sont en place » quand c'est à l'autre de le donner. */
  const lancer = (): void => {
    if (enGarde) void repondreAuxRemparts('pret');
    else if (lui && patience(lui) > 0) poserNotice(`${lui.autre} range encore ses troupes.`);
    else agir({ kind: 'start' });
  };

  /* l'adversaire, ou le mode automatique */
  useEffect(() => {
    if (occupe || fini || (!machine && !auto) || (enGarde && (machine || !commande || c.placement))) return;
    const t = setTimeout(() => {
      const jeu = getState().game;
      const a = jeu && actionDuMoteur(jeu);
      const pile = u?.uid;
      /* Un ordre refusé (flottement, cible perdue) ne doit jamais figer la bataille : la pile se garde. */
      if (a) void regie().agir(a).then((ok) => (ok || !pile ? undefined : regie().agir({ kind: 'defend', unit: pile })));
    }, Math.max(lui ? patience(lui) : 0, auto && !machine ? 260 : (pauseApres(c.log.slice(-2).some((e) => Number(e.detail?.['pertes'] ?? 0) > 0)) * 1000) / regie().vitesse));
    return () => clearTimeout(t);
  }, [c, u, occupe, fini, machine, auto, enGarde, commande, lui]);

  useEffect(() => {
    if (!hate || occupe) return;
    setHate(false);
    if (!fini) regie().deleguer();
  }, [hate, occupe, fini]);

  /* la main me revient après l'autre camp : on dit à laquelle de mes troupes */
  const aQui = aMoi && u ? `${c.round}:${u.uid}:${u.hasWaited ? 1 : 0}` : null;
  const [appel, appeler] = useState<{ clef: string; texte: string } | null>(null);
  const ecoute = useRef(false);
  /* à part : quand l'autre camp prend la main, `aQui` est déjà nul et ne bouge pas */
  useEffect(() => {
    if (machine) ecoute.current = true;
  }, [machine]);
  useEffect(() => {
    if (!aQui) return appeler(null);
    if (ecoute.current) appeler({ clef: aQui, texte: unitLabel(u!) });
    ecoute.current = false;
  }, [aQui]);

  /* couleurs du sol */
  useEffect(() => {
    const s = regie().combat;
    if (!s) return;
    const cible = visee ? findUnit(c, visee.u) : null;
    const de = visee?.approche && visee.approche.cout > 0 ? hexKey(visee.approche.at) : -1;
    const fv = vers ? hexKey(vers) : -1;
    /* une grande bête tient deux cases : on les colore toutes les deux */
    const occ = new Map(c.units.filter((x) => x.alive).flatMap((x) => unitHexes(x).map((h) => [hexKey(h), x] as const)));
    const surSesCases = (h: HexCoord | null | undefined): Set<number> => new Set(h && u ? unitHexes({ ...u, at: h }).map(hexKey) : []);
    const pose = surSesCases(de < 0 ? null : visee?.approche?.at);
    const pas = surSesCases(vers && portee.has(fv) ? vers : null);
    const ouvrage = visee?.mur ? hexKey(visee.mur) : -1;
    /* l'ennemi en joue : les autres côtés par où le prendre se montrent */
    const cotes = new Set(visee?.approche && cible ? cibles.get(cible.uid)?.l.map((x) => hexKey(x.at)) : []);
    const doute = surSesCases(pas_);
    const touches = new Set(projet?.e.touches.map((x) => x.uid));
    const rangee = new Set(projet?.cases);
    s.monCamp = camp;
    s.prenables(mode.m === 'normal' ? new Set(murs.keys()) : mode.m === 'capacite' && mode.murs ? new Set(c.obstacles.filter((o) => (o.state ?? 2) < 2 && o.hpMax).map((o) => hexKey(o.at))) : new Set());
    s.marquerCibles(mode.m === 'sort' ? visables : mode.m === 'capacite' ? touchables : mode.m === 'normal' ? new Set(cibles.keys()) : new Set(), mode.m === 'sort' || (mode.m === 'capacite' && !mode.murs && sortilege) ? 'sort' : 'coup');
    const permises = new Set(tenue?.cases.map(hexKey));
    s.pointer(mode.m === 'pointer');
    s.peindre((k, h): Teinte => {
      const la = occ.get(k);
      if (mode.m === 'pointer') return (fortificationAt(c, h)?.state ?? 2) < 2 ? (mire && hexKey(mire) === k ? 'visee' : 'cible') : 'rien';
      if (range) {
        if (la?.uid === tenue?.u && tenue) return 'actif';
        if (tenue && !permises.has(k)) return 'rien';
        if (tenue && k === fv) return 'approche';
        return zone.has(k) ? 'rang' : peril?.has(k) ? 'menace' : 'rien';
      }
      if ((cible && la?.uid === cible.uid) || k === ouvrage || (la && touches.has(la.uid))) return 'visee';
      if (pose.has(k) || doute.has(k)) return 'approche';
      if (rangee.has(k)) return 'sort';
      if (mode.m === 'sort') return la && visables.has(la.uid) ? 'sort' : 'rien';
      if (la && la.uid === u?.uid && !fini && !occupe) return 'actif';
      if (mode.m === 'capacite') return la && touchables.has(la.uid) ? (la.side === u?.side ? 'sort' : 'cible') : mode.murs && (fortificationAt(c, h)?.state ?? 2) < 2 ? 'cible' : 'rien';
      if (la && cibles.has(la.uid)) return 'cible';
      if (pas.has(k) || cotes.has(k)) return 'chemin';
      if (portee.has(k)) return peril?.has(k) ? 'risque' : 'portee';
      return peril?.has(k) ? 'menace' : 'rien';
    });
    const sv = visee?.u ?? (vers ? (occ.get(hexKey(vers))?.uid ?? null) : null);
    s.designer(fini ? null : c.placement ? (tenue?.u ?? null) : (u?.uid ?? null), sv, sv ? findUnit(c, sv)?.side !== camp : false);
  }, [c, u, portee, cibles, murs, visee, vers, mode, visables, touchables, peril, camp, fini, occupe, range, tenue, zone, mire, projet, pas_, sortilege]);

  /* ranger ses troupes : la scène les fait suivre la main */
  useEffect(() => {
    const s = regie().combat;
    if (!s || !range) return;
    const miennes = (uid: string): readonly HexCoord[] | null => {
      const q = findUnit(c, uid);
      return q && q.side === camp ? casesPermises(c, q) : null;
    };
    s.rangement = {
      cases: miennes,
      survol: (uid, h) => {
        tenir((t) => (t?.u === uid ? t : { u: uid, cases: miennes(uid) ?? [] }));
        setVers(h);
      },
      poser: (uid, h) => {
        tenir(null);
        setVers(null);
        if (!h) return;
        sonner('pas');
        agir({ kind: 'place', unit: uid, to: h });
      },
    };
    return () => {
      s.rangement = null;
    };
  }, [range, c, camp, agir]);

  /* gestes */
  const etat = useRef({ c, u, aMoi, mode, cibles, murs, portee, visee, camp, visables, touchables, range, tenue, lancer, projet, pas: pas_ });
  etat.current = { c, u, aMoi, mode, cibles, murs, portee, visee, camp, visables, touchables, range, tenue, lancer, projet, pas: pas_ };
  useEffect(() => {
    const s = regie().combat;
    if (!s) return;
    const choisir = (l: readonly Approche[], au: THREE.Vector3 | null): Approche | null => {
      if (!l.length) return null;
      if (doigt || !au) return meilleureApproche(l);
      let m: Approche | null = null;
      let d = Infinity;
      for (const a of l) {
        const q = centreHex(a.at);
        const x = Math.hypot(q.x - au.x, q.z - au.z);
        if (x < d) [m, d] = [a, x];
      }
      return m;
    };
    const mettreEnJoue = (uid: string, au: THREE.Vector3 | null, x: number, y: number): Visee | null => {
      const q = etat.current.cibles.get(uid);
      if (!q) return null;
      return { u: uid, approche: q.tir ? null : choisir(q.l, au), x, y };
    };
    const viserLeMur = (o: HexCoord, x: number, y: number): Visee | null => {
      const de = etat.current.murs.get(hexKey(o));
      const q = etat.current.u;
      return de && q ? { u: '', mur: o, approche: { at: de, cout: hexDistance(q.at, de), angle: 'face' }, x, y } : null;
    };
    /* une aile ou une corne qui dépasse désigne sa troupe, sauf là où l'on peut marcher */
    const dessous = (h: HexCoord | null, u: string | null): string | null => u ?? (s.frole && !(etat.current.mode.m === 'normal' && h && etat.current.portee.has(hexKey(h)) && !(etat.current.u && hexEquals(h, etat.current.u.at))) ? s.frole : null);
    /* la case où l'on peut aller l'emporte sur la pierre qui la cache : pour l'assiégé toujours, pour l'assaillant derrière le mur */
    const verte = (h: HexCoord | null, uid: string | null): boolean => {
      const { u: q, portee: l } = etat.current;
      return Boolean(!uid && q && h && l.has(hexKey(h)) && (q.side === 1 || h.col >= SIEGE_WALL_COL));
    };
    /* l'assiégé ne vise jamais ses murs : derrière eux, c'est la troupe de la case qu'il désigne */
    const abrite = (h: HexCoord | null, mur: HexCoord | null): string | null => (h && mur && etat.current.u?.side === 1 ? (etat.current.c.units.find((q) => q.alive && unitHexes(q).some((k) => hexKey(k) === hexKey(h)))?.uid ?? null) : null);
    let su: { c: CombatState; mode: Mode; clef: string; dit: Projet | string } | null = null;
    /** Ce que ferait le sort ou le pouvoir en main, là où l'on vise. Une phrase : c'est qu'il ne prend pas ici. */
    const preparer = (h: HexCoord | null, uid: string | null, mur: HexCoord | null, y: number): Projet | string => {
      const e = etat.current;
      const jeu = getState().game;
      if (!jeu?.combat || !e.u || e.camp === null) return '';
      let but: { clef: string; action: CombatAction; cases?: number[] };
      if (e.mode.m === 'sort') {
        const { sort } = e.mode;
        if (sort.target === 'hex' || sort.target === 'line') {
          if (!h) return 'Visez une case du champ.';
          const au = viseeDuSort(sort, e.camp, h);
          but = { clef: sort.target === 'line' ? `rangee${h.row}` : `case${hexKey(h)}`, action: { kind: 'cast', spell: sort.id, target: au }, cases: sort.target === 'line' ? Array.from({ length: HEX_COLS }, (_, col) => hexKey({ col, row: h.row })) : undefined };
        } else if (uid && e.visables.has(uid)) but = { clef: uid, action: { kind: 'cast', spell: sort.id, target: uid } };
        else return 'Ce sort ne prend pas ici. Visez une troupe marquée d’une étoile.';
      } else if (e.mode.m === 'capacite') {
        const f = mur ?? (h && (fortificationAt(e.c, h)?.state ?? 2) < 2 ? h : null);
        if (uid && e.touchables.has(uid)) but = { clef: uid, action: { kind: 'ability', unit: e.u.uid, target: uid } };
        else if (f && e.mode.murs) but = { clef: fortificationUid(f), action: { kind: 'ability', unit: e.u.uid, target: fortificationUid(f) }, cases: [hexKey(f)] };
        else return f && e.u.side === 1 ? 'Ce sont vos murs : ils vous protègent.' : 'Pas ici. Visez une troupe marquée.';
      } else return '';
      if (e.projet?.clef === but.clef) return e.projet;
      /* l'essai recopie toute la partie : on ne le refait pas à chaque frémissement de la souris, refus compris */
      if (su?.c === e.c && su.mode === e.mode && su.clef === but.clef) return su.dit;
      const essai = essayer(jeu, but.action);
      const dit = essai.refus
        ? essai.refus
        : but.clef.startsWith('rangee') && !essai.touches.length
          ? 'Personne sur cette rangée. Visez-en une où se tient l’ennemi.'
          : but.clef.startsWith('case') && !essai.touches.length && !essai.cases.length
            ? 'Le sort serait perdu : pas une case de libre ici.'
            : { ...but, e: essai, cases: but.cases ?? essai.cases, y };
      su = { c: e.c, mode: e.mode, clef: but.clef, dit };
      return dit;
    };
    s.evenements.survol = (h, vu, au, x, y, mur) => {
      const e = etat.current;
      const uid = dessous(h, vu) ?? abrite(h, mur);
      setVers((v) => (v && h && v.col === h.col && v.row === h.row ? v : h));
      if (e.aMoi && (e.mode.m === 'sort' || e.mode.m === 'capacite')) {
        const p = preparer(h, uid, mur, y);
        return projeter(typeof p === 'string' ? null : p);
      }
      if (!e.aMoi || e.mode.m !== 'normal') return viser(null);
      if (!uid || !e.cibles.has(uid)) return viser(mur && !verte(h, uid) ? viserLeMur(mur, x, y) : null);
      viser(mettreEnJoue(uid, au, x, y));
    };
    s.evenements.clic = (h, vu, au, bouton, x, y, mur) => {
      const e = etat.current;
      const uid = dessous(h, vu) ?? abrite(h, mur);
      if (bouton === 2) {
        /* le doigt qui vise un sort prend son temps : c'est un toucher comme un autre, pas un clic droit */
        if (e.mode.m !== 'normal' && doigt) return false;
        if (e.mode.m !== 'normal') passerA({ m: 'normal' });
        else if (e.tenue) tenir(null);
        else setFiche(vu ?? s.frole ?? uid);
        return;
      }
      if (e.mode.m === 'pointer') {
        const f = s.ouvrageSous(x, y);
        if (!f) return poserNotice('Visez un mur, une tour ou la porte.');
        sonner('clic');
        agir({ kind: 'aim', target: fortificationUid(f) });
        poserNotice(`La catapulte visera ${nomDOuvrage(e.c, f)}.`);
        return;
      }
      if (e.range) {
        /* la case éclairée qu'on touche l'emporte sur l'aile du voisin qui la recouvre */
        const sur = e.tenue && h && e.tenue.cases.some((x) => hexKey(x) === hexKey(h)) ? vu : uid;
        const q = sur ? findUnit(e.c, sur) : null;
        const but = q && q.side === e.camp ? q.at : h;
        if (e.tenue && q?.uid === e.tenue.u) return tenir(null);
        if (e.tenue && but && e.tenue.cases.some((x) => x.col === but.col && x.row === but.row)) {
          sonner('pas');
          return agir({ kind: 'place', unit: e.tenue.u, to: but });
        }
        if (q && q.side === e.camp) {
          sonner('clic');
          return tenir({ u: q.uid, cases: casesPermises(e.c, q) });
        }
        if (q) return setFiche(q.uid);
        poserNotice(e.tenue ? 'Pas ici. Les cases éclairées sont les vôtres.' : 'Touchez d’abord une de vos troupes, puis la case où la poser.');
        return;
      }
      if (!e.aMoi || !e.u) return;
      if (e.mode.m === 'sort' || e.mode.m === 'capacite') {
        const p = preparer(h, uid, mur, y);
        if (typeof p === 'string') {
          projeter(null);
          return p ? poserNotice(p) : undefined;
        }
        /* au doigt, le premier toucher montre ce que ça donnera, le second lance */
        if (!doigt || e.projet?.clef === p.clef) return agir(p.action);
        sonner('clic');
        return projeter(p);
      }
      /* la porte, un mur, une tour : ce qu'on voit sous le doigt, à moins qu'une troupe à portée s'y dessine */
      const f = verte(h, uid) ? null : mur ?? (!uid && h && (fortificationAt(e.c, h)?.state ?? 2) < 2 ? h : null);
      if (f && !(uid && (e.cibles.has(uid) || findUnit(e.c, uid)?.side === e.u.side))) {
        if (e.u.side === 1) return poserNotice('Ce sont vos murs : ils vous protègent.');
        const v = viserLeMur(f, x, y);
        if (!v) return poserNotice(`Ouvrage hors d’atteinte ce tour-ci pour ${unitLabel(e.u)}. Les cercles montrent ceux à portée.`);
        hesiter(null);
        if (doigt && !(e.visee?.mur && hexKey(e.visee.mur) === hexKey(f))) {
          sonner('clic');
          viser(v);
          return;
        }
        return agir({ kind: 'attack', unit: e.u.uid, target: fortificationUid(f), from: v.approche!.at });
      }
      if (uid) {
        const q = findUnit(e.c, uid);
        if (!q) return;
        /* reculer d'un pas, sur sa propre croupe, reste possible */
        if (q.uid === e.u.uid && h && hexKey(h) !== hexKey(q.at) && e.portee.has(hexKey(h))) return marcher(h);
        /* au doigt, en pleine mêlée, on touche souvent un ami en visant derrière lui : pas de grande fiche pour si peu */
        if (q.side === e.u.side) return doigt ? poserNotice(`${unitLabel(q)}, des vôtres. Doigt posé dessus : la fiche.`) : setFiche(uid);
        const v = doigt && e.visee?.u === uid ? e.visee : mettreEnJoue(uid, au, x, y);
        if (!v) return poserNotice(`${refusDAttaque(e.c, e.u, q)}${doigt ? ' Doigt posé dessus : la fiche.' : ''}`);
        hesiter(null);
        if (doigt && e.visee?.u !== uid) {
          sonner('clic');
          viser(v);
          return;
        }
        return agir(actionAttaque(e.u, q, v.approche));
      }
      /* Au doigt, une cible en joue : toucher une case voisine choisit de quel côté on frappe. Ailleurs, on baisse l'arme, sans partir en promenade. */
      if (doigt && e.visee) {
        const { visee: v, u: q } = e;
        const l = h && v.approche ? (e.cibles.get(v.u)?.l ?? []) : [];
        const cote = l.find((x) => hexKey(x.at) === hexKey(h!)) ?? l.find((x) => unitHexes({ ...q, at: x.at }).some((k) => hexKey(k) === hexKey(h!)));
        sonner('clic');
        return viser(cote ? { ...v, approche: cote } : null);
      }
      if (h && e.portee.has(hexKey(h))) marcher(h);
      else {
        viser(null);
        hesiter(null);
      }
    };
    /* un seul toucher suffit pour marcher, sauf si la case se cache sous un nombre ou si le chemin blesse */
    const marcher = (h: HexCoord): void => {
      const e = etat.current;
      if (!e.u) return;
      if (doigt && !(e.pas && hexKey(e.pas) === hexKey(h)) && (s.surNombre || blessureEnChemin(e.c, e.u, h))) {
        sonner('clic');
        return hesiter(h);
      }
      agir({ kind: 'move', unit: e.u.uid, to: h });
    };
    return () => {
      s.evenements.clic = undefined;
      s.evenements.survol = undefined;
    };
  }, [agir, passerA]);

  /* clavier */
  useEffect(() => {
    const t = (e: KeyboardEvent): void => {
      /* une touche gardée enfoncée n'est pas un ordre de plus */
      if (e.repeat && e.key === ' ') e.preventDefault();
      if (fenetreOuverte() || e.ctrlKey || e.metaKey || e.repeat) return;
      const { u: q, aMoi: ok, camp: k, range: avant } = etat.current;
      const x = e.key.toLowerCase();
      if (x === 'escape') {
        passerA({ m: 'normal' });
        tenir(null);
      } else if (avant && x === 'enter') etat.current.lancer();
      else if (x === 'v') setDanger((v) => !v);
      else if (x === 'a') setAuto((v) => !v);
      else if (ok && q && (x === 'd' || x === ' ')) {
        e.preventDefault();
        agir({ kind: 'defend', unit: q.uid });
      } else if (ok && q && (x === 'w' || x === 'p') && !q.hasWaited) agir({ kind: 'wait', unit: q.uid });
      else if (ok && x === 'g' && k !== null) setLivre(true);
    };
    addEventListener('keydown', t);
    return () => removeEventListener('keydown', t);
  }, [agir, passerA]);

  const cap = u ? activeAbilityOf(u) : null;
  const capOk = u && cap ? canUseAbility(c, u) : null;
  const sortDeTroupe = cap?.kind === 'caster' ? spellDef(cap.spell, c) : null;
  const vise = cap?.kind === 'boulder' || cap?.kind === 'caster';
  const monHeros = g && camp !== null ? heroOfSide(g, c, camp) : null;
  const dejaLance = c.spellCastThisRound[moi] === true;
  const gratuit = regles(c).sortGratuit;
  /* le livre brille quand un sort ne coûte rien et peut partir : ni vide, ni faute de mana */
  const pret = gratuit && aMoi && camp !== null && monHeros !== null && monHeros.spells.some((x) => canCastSpell(g!, c, camp, x).ok);
  const cible = visee ? findUnit(c, visee.u) : null;
  const ap = u && cible && visee && mode.m === 'normal' ? apercu(c, u, cible, visee.approche) : null;
  const pique = u && (ap || (visee?.mur && mode.m === 'normal')) && visee?.approche && visee.approche.cout > 0 ? blessureEnChemin(c, u, visee.approche.at) : null;
  const ou = pas_ ?? (!doigt && mode.m === 'normal' && vers && portee.has(hexKey(vers)) && !visee ? vers : null);
  const epine = u && aMoi && ou ? blessureEnChemin(c, u, ou) : null;
  const memoire = useMemo(() => c.log.filter(aRaconter), [c]);
  const dernier = coup ?? memoire.at(-1) ?? null;
  const vu = fiche ? findUnit(c, fiche) : null;

  let consigne: string | null = null;
  /* rien d'utile à faire savoir : le récit du dernier coup prend la place */
  let molle = false;
  if (!fini && !occupe) {
    if (mode.m === 'pointer') consigne = `Touchez l’ouvrage à abattre. Les servants visent ${mire ? nomDOuvrage(c, mire) : 'ce qu’ils peuvent'}.`;
    else if (range) consigne = tenue ? 'Et maintenant, sa case. Une autre troupe ? Elles échangent leurs places.' : doigt ? 'Rangez vos troupes : glissez-les du doigt, ou touchez la troupe, puis la case.' : 'Rangez vos troupes : glissez-les, ou cliquez la troupe, puis la case.';
    else if (enGarde && !commande) consigne = null;
    else if (enGarde && c.placement) consigne = `Vos troupes sont en place. ${d?.autre ?? 'L’assaillant'} va donner le signal…`;
    else if (machine) {
      consigne = lui ? `${lui.autre} réfléchit…${reste > 0 && reste <= 30 ? ` Dans ${reste} s, ses capitaines s’en chargent.` : ''}` : `${enGarde && d ? d.autre : 'L’adversaire'} réfléchit…`;
      /* une machine répond tout de suite ; un cousin peut prendre son temps, et il faut savoir qu'on l'attend */
      molle = !lui && !(enGarde && d);
    } else if (auto) [consigne, molle] = ['Le capitaine s’en charge. Touchez « Auto » pour reprendre la main.', true];
    else if (mode.m === 'sort') consigne = mode.sort.target === 'hex' ? `${mode.sort.name} : choisissez une case.` : mode.sort.target === 'line' ? `${mode.sort.name} : choisissez une rangée.` : `${mode.sort.name} : touchez une troupe étoilée.`;
    else if (mode.m === 'capacite') consigne = mode.murs ? 'Le rocher : choisissez une troupe ennemie ou un pan de mur.' : sortDeTroupe ? `${sortDeTroupe.name} : touchez une troupe étoilée.` : 'Le rocher : choisissez une troupe ennemie.';
    else if (epine) consigne = `Le chemin passe par ${epine.par} : ${epine.pertes ? pluriel(epine.pertes, 'perte') : `${nombre(epine.degats)} dégâts`}.${pas_ ? ' Touchez encore pour y aller.' : ''}`;
    else if (pas_) consigne = 'Marcher ici ? Touchez encore la case.';
    else if (gratuit && u && enchantee === u.uid) consigne = `Le sort est parti, et ${unitLabel(u)} ${u.count > 1 ? 'ont' : 'a'} encore ${u.count > 1 ? 'leur' : 'son'} tour.`;
    else if (u && tirEmpeche(c, u)) consigne = `${unitLabel(u)} : un ennemi au contact, impossible de tirer. ${[...portee.values()].some((h) => !hexEquals(h, u.at)) ? 'Frappez, ou reculez.' : 'Frappez.'}`;
    else if (u && c.round === 1 && c.log.length < 4) consigne = Math.min(innerWidth, innerHeight) < 600 ? 'Case verte : marcher. Ennemi marqué d’une épée : frapper.' : `${unitLabel(u)} : une case verte pour marcher, un ennemi marqué d’une épée pour frapper.`;
  }

  const presse = monReste > 0 && monReste <= 25 ? `${range ? 'Le signal part' : 'Vos capitaines décident'} dans ${monReste} s.` : null;
  if (presse) consigne = presse;

  const ceder = <Icone nom="banniere" id="ceder" titre="Laisser faire les capitaines" mot="Capitaines" aide="Ils mènent vos troupes à votre place, et vous retournez à votre carte." inactif={occupe} onClick={() => regie().ceder()} />;
  const finir = (aide: string, tot = false): ReactElement => <Icone nom="vitesse" titre="Finir vite" mot="Finir" aide={tenu && d ? `${d.autre} défend en personne : pas de raccourci.` : aide} inactif={tenu || tot} presse={hate || undefined} onClick={() => setHate(true)} />;
  /* un inconnu découvre le jeu par ce siège : pendant qu'il range ses troupes, rien que le bouton qui commence ; les raccourcis arrivent au deuxième round */
  const debutant = PUBLIQUE && route().name === 'siege';
  /* à leur place dès le premier round, mais éteints : arrivés plus tard, ils se glissaient sous le doigt qui touchait « Défendre » */
  const tot = debutant && c.round < 2;
  const enJoue = Boolean(ap || (visee?.mur && mode.m === 'normal')) && !occupe;
  const geste = mode.m !== 'normal' || Boolean(tenue || pas_ || epine);

  return (
    <div className="hud combat">
      <Ordre c={c} actif={c.placement ? null : (u?.uid ?? null)} survoler={(x) => setVers(x ? (findUnit(c, x)?.at ?? null) : null)} montrer={setFiche} />
      <div className="outils outils-c">
        {debutant && c.placement ? null : <Icone nom="pas" titre={rapide ? 'Allure rapide' : 'Allure posée'} mot={rapide ? 'Rapide' : 'Posé'} aide="Change la vitesse des animations de combat." presse={rapide} onClick={() => { const v = rapide ? 1 : 2; regie().vitesse = v; choisirAllure(v); if (regie().combat) regie().combat!.vitesse = v; setRapide(!rapide); }} />}
        {debutant && c.placement ? null : <Icone nom="oeil" titre="Zone de danger" mot="Danger" touche="V" aide="Montre les cases que l’ennemi peut atteindre au corps à corps à son prochain tour : en orange, celles où vous pouvez aller quand même. Ses tireurs, eux, tirent plus loin." presse={danger} onClick={() => setDanger(!danger)} />}
        <Icone nom="banniere" titre="Fuir ou se rendre" mot="Retraite" aide="On vous dit d’abord ce que vous gardez, et ce que vous laissez." onClick={() => setRendre(true)} />
        {c.catapulte && camp === 0 && mire && !(debutant && c.placement) ? (
          <Icone nom="tour" id="viser" titre="Pointer la catapulte" mot="Viser" aide={c.catapulte.vise ? `Elle tire toute seule, une pierre par round. Elle vise ${nomDOuvrage(c, mire)}. Changez de cible quand vous voulez : cela ne prend le tour de personne.` : `Elle tire toute seule, une pierre par round, sur ${nomDOuvrage(c, mire)}. Il faut un capitaine qui connaît la Balistique pour choisir la cible.`} presse={mode.m === 'pointer'} inactif={!c.catapulte.vise || (!aMoi && !range)} onClick={() => passerA(mode.m === 'pointer' ? { m: 'normal' } : { m: 'pointer' })} />
        ) : null}
      </div>
      <Chef g={g} c={c} camp={0} />
      <Chef g={g} c={c} camp={1} />
      {appel && !visee && !enJoue && !presse ? <div key={appel.clef} className="a-vous" aria-hidden="true" onAnimationEnd={() => appeler(null)}>À vous : <b>{appel.texte}</b></div> : null}
      {/* le bas est pris par la prévision : l'heure qui passe s'écrit en haut */}
      {presse && (enJoue || projet) ? <div className="a-vous tenu" role="status">{presse}</div> : null}
      {enJoue || projet ? null : consigne && !(molle && dernier) ? <div className={geste ? 'consigne geste' : 'consigne'}>{consigne}</div> : dernier && !range && !fini ? <Fil c={c} e={dernier} camp={camp} ouvrir={() => setRecit(true)} /> : null}
      {range ? (
        <div className="tuile cmd rangement" role="toolbar" aria-label="Avant la bataille">
          {debutant ? null : enGarde ? ceder : <Icone nom="engrenage" titre="Combat automatique" mot="Auto" touche="A" aide="Votre capitaine joue à votre place. Vous pouvez reprendre la main à tout instant." onClick={() => setAuto(true)} />}
          <Bouton id={enGarde ? 'en-place' : 'au-combat'} genre="or" taille="grand" icone={enGarde ? 'bouclier' : 'epee'} inactif={reste > 0} onClick={lancer}>
            {enGarde ? <>En place&nbsp;!</> : reste > 0 ? `${lui?.autre} se range… ${reste} s` : <>Au combat&nbsp;!</>}
          </Bouton>
          {enGarde || debutant ? null : finir('Règle tout le combat d’un seul coup.')}
        </div>
      ) : enGarde && !commande ? (
        fini ? null : (
          <div className="tuile cmd releve" role="status">
            <span className="petit">Vos capitaines ont pris le relais.</span>
            <Bouton id="reprendre-commandement" genre="or" icone="epee" onClick={() => void regie().defendre()}>Reprendre le commandement</Bouton>
          </div>
        )
      ) : !fini && camp !== null && !(debutant && c.placement) ? (
        <div className="tuile cmd" role="toolbar" aria-label="Ordres">
          <span className={`sortilege${pret ? ' pret' : ''}`}>
            <Icone nom={mode.m === 'sort' ? 'fermer' : 'livre'} id="sort" titre={mode.m === 'sort' ? 'Ne pas lancer ce sort' : 'Lancer un sort'} mot={mode.m === 'sort' ? 'Annuler' : dejaLance ? 'Lancé' : 'Sort'} touche="G" presse={mode.m === 'sort' || undefined} point={monHeros && !dejaLance && mode.m !== 'sort' ? String(monHeros.mana) : null} aide={!monHeros ? 'Pas de héros, pas de magie.' : dejaLance ? 'Un seul sort par round. Le prochain au round suivant.' : `${monHeros.mana} points de mana. ${gratuit ? 'Un sort par round, en plus du tour de la troupe : elle joue ensuite.' : 'Un sort par round, et il prend le tour de la troupe.'}`} inactif={!aMoi || !monHeros || dejaLance} onClick={() => (mode.m === 'sort' ? passerA({ m: 'normal' }) : setLivre(true))} />
          </span>
          {cap && u ? (
            <Icone nom={cap.kind === 'boulder' ? 'mine' : cap.kind === 'cleanse' ? 'goutte' : cap.kind === 'caster' ? 'livre' : 'etoile'} titre={capacite(cap).nom} mot={mode.m === 'capacite' ? 'Annuler' : cap.kind === 'boulder' ? 'Rocher' : 'Pouvoir'} aide={capOk?.ok ? capacite(cap).texte : capOk?.reason} inactif={!aMoi || !capOk?.ok} presse={mode.m === 'capacite'} point={cap.kind === 'boulder' ? boulderUses(u) : cap.kind === 'caster' ? creatureSpells(u) : null} onClick={() => (vise ? passerA(mode.m === 'capacite' ? { m: 'normal' } : { m: 'capacite', murs: cap.kind === 'boulder' && Boolean(c.siege) && u.side === 0 }) : agir({ kind: 'ability', unit: u.uid }))} />
          ) : null}
          <Icone nom="sablier" titre="Attendre" mot="Attendre" touche="P" aide="La troupe rejouera à la fin du round." inactif={!aMoi || !u || u.hasWaited} onClick={() => u && agir({ kind: 'wait', unit: u.uid })} />
          <Icone nom="bouclier" titre="Se défendre" mot="Défendre" touche="D" aide="La troupe tient sa place et encaisse mieux jusqu’à son prochain tour." inactif={!aMoi} onClick={() => u && agir({ kind: 'defend', unit: u.uid })} />
          <Icone nom="engrenage" titre="Combat automatique" mot="Auto" touche="A" aide={tot ? DES_LE_DEUXIEME : 'Votre capitaine joue à votre place. Vous pouvez reprendre la main à tout instant.'} inactif={tot} presse={auto} onClick={() => setAuto(!auto)} />
          {enGarde ? ceder : finir(tot ? DES_LE_DEUXIEME : 'Règle le reste du combat d’un seul coup.', tot)}
        </div>
      ) : null}
      {enJoue && visee?.mur && g && u ? <CadranMur c={c} mur={visee.mur} coup={apercuMur(g, c, u, visee.approche?.at)} pique={pique} y={visee.y} doigt={doigt} /> : null}
      {enJoue && ap && visee ? <Cadran a={ap} effectif={cible?.count ?? 0} pique={pique} y={visee.y} doigt={doigt} aide={c.round <= 1} /> : null}
      {projet && !occupe && (mode.m === 'sort' || mode.m === 'capacite') ? <CadranSort c={c} p={projet} nom={mode.m === 'sort' ? mode.sort.name : (sortDeTroupe?.name ?? 'Le rocher')} camp={camp ?? 0} doigt={doigt} /> : null}
      {livre && g && camp !== null && monHeros ? <Sorts g={g} c={c} camp={camp} fermer={() => setLivre(false)} prendre={(s) => { setLivre(false); if (/^all_|battlefield/.test(s.target)) agir({ kind: 'cast', spell: s.id }); else passerA({ m: 'sort', sort: s }); }} /> : null}
      {recit ? <Recit c={c} l={memoire} camp={camp} fermer={() => setRecit(false)} /> : null}
      {vu ? <FichePile u={vu} fermer={() => setFiche(null)} /> : null}
      {rendre && debutant ? <QuitterLeSiege fermer={() => setRendre(false)} /> : rendre && g && camp !== null ? <Retraite g={g} c={c} camp={camp} fermer={() => setRendre(false)} attente={range ? 'Lancez d’abord la bataille.' : aMoi ? null : 'Attendez le tour d’une de vos troupes.'} partir={(kind) => { setRendre(false); agir({ kind }); }} /> : null}
    </div>
  );
}

/** Deux façons de quitter le champ. Chacune dit en une phrase ce qu'on garde et ce qu'on perd, avant de laisser dire oui. */
function Retraite({ g, c, camp, fermer, attente, partir }: { g: GameState; c: CombatState; camp: Camp; fermer: () => void; attente: string | null; partir: (k: 'flee' | 'surrender' | 'ransom') => void }): ReactElement {
  const h = heroOfSide(g, c, camp);
  const nom = HEROES[h?.def ?? '']?.name ?? 'Votre capitaine';
  const troupes = c.units.filter((x) => x.side === camp && x.alive && x.slot >= 0);
  const tresors = h ? unboundArtifacts(h) : [];
  const cite = camp === 1 && c.defender.town ? g.towns[c.defender.town]?.name : null;
  const preneur = heroOfSide(g, c, camp === 0 ? 1 : 0);
  const refus = refusDeFuir(g, c, camp) ?? attente;
  /* les parties neuves : contre un capitaine, l'armée se rachète ; tout laisser n'a plus de sens */
  const prix = regles(c).ranconBp && preneur && refusDeFuir(g, c, camp) === null ? prixDeLaRancon(c, camp) : 0;
  const refusRancon = prix ? (refusDeRancon(g, c, camp) ?? attente) : null;
  const sesTresors = tresors.length > 1 ? `ses ${tresors.length} trésors` : tresors.length ? 'son trésor' : null;
  return (
    <Fenetre titre="Quitter le champ ?" onFermer={fermer} large={620} pied={<>{route().name === 'siege' ? <Bouton id="quitter-siege" onClick={() => navigate({ name: 'accueil' })}>Revenir à l’accueil</Bouton> : null}<Bouton id="tenir-bon" genre="or" onClick={fermer}>Tenir bon</Bouton></>}>
      <h4 className="laisse">{prix ? 'Ces troupes tiennent encore debout' : 'Dans les deux cas, vous laissez ces troupes'}</h4>
      <div className="rangee-laissee">
        {troupes.map((x) => <Creature key={x.uid} pile={{ creature: x.creature, count: x.count }} />)}
      </div>
      <div className="retraite">
        <section className="tuile">
          <h4><Icon name="pas" size={26} /> Fuir</h4>
          <p>{nom} file avec {sesTresors ?? 'ses bottes'}, et laisse l’armée derrière.</p>
          <Bouton id="fuir" onClick={() => partir('flee')} inactif={refus ?? false}>Prendre la fuite</Bouton>
          {refus ? <p className="petit ton-rouge">{refus}</p> : null}
        </section>
        {prix ? (
        <section className="tuile">
          <h4><Icon name="ecus" size={26} /> Payer la rançon</h4>
          <p>{nom} repart avec {sesTresors ? `${sesTresors} et ` : ''}ces troupes. {HEROES[preneur?.def ?? '']?.name} recompte les <b className="ton-or">{nombre(prix)} écus</b>, deux fois.</p>
          <Bouton id="rancon" genre="or" onClick={() => partir('ransom')} inactif={refusRancon ?? false}>Payer {nombre(prix)} écus</Bouton>
          {refusRancon ? <p className="petit ton-rouge">{refusRancon}</p> : null}
        </section>
        ) : (
        <section className="tuile">
          <h4><Icon name="banniere" size={26} /> Se rendre</h4>
          <p>
            {sesTresors ? `L’armée et ${sesTresors} restent sur le champ${preneur ? ` : ${HEROES[preneur.def]?.name} les ramasse` : ''}.` : 'L’armée reste sur le champ, et on ne vous rendra rien.'}
            {h?.artifacts.relique ? ' La relique, elle, ne vous quitte pas.' : ''}
            {cite ? <b className="ton-rouge"> La cité de {cite} change de maître.</b> : null}
          </p>
          <Bouton id="ceder" genre="rouge" onClick={() => partir('surrender')} inactif={attente ?? false}>Tout laisser</Bouton>
          {attente ? <p className="petit ton-rouge">{attente}</p> : null}
        </section>
        )}
      </div>
      {tresors.length ? (
        <div className="tuile gains">
          {tresors.map((a, i) => <span key={i} {...bulle(<><strong>{ARTIFACTS[a]?.name}</strong><div className="conte petit">{ARTIFACTS[a]?.lore}</div></>)}><Icon name={ARTIFACTS[a]?.icon ?? 'etoile'} size={30} /> {ARTIFACTS[a]?.name}</span>)}
        </div>
      ) : null}
      {h && route().name !== 'siege' ? <p className="petit doux">Ensuite, {nom} rentre à pied : {HERO_DOWN_DAYS} jours de marche, ou tout de suite si vous payez la calèche ({nombre(HERO_RECALL_COST)} écus).</p> : null}
    </Fenetre>
  );
}

/* ───────────────── Ordre de passage ───────────────── */

/** ce que montre la frise : au téléphone, le reste se fait glisser */
const TETES = 12;

function Ordre({ c, actif, survoler, montrer }: { c: CombatState; actif: string | null; survoler: (u: string | null) => void; montrer: (u: string) => void }): ReactElement {
  const suite = c.order.slice(c.activeIndex).map((x) => findUnit(c, x)).filter((x): x is CombatUnit => Boolean(x?.alive));
  const apres = useMemo(() => ordreDuRoundSuivant(c), [c]);
  const maison = (x: CombatUnit): string | null => (x.side === 0 ? c.attacker : c.defender).player;
  return (
    <div className="tuile ordre" aria-label="Ordre de passage">
      <div className="round" key={c.round} title={`Round ${Math.max(1, c.round)}`}>
        <span>Round</span>
        {Math.max(1, c.round)}
      </div>
      {suite.slice(0, TETES).map((x) => (
        <Tete key={x.uid} u={x} maison={maison(x)} tete={x.uid === actif} marque={x.hasWaited ? 'sablier' : null} survoler={survoler} montrer={montrer} />
      ))}
      {suite.length < TETES ? (
        <>
          <div className="round doux" title={`Round ${c.round + 1}`}>
            <span>puis</span>
            {c.round + 1}
          </div>
          {apres.slice(0, TETES - suite.length).map((x) => (
            <Tete key={`s${x.uid}`} u={x} maison={maison(x)} tete={false} marque={x.defending ? 'bouclier' : null} survoler={survoler} montrer={montrer} />
          ))}
        </>
      ) : null}
    </div>
  );
}
function Tete({ u, maison, tete, marque, survoler, montrer }: { u: CombatUnit; maison: string | null; tete: boolean; /** elle a attendu, ou elle tient sa garde */ marque: 'sablier' | 'bouclier' | null; survoler: (u: string | null) => void; montrer: (u: string) => void }): ReactElement {
  return (
    <span className="tete-o" style={style(livreeDe(maison))} onPointerEnter={() => survoler(u.uid)} onPointerLeave={() => survoler(null)}>
      <Creature pile={{ creature: u.creature, count: u.count }} classe={tete ? 'tete1' : ''} onClick={() => montrer(u.uid)} aide={<FicheVive u={u} />} />
      {marque ? <Icon name={marque} size={18} title={marque === 'sablier' ? 'a attendu' : 'se défend'} /> : null}
    </span>
  );
}

/* ───────────────── Chefs, visée, fiches ───────────────── */

function Chef({ g, c, camp }: { g: GameState | null; c: CombatState; camp: Camp }): ReactElement | null {
  const h = g ? heroOfSide(g, c, camp) : null;
  const j = camp === 0 ? c.attacker.player : c.defender.player;
  if (!g || (!h && !j)) return null;
  const s = h ? heroStats(g, h) : null;
  const cite = camp === 1 && c.defender.town ? g.towns[c.defender.town]?.name : null;
  return (
    <div className={`tuile chef ${camp === 0 ? 'g' : 'd'}`}>
      {h ? <Portrait heros={h.def} niveau={h.level} taille={undefined} couleur={couleurDe(h.owner)} aide={s ? <><strong>{HEROES[h.def]?.name}</strong><div className="petit">Vaillance {s.vaillance}, garde {s.garde}, mystique {s.mystique}, savoir {s.savoir}</div></> : null} /> : <img className="blason-cite" src="/img/carte/ville.webp" alt="" />}
      <div className="txt">
        <div className="ton-or">{h ? HEROES[h.def]?.name : (cite ?? (c.assaut ? 'Les routiers' : 'Garnison'))}</div>
        <div className="petit doux">
          <Fanion de={j} /> {j ? `${nomNu(g, j)}${g.players[j]?.kind === 'ia' ? ', l’ordinateur' : ''}` : 'Neutres'}
        </div>
        {h && s ? (
          <div className="petit ton-bleu">
            Mana {h.mana} / {s.manaMax}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function intervalle(a: number, b: number): string {
  return a === b ? nombre(a) : `${nombre(a)} à ${nombre(b)}`;
}

/** Le bandeau se tient en bas, loin de la mêlée, et passe en haut quand c'est le bas du champ qu'on vise. */
const place = (y: number): string => `tuile visee bande${y > innerHeight - (innerHeight < 480 ? 96 : 200) ? ' haut' : ''}`;

/** Combien y restent : c'est ce nombre-là qu'on compare, avant les dégâts. */
function pertes([a, b]: readonly [number, number], effectif = Infinity): string {
  return b === 0 ? 'aucune' : a >= effectif ? 'toute la troupe' : intervalle(a, b);
}

function Cadran({ a, effectif, pique, y, doigt, aide }: { a: Apercu; effectif: number; pique: Blessure | null; y: number; doigt: boolean; /** au premier round, le geste s'écrit en toutes lettres */ aide: boolean }): ReactElement {
  const gene = freins(a.mods);
  const autres = a.mods.filter((m) => m.bp > -2000).slice(0, 3);
  return (
    <div className={place(y)} role="status">
      <h4>
        {a.tir ? 'Tirer sur' : 'Frapper'} {a.cible}
      </h4>
      <div className="bilan-v">
        Pertes : <b className="eux">{pertes([a.pertesMin, a.pertesMax], effectif)}</b> pour eux
        {a.ripostePertes ? <>, <b className={a.ripostePertes[1] ? 'nous' : 'ton-vert'}>{pertes(a.ripostePertes)}</b> pour vous</> : null}
      </div>
      <div className="petit">
        {intervalle(a.min, a.max)} dégâts
        {a.tir || a.angle === 'face' ? null : <b className="ton-vert"> · {NOMS_ANGLES[a.angle].toLowerCase()}</b>}
        {a.tir ? null : <span className={a.riposte ? '' : 'ton-vert'}> · {a.riposte ? `riposte ${intervalle(...a.riposte)}` : 'sans riposte'}</span>}
        {doigt && !aide ? <span className="ton-or"> · touchez encore</span> : null}
      </div>
      {gene.length ? <div className="petit ton-rouge">Coup affaibli : {gene.join(', ')}.</div> : null}
      {a.hasard ? <div className="petit doux">{a.hasard}.</div> : null}
      <Pique p={pique} />
      {doigt ? (
        aide ? <div className="petit ton-or">{a.tir ? 'Touchez encore pour tirer.' : 'Touchez encore pour frapper. Case jaune : autre côté.'}</div> : null
      ) : autres.length ? (
        <div className="petit doux">{autres.map((m) => (Math.round(m.bp / 100) ? `${m.label} ${m.bp >= 0 ? '+' : '−'}${Math.abs(Math.round(m.bp / 100))} %` : m.label)).join(' · ')}</div>
      ) : null}
    </div>
  );
}

/** Le prix du chemin, qu'on aille frapper une troupe ou un mur. */
function Pique({ p }: { p: Blessure | null }): ReactElement | null {
  return p ? <div className="petit ton-rouge">On traverse {p.par} : {p.pertes ? pluriel(p.pertes, 'perte') : `${nombre(p.degats)} dégâts`} en chemin.</div> : null;
}

function CadranMur({ c, mur, coup, pique, y, doigt }: { c: CombatState; mur: HexCoord; coup: [number, number]; pique: Blessure | null; y: number; doigt: boolean }): ReactElement | null {
  const o = fortificationAt(c, mur);
  if (!o) return null;
  const hp = o.hp ?? 0;
  const il = nomDOuvrage(c, mur).startsWith('la ') ? 'Elle' : 'Il';
  const [vite, lent] = [Math.ceil(hp / Math.max(1, coup[1])), Math.ceil(hp / Math.max(1, coup[0]))];
  return (
    <div className={place(y)} role="status">
      <h4>Frapper {nomDOuvrage(c, mur)}</h4>
      <div className="bilan-v">
        <b className="eux">−{intervalle(...coup)}</b> sur {nombre(hp)}
      </div>
      <div className="petit">{lent <= 1 ? `${il} cédera à ce coup.` : vite > 30 ? 'Cette troupe n’en viendra pas à bout seule.' : `${il} cédera en ${vite === lent ? pluriel(vite, 'coup') : `${vite} à ${lent} coups`} comme celui-ci.`}</div>
      <Pique p={pique} />
      {doigt ? <div className="petit ton-or">Touchez encore pour frapper.</div> : null}
    </div>
  );
}

/** Ce que le sort va faire, avant qu'il parte. */
function CadranSort({ c, p, nom, camp, doigt }: { c: CombatState; p: Projet; nom: string; /** celui qui lance */ camp: Camp; doigt: boolean }): ReactElement {
  const l = p.e.touches.map((t) => ({ ...t, u: findUnit(c, t.uid) })).filter((t) => t.u);
  const but = 'target' in p.action && typeof p.action.target === 'string' ? p.action.target : null;
  const f = but ? fortificationAt(c, parseFortificationUid(but) ?? { col: -1, row: -1 }) : null;
  const seul = but ? findUnit(c, but) : null;
  /* l'essai suppose que le sort prend ; certaines troupes y échappent une fois sur deux */
  const glisse = Math.round(Math.max(0, ...l.filter((t) => t.u!.side !== camp).map((t) => abilityOf(unitDef(t.u!), 'magic_resist')?.bp ?? 0)) / 100);
  return (
    <div className={place(p.y)} role="status">
      <h4>{nom}{seul ? ` sur ${unitLabel(seul)}` : f ? ` sur ${nomDOuvrage(c, f.at)}` : ''}</h4>
      {l.slice(0, 4).map((t) => (
        <div key={t.uid} className={l.length > 1 ? 'petit' : 'bilan-v'}>
          {l.length > 1 || !seul ? `${unitLabel(t.u!)} : ` : ''}
          {t.degats ? <><b className="eux">{pertes([t.pertes, t.pertes], t.u!.count)}</b> {t.pertes > 1 && t.pertes < t.u!.count ? 'pertes' : t.pertes === 1 && t.u!.count > 1 ? 'perte' : t.pertes ? '' : 'perte'} <span className="petit">({nombre(t.degats)} dégâts)</span></> : t.soin ? <><b className="ton-vert">+{nombre(t.soin)}</b> points de vie</> : 'touchée'}
        </div>
      ))}
      {l.length > 4 ? <div className="petit doux">et {pluriel(l.length - 4, 'autre')}</div> : null}
      {glisse ? <div className="petit ton-rouge">{glisse} % de chances que le sort glisse{l.length > 1 ? ' sur l’une d’elles' : ' sur elle'}.</div> : null}
      {doigt ? <div className="petit ton-or">Touchez encore pour lancer, ou « Annuler ».</div> : null}
    </div>
  );
}

/* ───────────────── Le récit ───────────────── */

const voix = (c: CombatState, e: CombatLogEntry, camp: Camp | null): string => {
  const k = campDeLaLigne(c, e);
  return k === null ? '' : style_(k === camp ? 'nous' : 'eux');
};
const style_ = (x: 'nous' | 'eux'): string => ` ${x}`;

/** Le dernier coup, en une ligne : on le lit même si l'on regardait ailleurs. */
function Fil({ c, e, camp, ouvrir }: { c: CombatState; e: CombatLogEntry; camp: Camp | null; ouvrir: () => void }): ReactElement {
  return (
    <button type="button" className={`consigne fil${voix(c, e, camp)}`} onClick={ouvrir} aria-label={`Le récit de la bataille. ${enBref(e)}`}>
      {enBref(e)} <i>Récit</i>
    </button>
  );
}

function Recit({ c, l, camp, fermer }: { c: CombatState; l: readonly CombatLogEntry[]; camp: Camp | null; fermer: () => void }): ReactElement {
  const suite = l.slice(-60);
  const rounds = [...new Set(suite.map((e) => e.round))].reverse();
  return (
    <Fenetre titre="Le récit" onFermer={fermer} large={560}>
      {rounds.length ? null : <p className="doux">Rien à raconter encore.</p>}
      {rounds.map((r) => (
        <section key={r} className="recit-round">
          <h4>Round {Math.max(1, r)}</h4>
          {suite.filter((e) => e.round === r).reverse().map((e, i) => <p key={i} className={voix(c, e, camp)}>{e.text}</p>)}
        </section>
      ))}
    </Fenetre>
  );
}

function FicheVive({ u }: { u: CombatUnit }): ReactElement {
  const d = unitDef(u);
  return (
    <>
      <strong>{unitLabel(u)}</strong>
      <div className="petit">
        {u.count} sur {u.startCount} · vie {u.topHp} / {d.hp}
      </div>
      <div className="petit doux">
        Attaque {u.attack}, défense {u.defense}, vitesse {u.speed}
      </div>
    </>
  );
}

function FichePile({ u, fermer }: { u: CombatUnit; fermer: () => void }): ReactElement {
  const d = unitDef(u);
  const fx = effetsVisibles(u);
  /* une seule valeur par ligne : celle qui compte maintenant ; d'où l'on part s'écrit en petit, et seulement si ça a bougé */
  const ligne = (nom: string, v: number, base: number): ReactElement => (
    <div>
      {nom}
      <span>
        {v === base ? null : <small className="doux">{base} de base</small>} <b className={v > base ? 'ton-vert' : v < base ? 'ton-rouge' : ''}>{v}</b>
      </span>
    </div>
  );
  const signe = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
  return (
    <Fenetre titre={d.namePlural} onFermer={fermer} large={560}>
      <div className="fiche-pile">
        <img src={`/img/creatures/${u.creature}.webp`} alt="" />
        <div>
          <div className="stats petit">
            <div>Effectif <b>{u.count}{u.count < u.startCount ? <small className="doux">sur {u.startCount}</small> : null}</b></div>
            <div>Vie <b>{d.hp}{u.topHp < d.hp ? <small className="doux">la première : {u.topHp}</small> : null}</b></div>
            {ligne('Attaque', u.attack, d.attack)}
            {ligne('Défense', u.defense, d.defense)}
            <div>Dégâts <b>{intervalle(d.dmgMin, d.dmgMax)}<small className="doux">chacun</small></b></div>
            {ligne('Vitesse', u.speed, d.speed)}
            {ligne('Initiative', u.initiative, d.initiative)}
            {d.shooter ? <div>Traits <b>{u.shots}</b></div> : null}
            <div>Moral <b>{signe(u.morale)}</b></div>
            <div>Fortune <b>{signe(u.fortune)}</b></div>
            <div>Ripostes <b>{u.retaliationsLeft > 90 ? 'sans fin' : u.retaliationsLeft}</b></div>
          </div>
          {fx.length || u.defending || u.hasWaited ? (
            <div className="puces-f">
              {u.defending ? <span className="puce">En garde</span> : null}
              {u.hasWaited ? <span className="puce">A attendu</span> : null}
              {fx.map((e, i) => (
                <span key={i} className="puce">
                  {e.nom}
                  {e.tours ? ` · ${e.tours}` : ''}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {d.abilities.length || d.flying ? <hr className="filet" /> : null}
      {d.flying ? <div className="petit"><span className="ton-or">Vole :</span> passe par-dessus les troupes, les murs et le fossé.</div> : null}
      {d.abilities.map((a) => {
        const k = capacite(a);
        return <div key={a.kind} className="petit"><span className="ton-or">{k.nom} :</span> {k.texte}</div>;
      })}
    </Fenetre>
  );
}

function Sorts({ g, c, camp, fermer, prendre }: { g: GameState; c: CombatState; camp: Camp; fermer: () => void; prendre: (s: SpellDef) => void }): ReactElement {
  const h = heroOfSide(g, c, camp)!;
  const l = h.spells.map((x) => spellDef(x, c)).filter((s): s is SpellDef => s !== null && s.scope !== 'aventure').sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  return (
    <Fenetre titre="Grimoire" icone={<Icon name="livre" size={34} />} onFermer={fermer} large={760} pied={<span className="res ton-bleu" style={{ marginRight: 'auto' }}><Icon name="goutte" size={20} /> {h.mana} points de mana</span>}>
      <p className="petit note-sort">
        <Icon name="sablier" size={20} />
        {regles(c).sortGratuit ? <span><b className="ton-or">Un sort par round, en plus du reste.</b> La troupe en jeu garde son tour : lancez, puis faites-la marcher ou frapper.</span> : <span>Un sort par round, et il prend le tour de la troupe en jeu.</span>}
      </p>
      {l.length ? (
        <div className="grimoire">
          {l.map((s) => {
            const k = canCastSpell(g, c, camp, s.id);
            return (
              <button key={s.id} type="button" className="tuile sort" disabled={!k.ok} onClick={() => { sonner('sort'); prendre(s); }} {...bulle(<><strong>{s.name}</strong><div className="conte petit">{s.description}</div></>)}>
                <span className="fond-sort"><Icon name={s.icon} size={52} /></span>
                <strong>{s.name}</strong>
                <span className="effet">{effetsSort(s, spellPowerOf(h))}</span>
                <span className="mana"><Icon name="goutte" size={16} /> {coutDuSort(HEROES[h.def]?.specialty, s)}</span>
                {!k.ok ? <span className="petit ton-rouge">{k.error}</span> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="conte" style={{ padding: 22, textAlign: 'center' }}>Le grimoire est vide. On va devoir faire ça à l’ancienne.</p>
      )}
    </Fenetre>
  );
}

/* ───────────────── Avant et après ───────────────── */

export function Prelude(): ReactElement | null {
  const c = utiliser(regie().etat, (e) => e.prelude);
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const d = utiliser(duel, (x) => (x.d?.combat === c?.id ? x.d : null));
  const reste = useReste(d?.camp === 0 && d.etat === 'appel' ? d : null);
  if (!c || !g || !moi) return null;
  const camp = campDuJoueur(c, moi) ?? 0;
  const force = (k: Camp): number => armyPower(c.units.filter((u) => u.side === k && u.alive).map((u) => ({ creature: u.creature, count: u.count })));
  const dur = difficulteDe(force(camp === 0 ? 1 : 0), force(camp));
  const forces = (
    <div className="face-a-face">
      <Camp1 g={g} c={c} camp={0} />
      <div className="contre">
        contre
        <span className={`puce ${TONS_DIFFICULTE[dur]}`}>{LIBELLES_DIFFICULTE[dur]}</span>
      </div>
      <Camp1 g={g} c={c} camp={1} />
    </div>
  );
  if (camp === 1) return <AuxRemparts g={g} c={c}>{forces}</AuxRemparts>;
  /* un cousin tient la place : on lui laisse le temps d'arriver, et s'il est là il n'y a pas de raccourci */
  const attend = d?.etat === 'appel' && reste > 0;
  return (
    <Fenetre
      titre={c.siege ? 'À l’assaut des murs' : 'On se retrousse les manches'}
      icone={<Icon name="combat" size={36} />}
      large={720}
      pied={
        <>
          <Bouton icone="vitesse" inactif={attend || enPersonne(d)} onClick={() => regie().deleguer()} aide="Le combat est joué d’un coup, avec les mêmes règles.">
            Résolution rapide
          </Bouton>
          <Bouton genre="or" icone="epee" inactif={attend} onClick={() => void regie().livrer()} id="livrer">
            Livrer bataille
          </Bouton>
        </>
      }
    >
      {d ? <SaDefense d={d} reste={reste} /> : null}
      {forces}
      <ConseilDeBataille />
    </Fenetre>
  );
}
function Camp1({ g, c, camp }: { g: GameState; c: CombatState; camp: Camp }): ReactElement {
  const h = heroOfSide(g, c, camp);
  const j = camp === 0 ? c.attacker.player : c.defender.player;
  return (
    <div style={{ textAlign: 'center', minWidth: 0 }}>
      {h ? (
        <div style={{ display: 'grid', justifyItems: 'center' }}>
          <Portrait heros={h.def} niveau={h.level} taille={92} couleur={couleurDe(h.owner)} />
        </div>
      ) : (
        camp === 1 && c.defender.town ? <img src="/img/carte/ville.webp" alt="" style={{ height: 92, objectFit: 'contain' }} /> : <img src="/img/carte/garde.webp" alt="" style={{ height: 92, objectFit: 'contain' }} />
      )}
      <h4 style={{ color: '#ffe3a0', margin: '6px 0 8px' }}>{h ? HEROES[h.def]?.name : camp === 1 && c.defender.town ? g.towns[c.defender.town]?.name : c.assaut ? 'Les routiers' : j ? g.players[j]?.name : 'Gardiens des lieux'}</h4>
      {h ? <p className="replique" style={{ marginBottom: 10 }}>«&nbsp;{provocation(h.def, heroOfSide(g, c, camp === 0 ? 1 : 0)?.def ?? null)}&nbsp;»</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {c.units.filter((u) => u.side === camp).map((u) => (
          <Creature key={u.uid} pile={{ creature: u.creature, count: u.count }} aide={<FicheCreature id={u.creature} compte={u.count} />} />
        ))}
      </div>
    </div>
  );
}

const TITRES_GAGNE = ['Victoire', 'Le champ est à vous', 'Affaire classée'];
const PHRASES_GAGNE = ['On en reparlera longtemps, surtout vous.', 'Les corneilles prennent des notes.', 'Personne n’a perdu ses bottes. Un miracle.', 'Le soir, chacun racontera qu’il était devant.'];
const PHRASES_PERDU = ['Officiellement, c’était une reconnaissance.', 'La soupe attendra. Vous aussi, un peu.', 'On a connu des jours plus secs.', 'Les murs se remettront. La garnison, moins vite.'];

export function BilanDeBataille(): ReactElement | null {
  const b = utiliser(regie().etat, (e) => e.bilan);
  const enMelee = utiliser(regie().etat, (e) => e.lieu === 'combat');
  const g = useApp((s) => s.game);
  if (!b || !g) return null;
  const n = b.apres.log.length + b.apres.round;
  const xp = b.apres.loot?.xp ?? 0;
  const h = b.camp === 0 ? b.avant.attacker.hero : b.avant.defender.hero;
  const def = h ? g.heroes[h]?.def : undefined;
  const niveau = b.evenements.find((e) => e.type === 'HeroLeveled');
  const { butin, objets } = gainsDe(b, g, h ? g.heroes[h]?.owner : undefined);
  return (
    <Fenetre
      titre={b.gagne ? TITRES_GAGNE[n % TITRES_GAGNE.length] : 'Défaite'}
      icone={<Icon name={b.gagne ? 'banniere' : 'croix'} size={38} />}
      large={720}
      pied={
        b.propose ? (
          <>
            <Bouton id="refuser-bilan" icone="epee" onClick={() => regie().refuser()} aide="Vos capitaines n’ont rien engagé : tout le monde reprend sa place.">
              {enMelee ? 'Reprendre la main' : 'Livrer la bataille moi-même'}
            </Bouton>
            <Bouton id="accepter-bilan" genre="or" onClick={() => regie().accepter()}>
              Accepter
            </Bouton>
          </>
        ) : (
          <Bouton genre="or" onClick={() => void regie().fermerBilan()} id="fermer-bilan">{b.gagne ? 'En avant' : 'Hélas'}</Bouton>
        )
      }
    >
      {b.propose ? <p className="petit doux propose">Voilà ce que vos capitaines en feraient sans vous. Rien n’est encore joué.</p> : null}
      <div className="bilan-corps">
        <div>
          {def ? (
            <div className="mot-de-la-fin">
              <Portrait heros={def} taille={64} couleur={couleurDe(g.heroes[h!]!.owner)} />
              <p className="replique">«&nbsp;{replique(def, b.gagne ? 'victoire' : 'defaite', n)}&nbsp;»</p>
            </div>
          ) : <p className="conte" style={{ textAlign: 'center', marginBottom: 14 }}>{(b.gagne ? PHRASES_GAGNE : PHRASES_PERDU)[n % 4]}</p>}
          {!b.gagne && h ? <p className="petit doux" style={{ textAlign: 'center', marginBottom: 12 }}>{b.apres.rancon ? `Rançon payée : ${nombre(b.apres.rancon)} écus. L’armée est sauve. ` : b.apres.fuite ? 'L’armée est perdue, les trésors sont saufs. ' : ''}{HEROES[g.heroes[h]?.def ?? '']?.name ?? 'Votre héros'} rentre à pied : on l’attend à la cité dans {HERO_DOWN_DAYS} jours, ou tout de suite si vous lui payez la calèche ({nombre(HERO_RECALL_COST)} écus).</p> : null}
          {b.gagne && b.apres.rancon ? <p className="petit doux" style={{ textAlign: 'center', marginBottom: 12 }}>On vous a payé {nombre(b.apres.rancon)} écus de rançon. Son armée repart, vos coffres restent.</p> : null}
          {b.gagne && b.apres.fuite ? <p className="petit doux" style={{ textAlign: 'center', marginBottom: 12 }}>Le capitaine d’en face a filé, ses trésors sous le bras. L’armée, elle, est restée.</p> : null}
          {b.gagne && (xp > 0 || Object.keys(butin).length || objets.length) ? (
            <div className="tuile gains">
              {xp > 0 && h ? (
                <span className="ton-or">
                  <Icon name="etoile" size={22} /> {nombre(xp)} points d’expérience
                </span>
              ) : null}
              <Cout cout={butin} signe />
              {niveau ? <span className="puce bon">Niveau supérieur !</span> : null}
              {objets.length ? <div className="pieces">{objets.map((a) => <Piece key={a} id={a} taille={66} />)}</div> : null}
            </div>
          ) : null}
        </div>
        <div className="pertes">
          <Pertes b={b} camp={b.camp} titre="Vos pertes" />
          <Pertes b={b} camp={b.camp === 0 ? 1 : 0} titre="Pertes adverses" />
        </div>
      </div>
    </Fenetre>
  );
}
/** Tout ce que la victoire rapporte : les dépouilles du champ de bataille, et ce que gardaient les vaincus. */
function gainsDe(b: Bilan, g: GameState, moi: string | undefined): { butin: Partial<Record<ResourceKey, number>>; objets: string[] } {
  const butin: Partial<Record<ResourceKey, number>> = {};
  const objets = new Set<string>(b.apres.loot?.artifacts ?? []);
  for (const e of b.evenements) {
    if (e.type === 'ResourcesChanged' && e.player === moi) for (const [k, v] of Object.entries(e.delta)) if (v > 0) butin[k as ResourceKey] = (butin[k as ResourceKey] ?? 0) + v;
    const tresor = e.type === 'ObjectVisited' ? g.objects[e.object]?.data['artifact'] : null;
    if (typeof tresor === 'string') objets.add(tresor);
  }
  return { butin, objets: [...objets] };
}
export function Pertes({ b, camp, titre }: { b: Bilan; camp: Camp; titre: string }): ReactElement {
  /* qui quitte le champ y laisse aussi ceux qui tenaient debout */
  const laisse = b.apres.winner !== null && b.apres.winner !== camp;
  const l = b.avant.units.filter((u) => u.side === camp).map((u) => ({ u, n: u.startCount - (laisse ? 0 : (b.apres.units.find((x) => x.uid === u.uid)?.count ?? 0)) })).filter((x) => x.n > 0);
  return (
    <div style={{ marginBottom: 14 }}>
      <h4 style={{ color: '#f4d391', marginBottom: 6 }}>{titre}</h4>
      {l.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, '--t': '58px' } as never}>
          {l.map(({ u, n }) => (
            <Creature key={u.uid} pile={{ creature: u.creature, count: n }} classe="perdu" />
          ))}
        </div>
      ) : (
        <p className="conte petit">Aucune. {camp === b.camp ? 'Tout le monde rentre pour la soupe.' : 'C’est vexant.'}</p>
      )}
    </div>
  );
}
