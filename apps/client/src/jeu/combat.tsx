/** L'écran de combat : viser, frapper, tirer, lancer un sort. Tout ce qui est chiffré vient du moteur. */
import { choisirAllure, REFLEXION } from '../logique/rythme.js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import * as THREE from 'three';
import { ARTIFACTS, HEROES, provocation, replique } from '@auvergne/content';
import { HERO_DOWN_DAYS, HERO_RECALL_COST, SIEGE_WALL_COL, abilityTargets, activeAbilityOf, activeUnit, armyPower, boulderUses, canCastSpell, canUseAbility, casesPermises, cibleDeCatapulte, coutDuSort, creatureSpells, findUnit, fortificationAt, fortificationUid, heroOfSide, heroStats, hexDistance, hexEquals, hexKey, nomDOuvrage, reachableHexes, refusDeFuir, regles, spellDef, spellPowerOf, spellTargets, unboundArtifacts, unitDef, unitHexes, unitLabel, zoneDePlacement, prixDeLaRancon, refusDeRancon } from '@auvergne/engine';
import type { CombatAction, CombatState, CombatUnit, GameState, HexCoord, ResourceKey, SpellDef } from '@auvergne/engine';
import { centreHex } from '../combat/grille.js';
import type { Teinte } from '../combat/grille.js';
import { actionAttaque, actionDuMoteur, apercu, approches, campDuJoueur, effetsVisibles, meilleureApproche, menaces, moteurJoue, mursPrenables, ordreDuRoundSuivant, peutTirer, refusDAttaque, tirEmpeche, type Apercu, type Approche, type Camp } from '../logique/combat.js';
import { capacite } from '../logique/mots.js';
import { effetsSort } from '../logique/effets.js';
import { difficulteDe, LIBELLES_DIFFICULTE, TONS_DIFFICULTE } from '../screens/estimation.js';
import { nombre, pluriel } from '../screens/format.js';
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
let doigt = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => (doigt = e.pointerType !== 'mouse'), { capture: true });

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
  const [danger, setDanger] = useState(false);
  const [livre, setLivre] = useState(false);
  const [auto, setAuto] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const [rapide, setRapide] = useState(regie().vitesse > 1);
  const [rendre, setRendre] = useState(false);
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

  const zone = useMemo(() => new Set(range ? zoneDePlacement(c, camp).map(hexKey) : []), [range, c, camp]);
  const mire = c.catapulte ? cibleDeCatapulte(c) : null;

  /* remise à zéro à chaque changement de main */
  useEffect(() => {
    setMode({ m: 'normal' });
    viser(null);
    setVers(null);
    tenir(null);
  }, [c, occupe]);

  const agir = useCallback((a: CombatAction): void => {
    viser(null);
    setVers(null);
    setMode({ m: 'normal' });
    if (a.kind === 'cast') {
      const x = getState().game?.combat;
      enchanter(x ? (activeUnit(x)?.uid ?? null) : null);
    } else enchanter(null);
    void regie().agir(a);
  }, []);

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
    }, Math.max(lui ? patience(lui) : 0, auto && !machine ? 260 : (REFLEXION * 1000) / regie().vitesse));
    return () => clearTimeout(t);
  }, [c, u, occupe, fini, machine, auto, enGarde, commande, lui]);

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
    s.prenables(mode.m === 'normal' ? new Set(murs.keys()) : new Set());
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
      if ((cible && la?.uid === cible.uid) || k === ouvrage) return 'visee';
      if (pose.has(k)) return 'approche';
      if (la && la.uid === u?.uid && !fini && !occupe) return 'actif';
      if (mode.m === 'sort') {
        if (la && visables.has(la.uid)) return la.uid === occ.get(fv)?.uid ? 'visee' : 'sort';
        return k === fv && (mode.sort.target === 'hex' || mode.sort.target === 'line') ? 'sort' : 'rien';
      }
      if (mode.m === 'capacite') return la && touchables.has(la.uid) ? (la.side === u?.side ? 'sort' : 'cible') : mode.murs && (fortificationAt(c, h)?.state ?? 2) < 2 ? 'cible' : 'rien';
      if (la && cibles.has(la.uid)) return 'cible';
      if (pas.has(k)) return 'chemin';
      if (peril?.has(k)) return 'menace';
      return portee.has(k) ? 'portee' : 'rien';
    });
    const sv = visee?.u ?? (vers ? (occ.get(hexKey(vers))?.uid ?? null) : null);
    s.designer(fini ? null : c.placement ? (tenue?.u ?? null) : (u?.uid ?? null), sv, sv ? findUnit(c, sv)?.side !== camp : false);
  }, [c, u, portee, cibles, murs, visee, vers, mode, visables, touchables, peril, camp, fini, occupe, range, tenue, zone, mire]);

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
  const etat = useRef({ c, u, aMoi, mode, cibles, murs, portee, visee, camp, visables, touchables, range, tenue, lancer });
  etat.current = { c, u, aMoi, mode, cibles, murs, portee, visee, camp, visables, touchables, range, tenue, lancer };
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
    const dessous = (h: HexCoord | null, u: string | null): string | null => u ?? (s.frole && !(etat.current.mode.m === 'normal' && h && etat.current.portee.has(hexKey(h))) ? s.frole : null);
    /* la case où l'on peut aller l'emporte sur la pierre qui la cache : pour l'assiégé toujours, pour l'assaillant derrière le mur */
    const verte = (h: HexCoord | null, uid: string | null): boolean => {
      const { u: q, portee: l } = etat.current;
      return Boolean(!uid && q && h && l.has(hexKey(h)) && (q.side === 1 || h.col >= SIEGE_WALL_COL));
    };
    /* l'assiégé ne vise jamais ses murs : derrière eux, c'est la troupe de la case qu'il désigne */
    const abrite = (h: HexCoord | null, mur: HexCoord | null): string | null => (h && mur && etat.current.u?.side === 1 ? (etat.current.c.units.find((q) => q.alive && unitHexes(q).some((k) => hexKey(k) === hexKey(h)))?.uid ?? null) : null);
    s.evenements.survol = (h, vu, au, x, y, mur) => {
      const e = etat.current;
      const uid = dessous(h, vu) ?? abrite(h, mur);
      setVers((v) => (v && h && v.col === h.col && v.row === h.row ? v : h));
      if (!e.aMoi || e.mode.m !== 'normal') return viser(null);
      if (!uid || !e.cibles.has(uid)) return viser(mur && !verte(h, uid) ? viserLeMur(mur, x, y) : null);
      viser(mettreEnJoue(uid, au, x, y));
    };
    s.evenements.clic = (h, vu, au, bouton, x, y, mur) => {
      const e = etat.current;
      const uid = dessous(h, vu) ?? abrite(h, mur);
      if (bouton === 2) {
        if (e.mode.m !== 'normal') setMode({ m: 'normal' });
        else if (e.tenue) tenir(null);
        else setFiche(uid);
        return;
      }
      if (e.mode.m === 'pointer') {
        const f = s.ouvrageSous(x, y);
        if (!f) return poserNotice('Visez un mur, une tour ou la porte.');
        sonner('clic');
        agir({ kind: 'aim', target: fortificationUid(f) });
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
      if (e.mode.m === 'sort') {
        const { sort } = e.mode;
        if (sort.target === 'hex' || sort.target === 'line') {
          if (h) agir({ kind: 'cast', spell: sort.id, target: h });
        } else if (uid && e.visables.has(uid)) agir({ kind: 'cast', spell: sort.id, target: uid });
        else poserNotice('Ce sort ne prend pas ici. Visez une troupe en surbrillance.');
        return;
      }
      if (e.mode.m === 'capacite') {
        if (uid && e.touchables.has(uid)) agir({ kind: 'ability', unit: e.u.uid, target: uid });
        else if (e.mode.murs && (mur ?? (h && fortificationAt(e.c, h)))) agir({ kind: 'ability', unit: e.u.uid, target: fortificationUid(mur ?? h!) });
        else poserNotice('Pas ici. Visez une troupe en surbrillance.');
        return;
      }
      /* la porte, un mur, une tour : ce qu'on voit sous le doigt, à moins qu'une troupe à portée s'y dessine */
      const f = verte(h, uid) ? null : mur ?? (!uid && h && (fortificationAt(e.c, h)?.state ?? 2) < 2 ? h : null);
      if (f && !(uid && (e.cibles.has(uid) || findUnit(e.c, uid)?.side === e.u.side))) {
        if (e.u.side === 1) return poserNotice('Ce sont vos murs : ils vous protègent.');
        const v = viserLeMur(f, x, y);
        if (!v) return poserNotice(`Ouvrage hors d’atteinte ce tour-ci pour ${unitLabel(e.u)}. Les cercles montrent ceux à portée.`);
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
        if (q.uid === e.u.uid && h && hexKey(h) !== hexKey(q.at) && e.portee.has(hexKey(h))) return agir({ kind: 'move', unit: e.u.uid, to: h });
        if (q.side === e.u.side) return setFiche(uid);
        const v = doigt && e.visee?.u === uid ? e.visee : mettreEnJoue(uid, au, x, y);
        if (!v) return poserNotice(refusDAttaque(e.c, e.u, q));
        if (doigt && e.visee?.u !== uid) {
          sonner('clic');
          viser(v);
          return;
        }
        return agir(actionAttaque(e.u, q, v.approche));
      }
      if (!h) return;
      /* Au doigt, une cible en joue : toucher une case voisine choisit de quel côté on frappe. */
      if (doigt && e.visee?.approche) {
        const cote = e.cibles.get(e.visee.u)?.l.find((x) => x.at.col === h.col && x.at.row === h.row);
        if (cote) {
          sonner('clic');
          viser({ ...e.visee, approche: cote });
          return;
        }
      }
      if (e.portee.has(hexKey(h))) agir({ kind: 'move', unit: e.u.uid, to: h });
      else viser(null);
    };
    return () => {
      s.evenements.clic = undefined;
      s.evenements.survol = undefined;
    };
  }, [agir]);

  /* clavier */
  useEffect(() => {
    const t = (e: KeyboardEvent): void => {
      if (fenetreOuverte() || e.ctrlKey || e.metaKey) return;
      const { u: q, aMoi: ok, camp: k, range: avant } = etat.current;
      const x = e.key.toLowerCase();
      if (x === 'escape') {
        setMode({ m: 'normal' });
        viser(null);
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
  }, [agir]);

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
  const ap = u && cible && visee ? apercu(c, u, cible, visee.approche) : null;
  const vu = fiche ? findUnit(c, fiche) : null;

  let consigne: string | null = null;
  if (!fini && !occupe) {
    if (mode.m === 'pointer') consigne = `Touchez l’ouvrage à abattre. Les servants visent ${mire ? nomDOuvrage(c, mire) : 'ce qu’ils peuvent'}.`;
    else if (range) consigne = tenue ? 'Et maintenant, sa case. Une autre troupe ? Elles échangent leurs places.' : doigt ? 'Rangez vos troupes : glissez-les du doigt, ou touchez la troupe, puis la case.' : 'Rangez vos troupes : glissez-les, ou cliquez la troupe, puis la case.';
    else if (enGarde && !commande) consigne = null;
    else if (enGarde && c.placement) consigne = `Vos troupes sont en place. ${d?.autre ?? 'L’assaillant'} va donner le signal…`;
    else if (machine) consigne = lui ? `${lui.autre} réfléchit…${reste > 0 && reste <= 30 ? ` Dans ${reste} s, ses capitaines s’en chargent.` : ''}` : `${enGarde && d ? d.autre : 'L’adversaire'} réfléchit…`;
    else if (auto) consigne = 'Le capitaine s’en charge. Touchez « Auto » pour reprendre la main.';
    else if (mode.m === 'sort') consigne = mode.sort.target === 'hex' ? `${mode.sort.name} : choisissez une case.` : mode.sort.target === 'line' ? `${mode.sort.name} : choisissez où finit la ligne.` : `${mode.sort.name} : choisissez une troupe en surbrillance.`;
    else if (mode.m === 'capacite') consigne = mode.murs ? 'Choisissez une troupe ennemie ou un pan de mur.' : `${sortDeTroupe?.name ?? 'Son sort'} : choisissez une troupe en surbrillance.`;
    else if (gratuit && u && enchantee === u.uid) consigne = `Le sort est parti, et ${unitLabel(u)} ${u.count > 1 ? 'ont' : 'a'} encore ${u.count > 1 ? 'leur' : 'son'} tour.`;
    else if (u && tirEmpeche(c, u)) consigne = `${unitLabel(u)} : un ennemi au contact, impossible de tirer. ${[...portee.values()].some((h) => !hexEquals(h, u.at)) ? 'Frappez, ou reculez.' : 'Frappez.'}`;
    else if (u && c.round === 1 && c.log.length < 4) consigne = Math.min(innerWidth, innerHeight) < 600 ? 'Case verte : marcher. Ennemi rouge : frapper.' : `${unitLabel(u)} : une case verte pour marcher, un ennemi en rouge pour frapper.`;
  }

  if (monReste > 0 && monReste <= 25) consigne = `${range ? 'Le signal part' : 'Vos capitaines décident'} dans ${monReste} s.`;

  const ceder = <Icone nom="banniere" id="ceder" titre="Laisser faire les capitaines" mot="Capitaines" aide="Ils mènent vos troupes à votre place, et vous retournez à votre carte." inactif={occupe} onClick={() => regie().ceder()} />;
  const finir = (aide: string): ReactElement => <Icone nom="vitesse" titre="Finir vite" mot="Finir" aide={tenu && d ? `${d.autre} défend en personne : pas de raccourci.` : aide} inactif={occupe || tenu} onClick={() => regie().deleguer()} />;

  return (
    <div className="hud combat">
      <Ordre c={c} actif={c.placement ? null : (u?.uid ?? null)} survoler={(x) => setVers(x ? (findUnit(c, x)?.at ?? null) : null)} montrer={setFiche} />
      <div className="outils outils-c">
        <Icone nom="pas" titre={rapide ? 'Allure rapide' : 'Allure posée'} mot={rapide ? 'Rapide' : 'Posé'} aide="Change la vitesse des animations de combat." presse={rapide} onClick={() => { const v = rapide ? 1 : 2; regie().vitesse = v; choisirAllure(v); if (regie().combat) regie().combat!.vitesse = v; setRapide(!rapide); }} />
        <Icone nom="oeil" titre="Zone de danger" mot="Danger" touche="V" aide="Montre toutes les cases que l’ennemi peut frapper à son prochain tour." presse={danger} onClick={() => setDanger(!danger)} />
        <Icone nom="banniere" titre="Fuir ou se rendre" mot="Retraite" aide="On vous dit d’abord ce que vous gardez, et ce que vous laissez." onClick={() => setRendre(true)} />
        {c.catapulte && camp === 0 && mire ? (
          <Icone nom="tour" id="viser" titre="Pointer la catapulte" mot="Viser" aide={c.catapulte.vise ? `Elle tire toute seule, une pierre par round. Elle vise ${nomDOuvrage(c, mire)}. Changez de cible quand vous voulez : cela ne prend le tour de personne.` : `Elle tire toute seule, une pierre par round, sur ${nomDOuvrage(c, mire)}. Il faut un capitaine qui connaît la Balistique pour choisir la cible.`} presse={mode.m === 'pointer'} inactif={!c.catapulte.vise || (!aMoi && !range)} onClick={() => setMode(mode.m === 'pointer' ? { m: 'normal' } : { m: 'pointer' })} />
        ) : null}
      </div>
      <Chef g={g} c={c} camp={0} />
      <Chef g={g} c={c} camp={1} />
      {consigne && !(doigt && ap) ? <div className={mode.m === 'normal' && !tenue ? 'consigne' : 'consigne geste'}>{consigne}</div> : null}
      {range ? (
        <div className="tuile cmd rangement" role="toolbar" aria-label="Avant la bataille">
          {enGarde ? ceder : <Icone nom="engrenage" titre="Combat automatique" mot="Auto" touche="A" aide="Votre capitaine joue à votre place. Vous pouvez reprendre la main à tout instant." onClick={() => setAuto(true)} />}
          <Bouton id={enGarde ? 'en-place' : 'au-combat'} genre="or" taille="grand" icone={enGarde ? 'bouclier' : 'epee'} inactif={reste > 0} onClick={lancer}>
            {enGarde ? <>En place&nbsp;!</> : reste > 0 ? `${lui?.autre} se range… ${reste} s` : <>Au combat&nbsp;!</>}
          </Bouton>
          {enGarde ? null : finir('Règle tout le combat d’un seul coup.')}
        </div>
      ) : enGarde && !commande ? (
        fini ? null : (
          <div className="tuile cmd releve" role="status">
            <span className="petit">Vos capitaines ont pris le relais.</span>
            <Bouton id="reprendre-commandement" genre="or" icone="epee" onClick={() => void regie().defendre()}>Reprendre le commandement</Bouton>
          </div>
        )
      ) : !fini && camp !== null ? (
        <div className="tuile cmd" role="toolbar" aria-label="Ordres">
          <span className={`sortilege${pret ? ' pret' : ''}`}>
            <Icone nom="livre" id="sort" titre="Lancer un sort" mot={dejaLance ? 'Lancé' : 'Sort'} touche="G" aide={!monHeros ? 'Pas de héros, pas de magie.' : dejaLance ? 'Un seul sort par round. Le prochain au round suivant.' : `${monHeros.mana} points de mana. ${gratuit ? 'Un sort par round, en plus du tour de la troupe : elle joue ensuite.' : 'Un sort par round, et il prend le tour de la troupe.'}`} inactif={!aMoi || !monHeros || dejaLance} onClick={() => setLivre(true)} />
          </span>
          {cap && u ? (
            <Icone nom={cap.kind === 'boulder' ? 'mine' : cap.kind === 'cleanse' ? 'goutte' : cap.kind === 'caster' ? 'livre' : 'etoile'} titre={capacite(cap).nom} mot={cap.kind === 'boulder' ? 'Rocher' : 'Pouvoir'} aide={capOk?.ok ? capacite(cap).texte : capOk?.reason} inactif={!aMoi || !capOk?.ok} presse={mode.m === 'capacite'} point={cap.kind === 'boulder' ? boulderUses(u) : cap.kind === 'caster' ? creatureSpells(u) : null} onClick={() => (vise ? setMode(mode.m === 'capacite' ? { m: 'normal' } : { m: 'capacite', murs: cap.kind === 'boulder' }) : agir({ kind: 'ability', unit: u.uid }))} />
          ) : null}
          <Icone nom="sablier" titre="Attendre" mot="Attendre" touche="P" aide="La troupe rejouera à la fin du round." inactif={!aMoi || !u || u.hasWaited} onClick={() => u && agir({ kind: 'wait', unit: u.uid })} />
          <Icone nom="bouclier" titre="Se défendre" mot="Défendre" touche="D" aide="La troupe tient sa place et encaisse mieux jusqu’à son prochain tour." inactif={!aMoi} onClick={() => u && agir({ kind: 'defend', unit: u.uid })} />
          <Icone nom="engrenage" titre="Combat automatique" mot="Auto" touche="A" aide="Votre capitaine joue à votre place. Vous pouvez reprendre la main à tout instant." presse={auto} onClick={() => setAuto(!auto)} />
          {enGarde ? ceder : finir('Règle le reste du combat d’un seul coup.')}
        </div>
      ) : null}
      {visee?.mur && !occupe ? <CadranMur c={c} mur={visee.mur} x={visee.x} y={visee.y} doigt={doigt} /> : null}
      {ap && visee && !occupe ? <Cadran a={ap} x={visee.x} y={visee.y} doigt={doigt} /> : null}
      {livre && g && camp !== null && monHeros ? <Sorts g={g} c={c} camp={camp} fermer={() => setLivre(false)} prendre={(s) => { setLivre(false); if (/^all_|battlefield/.test(s.target)) agir({ kind: 'cast', spell: s.id }); else setMode({ m: 'sort', sort: s }); }} /> : null}
      {vu ? <FichePile u={vu} fermer={() => setFiche(null)} /> : null}
      {rendre && g && camp !== null ? <Retraite g={g} c={c} camp={camp} fermer={() => setRendre(false)} attente={range ? 'Lancez d’abord la bataille.' : aMoi ? null : 'Attendez le tour d’une de vos troupes.'} partir={(kind) => { setRendre(false); agir({ kind }); }} /> : null}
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

function Ordre({ c, actif, survoler, montrer }: { c: CombatState; actif: string | null; survoler: (u: string | null) => void; montrer: (u: string) => void }): ReactElement {
  const suite = c.order.slice(c.activeIndex).map((x) => findUnit(c, x)).filter((x): x is CombatUnit => Boolean(x?.alive));
  const apres = useMemo(() => ordreDuRoundSuivant(c), [c]);
  const maison = (x: CombatUnit): string | null => (x.side === 0 ? c.attacker : c.defender).player;
  return (
    <div className="tuile ordre" aria-label="Ordre de passage">
      <div className="round">
        Round
        <br />
        {Math.max(1, c.round)}
      </div>
      {suite.slice(0, 9).map((x) => (
        <Tete key={x.uid} u={x} maison={maison(x)} tete={x.uid === actif} marque={x.hasWaited ? 'sablier' : null} survoler={survoler} montrer={montrer} />
      ))}
      {suite.length < 9 ? (
        <>
          <div className="round doux" style={{ opacity: 0.6 }}>
            puis
            <br />
            {c.round + 1}
          </div>
          {apres.slice(0, 9 - suite.length).map((x) => (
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

function Cadran({ a, x, y, doigt }: { a: Apercu; x: number; y: number; doigt: boolean }): ReactElement {
  const pertes = a.pertesMax === 0 ? 'aucune perte' : a.pertesMin === a.pertesMax ? pluriel(a.pertesMax, 'perte') : `${a.pertesMin} à ${a.pertesMax} pertes`;
  /* au doigt, une ligne loin de la mêlée : une fiche près de la cible la cacherait, et la main avec */
  if (doigt)
    return (
      <div className={`tuile visee bande${y > innerHeight * 0.6 ? ' haut' : ''}`}>
        <h4>
          {a.tir ? 'Tirer sur' : 'Frapper'} {a.cible}
        </h4>
        <div className="petit">
          <b className="ton-rouge">{intervalle(a.min, a.max)}</b> dégâts, soit <b>{pertes}</b>
          {a.tir || a.angle === 'face' ? null : <b className="ton-vert"> · {NOMS_ANGLES[a.angle]}</b>}
          <span className={a.riposte ? 'ton-rouge' : 'ton-vert'}> · {a.riposte ? `riposte ${intervalle(...a.riposte)}` : 'sans riposte'}</span>
        </div>
        <div className="petit ton-or">{a.tir ? 'Touchez encore la cible pour tirer.' : 'Touchez encore pour frapper, ou une case voisine pour changer de côté.'}</div>
      </div>
    );
  const g = x + 290 > innerWidth ? x - 276 : x + 24;
  const h = Math.max(70, Math.min(innerHeight - 250, y - 60));
  return (
    <div className="tuile visee" style={{ transform: `translate(${g}px,${h}px)` }}>
      <h4>
        {a.tir ? 'Tirer sur' : 'Frapper'} {a.cible}
      </h4>
      <div className="gros">{intervalle(a.min, a.max)}</div>
      <div className="petit">
        dégâts, soit <b>{pertes}</b>
      </div>
      {!a.tir ? <div className={`petit ${a.angle === 'face' ? 'doux' : 'ton-vert'}`}>{NOMS_ANGLES[a.angle]}</div> : null}
      {a.mods.slice(0, 4).map((m) => (
        <div key={m.label} className={`petit ${m.bp >= 0 ? 'ton-vert' : 'ton-rouge'}`}>
          {m.label} {m.bp >= 0 ? '+' : ''}
          {Math.round(m.bp / 100)} %
        </div>
      ))}
      <div className={`petit ${a.riposte ? 'ton-rouge' : 'ton-vert'}`} style={{ marginTop: 4 }}>
        {a.riposte ? `Riposte : ${intervalle(...a.riposte)} dégâts` : 'Sans riposte'}
      </div>
    </div>
  );
}

function CadranMur({ c, mur, x, y, doigt }: { c: CombatState; mur: HexCoord; x: number; y: number; doigt: boolean }): ReactElement | null {
  const o = fortificationAt(c, mur);
  if (!o) return null;
  return (
    <div className={`tuile visee${doigt ? ` bande${y > innerHeight * 0.6 ? ' haut' : ''}` : ''}`} style={doigt ? undefined : { transform: `translate(${x + 290 > innerWidth ? x - 276 : x + 24}px,${Math.max(70, Math.min(innerHeight - 250, y - 60))}px)` }}>
      <h4>Frapper {nomDOuvrage(c, mur)}</h4>
      <div className="petit">
        Solidité <b>{nombre(o.hp ?? 0)}</b>
        {o.hpMax ? ` sur ${nombre(o.hpMax)}` : ''}
      </div>
      {doigt ? <div className="petit ton-or">Touchez encore pour frapper.</div> : null}
    </div>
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
  return (
    <Fenetre titre={d.namePlural} onFermer={fermer} large={560}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        <img src={`/img/creatures/${u.creature}.webp`} alt="" style={{ width: 170, height: 170, objectFit: 'contain', filter: 'drop-shadow(0 6px 10px #000)' }} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="stats petit">
            <div>Effectif <b>{u.count} / {u.startCount}</b></div>
            <div>Vie <b>{u.topHp} / {d.hp}</b></div>
            <div>Attaque <b>{u.attack}</b></div>
            <div>Défense <b>{u.defense}</b></div>
            <div>Vitesse <b>{u.speed}</b></div>
            <div>Initiative <b>{u.initiative}</b></div>
            {d.shooter ? <div>Traits <b>{u.shots}</b></div> : null}
            <div>Moral <b>{u.morale}</b></div>
            <div>Fortune <b>{u.fortune}</b></div>
            <div>Ripostes <b>{u.retaliationsLeft}</b></div>
          </div>
          {fx.length ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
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
      <hr className="filet" />
      <FicheCreature id={u.creature} />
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
