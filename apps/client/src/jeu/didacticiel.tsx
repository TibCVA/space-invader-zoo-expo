/** Le didacticiel à l'écran : Agathe dit quoi faire et pourquoi, une flèche montre où. Le programme est dans logique/didacticiel.ts. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import type { MapCoord } from '@auvergne/engine';
import { auDoigt, bilan, carnetNeuf, DERNIER_JOUR, enTete, estLaPartie, gestesDeBataille, LECONS, leconDeBataille, lire, noter, page, passer, premier, type Carnet, type Cible, type Geste, type Moment, type Page } from '../logique/didacticiel.js';
import { lireLocal } from '../state/persistence.js';
import { getState, useApp } from '../state/store.js';
import type { AppState } from '../state/types.js';
import { Bouton, Fenetre, Icon, sonner } from '../ui/bases.js';
import { magasin, utiliser } from '../ui/magasin.js';
import { Medaillon } from './dames.js';
import { insecable } from './ecrans.js';
import { regie, type EtatRegie } from './regie.js';

/* ───────────────── Le carnet, gardé sur l'appareil ───────────────── */

const CLEF = 'forez.didacticiel.v1';
function relire(): Carnet | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLEF) ?? 'null') as Partial<Carnet> | null;
    return c && typeof c.partie === 'string' ? { ...carnetNeuf(c.partie), ...c } : null;
  } catch {
    return null;
  }
}
const cahier = magasin<{ c: Carnet | null }>({ c: relire() });
function ecrire(c: Carnet | null): void {
  if (c === cahier.lire().c) return;
  cahier.poser({ c });
  try {
    if (c) localStorage.setItem(CLEF, JSON.stringify(c));
    else localStorage.removeItem(CLEF);
  } catch {
    /* navigation privée : la leçon vivra le temps de la page */
  }
}
const corriger = (f: (c: Carnet) => Carnet): void => { const { c } = cahier.lire(); if (c) ecrire(f(c)); };

/** Une partie de leçon est à l'écran, chez soi. */
export const enLecon = (s: AppState): boolean => !s.demo && s.enLigne === null && s.game !== null && estLaPartie(s.setup);
/** Agathe mène la leçon. */
export const leconEnCours = (s: AppState): boolean => { const { c } = cahier.lire(); return enLecon(s) && !c?.quitte && !c?.fini; };
/** La partie ouverte ou gardée sur l'appareil est une leçon : à reprendre, ou finie mais toujours jouable. */
export function leconGardee(): 'ouverte' | 'finie' | null {
  const s = getState();
  /* une partie en ligne ne prend pas la place de celle de l'appareil : la leçon y dort peut-être encore */
  const la = s.game && s.enLigne === null && !s.demo ? enLecon(s) && s.game.phase !== 'termine' : estLaPartie(lireLocal()?.setup ?? null);
  return la ? (cahier.lire().c?.fini ? 'finie' : 'ouverte') : null;
}
export const recommencerLeCarnet = (): void => ecrire(null);
export const rouvrirLeCarnet = (): void => corriger(({ quitte: _, ...c }) => c);

/* ───────────────── Ce qu'on voit ───────────────── */

const doigt = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
interface Boite { x: number; y: number; l: number; h: number }
const boite = (r: DOMRect): Boite => ({ x: r.left, y: r.top, l: r.width, h: r.height });
const enfler = (b: Boite, n: number): Boite => ({ x: b.x - n, y: b.y - n, l: b.l + 2 * n, h: b.h + 2 * n });
const commun = (a: Boite, b: Boite): number => Math.max(0, Math.min(a.x + a.l, b.x + b.l) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const borner = (v: number, a: number, b: number): number => Math.max(a, Math.min(Math.max(a, b), v));

const lettres = (t: string): string => t.toLowerCase().replace(/[^\p{L}]/gu, '');
const fenetre = (): Element | null => [...document.querySelectorAll('.voile:not(.clair)')].at(-1) ?? null;
/** Le premier élément que l'on peut vraiment toucher ; une fenêtre ouverte cache tout ce qui est derrière. */
function trouver(sel: string): HTMLElement | null {
  const f = fenetre();
  for (const un of sel.split(','))
    for (const e of document.querySelectorAll<HTMLElement>(un)) {
      if (f && !f.contains(e)) continue;
      const r = e.getBoundingClientRect();
      /* une fiche qui vient de s'ouvrir laisse encore passer le doigt : on ne la montre qu'une fois posée */
      if (r.width > 3 && r.height > 3 && getComputedStyle(e).pointerEvents !== 'none') return e;
    }
  return null;
}
/** Rien d'autre que la carte sous les yeux, et la carte est bien là. */
const surLaCarte = (): boolean => regie().etat.lire().lieu === 'carte' && !fenetre();
function montrable(g: Geste): boolean {
  if (g.si && !trouver(g.si)) return false;
  if (g.cible.quoi === 'case') return surLaCarte();
  const e = trouver(g.cible.sel);
  return e !== null && (g.sous === undefined || (e instanceof HTMLInputElement && Number(e.value) < g.sous));
}

/** Une case du pays, à l'écran : le milieu de la dalle et sa largeur. */
function dalle(at: MapCoord): { x: number; y: number; l: number } | null {
  const c = regie().carte;
  if (!c || !c.sousLesYeux(at)) return null;
  const p = c.ecran(c.point(at));
  const q = c.ecran(c.point({ col: at.col + 1, row: at.row }));
  return p && q ? { ...p, l: borner(Math.abs(q.x - p.x) * 1.5, 46, 130) } : null;
}

/** Où poser le doigt autour du milieu de la dalle, en demi-largeurs : au milieu d'abord, puis sur ce qui dépasse. */
const AUTOUR = [[0, 0], [0, -0.5], [0, -0.9], [-0.45, -0.4], [0.45, -0.4], [-0.7, 0], [0.7, 0], [0, 0.45], [-0.6, -1], [0.6, -1], [0, -1.4]] as const;
/** Un cavalier passe devant, un clocher dépasse : on vise l'endroit où le doigt prend bien ce qu'on montre. */
function justesse(c: Extract<Cible, { quoi: 'case' }>, p: { x: number; y: number; l: number }, avant: readonly [number, number]): readonly [number, number] {
  const carte = regie().carte;
  if (!carte) return avant;
  const at = carte.local(c.at);
  const pris = ([dx, dy]: readonly [number, number]): number => {
    const q = carte.ici.cibler(p.x + (dx * p.l) / 2, p.y + (dy * p.l) / 2);
    return !q ? 0 : c.uid && (q.heros?.uid ?? q.objet?.uid) === c.uid ? 2 : q.case.col === at.col && q.case.row === at.row ? 1 : 0;
  };
  if (pris(avant) === 2) return avant;
  return AUTOUR.find((a) => pris(a) === 2) ?? AUTOUR.find((a) => pris(a) === 1) ?? AUTOUR[0];
}

/* ───────────────── La flèche ───────────────── */

type Cote = 'haut' | 'bas' | 'gauche' | 'droite';
const TOURS: Record<Cote, number> = { haut: 0, droite: 90, bas: 180, gauche: 270 };
const OBSTACLES = '#barre-heros,#barre-vaincu,.fin>*,.fiche,.tresor,.troupe,.annonce,.cite-bas>*,.entete>*,.tete,.flanc>*,.outils>*,.suivi-q,.presentations,.combat button,.lecon';

/** Où se tient la cible en ce moment, pour que le panneau s'écarte. */
let visee: Boite | null = null;
/** et ce qui est écrit au bout de la flèche */
let dite: Boite | null = null;
/** Un point du pays caché sous un cadre de l'écran : on y toucherait le cadre, pas le pays. */
const couvert = (x: number, y: number): boolean => [0, -16, 16].some((d) => document.elementFromPoint(x, y + d)?.closest(OBSTACLES));
/** dans une fenêtre, on ne parle pas par-dessus ce qu'il faut lire */
const ECRITS = ':is(p,h2,h3,h4,button,summary,small,li,.prix,.cout)';
/** Combien cette boîte couvrirait de ce qui compte à l'écran ; au pied d'une fenêtre, ce sont les prix. */
const gene = (b: Boite, sauf: Element | null): number => [...document.querySelectorAll(fenetre() ? `.fenetre ${ECRITS}` : `${OBSTACLES},.fiche ${ECRITS}`)].reduce((s, e) => (sauf && e.contains(sauf) ? s : s + commun(b, boite(e.getBoundingClientRect())) * (e.closest('footer') ? 3 : 1)), 0);

function Fleche({ cible, mot, bavard }: { cible: Cible; mot: string; /** dans une fenêtre, l'étiquette parle à la place du panneau */ bavard: boolean }): ReactElement {
  const halo = useRef<HTMLElement>(null);
  const pointe = useRef<HTMLElement>(null);
  const dit = useRef<HTMLElement>(null);
  const clef = JSON.stringify(cible);
  useLayoutEffect(() => {
    let suivant = 0;
    let vu: Element | null = null;
    let cote: Cote | null = null;
    let n = 0;
    let ecart: readonly [number, number] = AUTOUR[0];
    let essai = -1e3;
    const cacher = (oui: boolean): void => { for (const r of [halo, pointe, dit]) if (r.current) r.current.style.visibility = oui ? 'hidden' : 'visible'; };
    const poser = (e: HTMLElement | null, x: number, y: number, reste = ''): void => { if (e) e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${reste}`; };
    const suivre = (): void => {
      suivant = requestAnimationFrame(suivre);
      const [L, H] = [innerWidth, innerHeight];
      let b: Boite | null = null;
      let rond = false;
      let ailleurs = 0;
      if (cible.quoi === 'bouton') {
        const e = trouver(cible.sel);
        if (e) {
          if (e !== vu) {
            vu = e;
            /* une ligne au bas d'une longue liste : on y descend, une fois ; une réglette, avec le compte qu'elle donne */
            const d = e.closest('.defile,.fiche');
            const bloc = (e instanceof HTMLInputElement && e.parentElement) || e;
            const [r, q] = [bloc.getBoundingClientRect(), d?.getBoundingClientRect()];
            if (q && (r.top < q.top || r.bottom > q.bottom)) bloc.scrollIntoView({ block: 'center', behavior: 'smooth' });
            if (halo.current) halo.current.style.borderRadius = `calc(${getComputedStyle(e).borderTopLeftRadius || '8px'} + 5px)`;
            /* le bouton dit déjà la même chose, ou la fiche a mieux à montrer dessous : la flèche suffit */
            dit.current?.classList.toggle('muet', !bavard && (lettres(e.innerText).includes(lettres(mot)) || e.closest('.fiche') !== null));
          }
          b = enfler(boite(e.getBoundingClientRect()), 5);
          const d = e.closest('.defile');
          if (d && d !== e) {
            const q = boite(d.getBoundingClientRect());
            const [haut, bas] = [Math.max(b.y, q.y), Math.min(b.y + b.h, q.y + q.h)];
            b = bas - haut < 24 ? null : { ...b, y: haut, h: bas - haut };
          }
          /* une annonce passe devant : on montrera le bouton quand on le verra */
          const bande = b && document.querySelector('.annonce');
          if (bande && commun({ x: b!.x + b!.l / 2 - 6, y: b!.y + b!.h / 2 - 6, l: 12, h: 12 }, boite(bande.getBoundingClientRect())) > 20) b = null;
        }
      } else if (surLaCarte()) {
        rond = true;
        vu = null;
        dit.current?.classList.toggle('muet', !mot);
        const loin = (oui: boolean): void => { dit.current?.classList.toggle('loin', oui); };
        const sol = dalle(cible.at);
        if (sol && performance.now() - essai > 180) { essai = performance.now(); ecart = justesse(cible, sol, ecart); }
        const p = sol && { ...sol, x: sol.x + (ecart[0] * sol.l) / 2, y: sol.y + (ecart[1] * sol.l) / 2 };
        const marge = { x: 34, haut: 74, bas: 120 };
        if (p && p.x > marge.x && p.x < L - marge.x && p.y > marge.haut && p.y < H - 40 && !couvert(p.x, p.y)) { loin(false); b = { x: p.x - p.l / 2, y: p.y - p.l * 0.29, l: p.l, h: p.l * 0.58 }; }
        else {
          /* hors de vue : la flèche se tient au bord, du bon côté */
          loin(true);
          const o = regie().carte?.cam.cible;
          const [dx, dy] = p ? [p.x - L / 2, p.y - H / 2] : [cible.at.col - (o?.x ?? 0), cible.at.row - (o?.z ?? 0)];
          const k = Math.min((L / 2 - Math.min(90, L * 0.12)) / Math.max(1, Math.abs(dx)), (H / 2 - marge.bas) / Math.max(1, Math.abs(dy)), p ? 0.7 : Infinity);
          ailleurs = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
          b = { x: L / 2 + dx * k - 20, y: H / 2 + dy * k - 20, l: 40, h: 40 };
          if (halo.current) halo.current.style.opacity = '0';
          visee = b;
          cacher(false);
          poser(pointe.current, b.x + 20, b.y + 20, ` rotate(${ailleurs}deg)`);
          const [l, h] = [dit.current?.offsetWidth ?? 0, dit.current?.offsetHeight ?? 0];
          dite = { x: borner(b.x + 20 - l / 2, 8, L - l - 8), y: borner(b.y + 20 + (dy > 0 ? -h - 46 : 46), 8, H - h - 8), l, h };
          poser(dit.current, dite.x, dite.y);
          return;
        }
      }
      visee = b;
      dite = null;
      if (!b) return cacher(true);
      if (halo.current) {
        halo.current.style.opacity = '';
        halo.current.style.width = `${b.l.toFixed(1)}px`;
        halo.current.style.height = `${b.h.toFixed(1)}px`;
        /* l'onde s'écarte d'autant de points autour d'une pastille que d'une longue barre */
        halo.current.style.setProperty('--ex', String(1 + 20 / b.l));
        halo.current.style.setProperty('--ey', String(1 + 20 / b.h));
        halo.current.classList.toggle('rond', rond);
        if (rond) halo.current.style.borderRadius = '50%';
      }
      poser(halo.current, b.x, b.y);
      const [l, h] = [dit.current?.offsetWidth ?? 0, dit.current?.offsetHeight ?? 0];
      const [cx, cy] = [b.x + b.l / 2, b.y + b.h / 2];
      const seule = l === 0;
      const ou = (c: Cote): Boite => {
        /* sans étiquette, c'est la flèche elle-même qui prend la place */
        if (seule) return c === 'gauche' ? { x: b.x - 46, y: cy - 16, l: 46, h: 32 } : c === 'droite' ? { x: b.x + b.l, y: cy - 16, l: 46, h: 32 } : { x: cx - 16, y: c === 'haut' ? b.y - 46 : b.y + b.h, l: 32, h: 46 };
        const x = c === 'gauche' ? b.x - 40 - l : c === 'droite' ? b.x + b.l + 40 : borner(cx - l / 2, 8, L - l - 8);
        const y = c === 'haut' ? b.y - 40 - h : c === 'bas' ? b.y + b.h + 40 : borner(cy - h / 2, 8, H - h - 8);
        return { x, y, l, h };
      };
      /* au-dessus de préférence ; sinon là où il y a de la place. On ne change de côté que si l'on y est forcé. */
      const perte = (c: Cote): number => { const m = ou(c); return 4 * (m.l * m.h - commun(m, { x: 4, y: 4, l: L - 8, h: H - 8 })) + gene(m, vu); };
      if (!cote || (n++ % 20 === 0 && perte(cote) > 1)) {
        const l4 = (['haut', 'bas', 'droite', 'gauche'] as const).map((c) => ({ c, p: perte(c) }));
        const mieux = l4.reduce((x, y) => (y.p < x.p - 1 ? y : x));
        if (!cote || mieux.p < perte(cote) * 0.6) cote = mieux.c;
      }
      const m = ou(cote);
      cacher(false);
      dite = seule ? m : { x: borner(m.x, 6, L - l - 6), y: borner(m.y, 6, H - h - 6), l, h };
      poser(dit.current, dite.x, dite.y);
      poser(pointe.current, cote === 'gauche' ? b.x : cote === 'droite' ? b.x + b.l : cx, cote === 'haut' ? b.y : cote === 'bas' ? b.y + b.h : cy, ` rotate(${TOURS[cote]}deg)`);
    };
    suivre();
    return () => {
      cancelAnimationFrame(suivant);
      visee = dite = null;
    };
  }, [clef, bavard]);
  return createPortal(
    <div className="vise" aria-hidden="true">
      <i className="vise-halo" ref={halo} />
      <i className="vise-fleche" ref={pointe}><svg viewBox="0 0 34 34" width={34} height={34}><path d="M11 2h12v13h8L17 32 3 15h8z" /></svg></i>
      <b className={`vise-mot${bavard ? ' bavard' : ''}${mot ? '' : ' muet'}`} ref={dit}>
        {bavard ? <img src="/img/portraits/agathe.webp" alt="" /> : null}
        <span>{insecable(auDoigt(mot, doigt))}</span>
        {cible.quoi === 'case' ? <em>Par là</em> : null}
      </b>
    </div>,
    document.body,
  );
}

/* ───────────────── Le panneau ───────────────── */

/** Pose le panneau là où il ne cache ni la cible, ni la barre du héros, ni la fin du tour ; il ne bouge que s'il gêne. */
function usePlace(clef: string): { cadre: React.RefObject<HTMLDivElement | null>; panneau: React.RefObject<HTMLElement | null> } {
  const cadre = useRef<HTMLDivElement>(null);
  const panneau = useRef<HTMLElement>(null);
  const la = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    let suivant = 0;
    let n = 0;
    let vu = '';
    let avant: Boite | null = null;
    let parti = 0;
    let pose = 0;
    /* le temps que la caméra arrive et que le panneau s'écarte, la flèche s'efface plutôt que de passer sur le texte */
    const attendre = (oui: boolean): void => { document.querySelector('.vise')?.classList.toggle('attend', oui); };
    const dessus = (p: HTMLElement): boolean => { const ici = boite(p.getBoundingClientRect()); return [visee, dite].some((b) => b !== null && commun(ici, b) > 0); };
    const placer = (): void => {
      const [c, p] = [cadre.current?.getBoundingClientRect(), panneau.current];
      if (!c || !p) return;
      const etroit = innerWidth <= 900 && innerHeight > 480;
      const murs = [...document.querySelectorAll(OBSTACLES)].map((e) => ({ b: enfler(boite(e.getBoundingClientRect()), 5), lourd: e.matches('#barre-heros,#barre-vaincu,.fin>*,.fiche,.cite-bas>*') })).filter((m) => m.b.l > 12 && m.b.h > 12);
      /* rien n'a bougé depuis la dernière fois : on ne remesure pas pour rien */
      const vue = [c.width, c.height, ...murs.map((m) => m.b), dite, visee].map((b) => (b && typeof b === 'object' ? `${b.x | 0},${b.y | 0},${b.l | 0},${b.h | 0}` : String(b))).join(' ');
      if (vue === vu) return attendre(performance.now() - pose < 700 && dessus(p));
      /* la carte glisse encore : on attend que la cible se pose, et l'on ne bouge qu'une fois */
      const bouge = la.current !== null && visee !== null && avant !== null && Math.hypot(visee.x - avant.x, visee.y - avant.y) > 6;
      avant = visee;
      if (!bouge) parti = 0;
      else if (performance.now() - (parti ||= performance.now()) < 450) return attendre(dessus(p));
      vu = vue;
      const cible = dite ? enfler(dite, 8) : null;
      const juste = visee ? enfler(visee, 12) : null;
      const cout = (b: Boite): number => murs.reduce((s, m) => s + commun(b, m.b) * (m.lourd ? 6 : 1), 0) + (juste ? commun(b, juste) * 40 : 0) + (cible ? commun(b, cible) * 20 : 0);
      const mesurer = (): { x: number; y: number; cout: number } => {
        const [l, h] = [p.offsetWidth, p.offsetHeight];
        const ici = la.current && { x: borner(la.current.x, c.left, c.right - l), y: borner(la.current.y, c.top, c.bottom - h) };
        if (ici && cout({ ...ici, l, h }) < 1) return { ...ici, cout: 0 };
        let mieux = { x: c.left, y: c.top, cout: Infinity };
        const bas = etroit && !document.querySelector('.hud.cite');
        for (let i = 0; i <= 24; i++)
          for (let j = 0; j <= 16; j++) {
            const x = c.left + ((c.width - l) * j) / 16;
            const y = c.top + ((c.height - h) * i) / 24;
            /* le coin en haut à gauche sur un grand écran ; au téléphone debout, sous le pouce */
            const k = cout({ x, y, l, h }) + 30 * j + 40 * (bas ? 24 - i : i);
            if (k < mieux.cout) mieux = { x, y, cout: k };
          }
        return { ...mieux, cout: cout({ ...mieux, l, h }) };
      };
      /* en grand, sinon plus étroit, sinon le geste seul */
      p.classList.remove('etroite', 'mince', 'efface');
      let m = mesurer();
      for (const forme of ['etroite', 'mince']) {
        if (m.cout <= 900) break;
        p.classList.remove('etroite');
        p.classList.add(forme);
        m = mesurer();
      }
      if (m.cout > 5000) p.classList.add('efface');
      la.current = m;
      p.classList.toggle('au-sol', m.y + p.offsetHeight > c.bottom - 130);
      p.style.transform = `translate(${Math.round(m.x - c.left)}px,${Math.round(m.y - c.top)}px)`;
      pose = performance.now();
      attendre(dessus(p));
    };
    placer();
    const ne = performance.now();
    const tour = (): void => {
      suivant = requestAnimationFrame(tour);
      /* un écran qui vient de s'ouvrir finit de se poser : on y regarde de plus près */
      if (performance.now() - n < (performance.now() - ne < 700 ? 45 : 140)) return;
      n = performance.now();
      placer();
    };
    tour();
    return () => {
      cancelAnimationFrame(suivant);
      attendre(false);
    };
  }, [clef]);
  return { cadre, panneau };
}

const Coche = (): ReactElement => <Icon name="valider" size={18} />;

function Panneau({ p, g, tete, appris, quitter }: { p: Page; g: Geste; tete: string; appris: string | null; quitter: () => void }): ReactElement {
  /* la raison se dit une fois, au premier geste ; au téléphone, elle laisse ensuite la place */
  const bref = g !== p.gestes.at(-1) || (g.suite !== undefined && /:[2-9]$/.test(g.suite));
  const { cadre, panneau } = usePlace(`${p.id}:${g.texte}`);
  const cible = g.cible;
  return (
    <div className="eleve-cadre" ref={cadre}>
      <aside className={`tuile eleve${bref ? ' bref' : ''}`} aria-live="polite" ref={panneau} data-lecon={p.id}>
        <img className="tete-e" src="/img/portraits/agathe.webp" alt="Agathe" />
        <div className="dit">
          <small className="ou-ca">{tete}</small>
          <h4>{p.titre}</h4>
          <p className="petit raison">{insecable(p.pourquoi)}</p>
          <p className="a-faire" key={g.texte}><Icon name="chevron" size={17} /><span>{insecable(auDoigt(g.texte, doigt))}</span></p>
        </div>
        <div className="barre">
          <Bouton taille="mini" genre="nu" classe="quitter-lecon" onClick={quitter}>Quitter la leçon</Bouton>
          <span />
          {p.genre === 'fin' ? null : <Bouton taille="mini" genre="nu" classe="passer-lecon" onClick={() => corriger((c) => passer(c, p.id, getState().game!.turn))}>Passer</Bouton>}
          {g.suite ? <Bouton taille="mini" genre="or" classe="suite-lecon" son="page" onClick={() => corriger((c) => lire(c, g.suite!))}>Suite</Bouton> : cible.quoi === 'case' ? <Bouton taille="mini" classe="montrer-lecon" icone="oeil" onClick={() => regie().regarder(cible.at)}>Où ça&nbsp;?</Bouton> : null}
        </div>
        {appris ? <p className="acquis" key={appris}><Coche /> {appris}</p> : null}
      </aside>
    </div>
  );
}

/* ───────────────── La leçon ───────────────── */

function observer(s: AppState, e: Pick<EtatRegie, 'lieu' | 'cite' | 'combat'>, c: Carnet | null): Moment | null {
  const { game: g, world, localPlayer } = s;
  if (!enLecon(s) || !g || !world || !localPlayer) return null;
  const vide = { g, monde: world, moi: localPlayer, h: null, but: s.pathPreview?.to ?? null, lieu: e.lieu, cite: e.lieu === 'cite' ? e.cite : null, combat: e.combat, ordres: s.commands, carnet: c ?? carnetNeuf(g.id) };
  const choisi = s.selection?.kind === 'heros' ? g.heroes[s.selection.uid] : undefined;
  const h = choisi && choisi.owner === localPlayer && choisi.downUntilTurn <= g.turn ? choisi : premier(vide);
  const m = { ...vide, h };
  return { ...m, carnet: noter(m.carnet, m) };
}

const REFERMER: Geste = { texte: 'C’est tout pour ici. Refermez.', mot: 'Refermez', cible: { quoi: 'bouton', sel: '.fenetre .fermer' } };
/** les fenêtres où une leçon a conduit */
const menes = new WeakSet<Element>();

/** Le premier geste que l'écran sait montrer, relu plusieurs fois par seconde : une fenêtre qui s'ouvre change la flèche. */
function useGeste(l: readonly Geste[] | null): { g: Geste | null; bavard: boolean } {
  const [etat, poser] = useState<{ g: Geste | null; bavard: boolean }>({ g: null, bavard: false });
  const lu = useRef<string | null>(null);
  useEffect(() => {
    /* la leçon a mené dans cette fenêtre, et n'y a plus rien à montrer : on indique la sortie */
    let dedans = false;
    let vide = 0;
    const voir = (): void => {
      const f = fenetre();
      let g = l?.find(montrable) ?? null;
      dedans = f !== null && (dedans || g !== null || menes.has(f));
      if (dedans && f) menes.add(f);
      vide = g || !dedans ? 0 : vide + 1;
      if (vide > 7 && l && trouver('.fenetre .fermer')) g = REFERMER;
      const quoi = lu.current;
      if (g?.lu) lu.current = g.lu;
      else if (quoi && !f) {
        lu.current = null;
        corriger((c) => lire(c, quoi));
      }
      const bavard = fenetre() !== null;
      poser((a) => (a.g === g && a.bavard === bavard ? a : { g, bavard }));
    };
    voir();
    const t = setInterval(voir, 120);
    return () => clearInterval(t);
  }, [l]);
  return etat;
}

export function Didacticiel({ nouvellePartie }: { nouvellePartie: () => void }): ReactElement | null {
  const s = useApp((x) => x);
  const e = utiliser(regie().etat, (x) => x);
  const c = utiliser(cahier, (x) => x.c);
  const [quitte, demander] = useState(false);
  const m = useMemo(() => observer(s, e, c), [s.game, s.world, s.setup, s.localPlayer, s.enLigne, s.demo, s.selection, s.pathPreview, s.commands, e.lieu, e.cite, e.combat, c]);
  const muet = !m || m.carnet.quitte || m.carnet.fini || s.game?.phase === 'termine';
  useEffect(() => { if (m && !muet) ecrire(m.carnet); }, [m, muet]);

  /* ce qui vient d'être appris se coche au passage */
  const [appris, dire] = useState<string | null>(null);
  const connues = useRef<{ partie: string; faites: Carnet['faites'] } | null>(null);
  useEffect(() => {
    if (!m) return;
    const avant = connues.current;
    connues.current = m.carnet;
    if (avant?.partie !== m.carnet.partie || avant.faites === m.carnet.faites) return;
    const l = LECONS.filter((x) => m.carnet.faites[x.id] !== undefined && avant.faites[x.id] === undefined).at(-1);
    if (!l || muet) return;
    dire(l.appris);
    sonner('recrutement');
  }, [m]);
  useEffect(() => { if (!appris) return; const t = setTimeout(() => dire(null), 3200); return () => clearTimeout(t); }, [appris]);

  const aMoi = Boolean(m && m.g.activePlayer === m.moi);
  const la = !muet && aMoi && !e.chargement && !e.prelude && !e.bilan && !e.passation && !e.fin && !e.scene && e.lieu !== 'combat' && e.lieu !== 'menu';
  const fete = la && !e.occupe && m!.g.turn > DERNIER_JOUR;
  /* pendant une marche, la page d'avant reste : on ne lit pas en courant */
  const garde = useRef<Page | null>(null);
  const neuve = useMemo(() => (la && !fete && m ? page(m) : null), [m, la, fete]);
  if (!e.occupe || !la) garde.current = neuve;
  const p = la && !fete ? garde.current : null;
  const calme = Boolean(p) && !e.occupe && !quitte;
  const { g, bavard } = useGeste(calme && p ? p.gestes : null);
  const dernier = useRef<Geste | null>(null);
  if (g && p?.gestes.includes(g)) dernier.current = g;
  const montre = p ? (dernier.current && p.gestes.includes(dernier.current) ? dernier.current : p.gestes.at(-1)!) : null;

  /* la caméra va voir, une fois par endroit, si l'endroit n'est pas déjà bien en vue */
  const at = calme && g?.cible.quoi === 'case' ? g.cible.at : null;
  const alle = useRef('');
  const ou = at && p ? `${m!.g.turn}:${p.id}:${at.col}:${at.row}` : '';
  useEffect(() => {
    if (!at || !ou || alle.current === ou) return;
    let n = 0;
    const t = setInterval(() => {
      const d = dalle(at);
      const loin = !d || d.x < innerWidth * 0.16 || d.x > innerWidth * 0.8 || d.y < innerHeight * 0.24 || d.y > innerHeight * 0.66 || couvert(d.x, d.y);
      if (loin && n % 5 === 0) regie().regarder(at);
      /* à l'ouverture d'une partie, la caméra bouge encore : on vérifie deux secondes et demie, puis elle est au joueur */
      if (++n > 9) { alle.current = ou; clearInterval(t); }
    }, 260);
    /* il touche la carte, et la caméra est à lui ; mais pas avant d'avoir vu l'endroit */
    const lacher = (x: PointerEvent): void => { if (n > 0 && x.target instanceof HTMLCanvasElement) { alle.current = ou; clearInterval(t); } };
    addEventListener('pointerdown', lacher);
    return () => { clearInterval(t); removeEventListener('pointerdown', lacher); };
  }, [ou]);

  /* la carte de visite du rival couvrirait la première leçon, qui le présente à sa façon */
  useEffect(() => { if (!muet && e.presentation) regie().seRetirer(); }, [muet, e.presentation]);

  /* avant la première bataille, on conseille de la mener soi-même */
  const livrer = !muet && e.prelude !== null && m !== null && !gestesDeBataille(m.ordres, m.carnet.lus).has('frapper') && !e.occupe;

  if (!m) return null;
  if (quitte) return <Quitter fermer={() => demander(false)} />;
  if (fete) return <Fete c={m.carnet} ordres={m.ordres} nouvelle={nouvellePartie} />;
  if (livrer) return <AuPrelude />;
  if (!p || !montre) return null;
  return (
    <>
      {bavard ? null : <Panneau p={p} g={montre} tete={enTete(m.g, p)} appris={appris} quitter={() => demander(true)} />}
      {calme && g && g.mot ? <Fleche cible={g.cible} mot={bavard ? g.texte : g.mot} bavard={bavard} /> : null}
    </>
  );
}

const LIVRER: Cible = { quoi: 'bouton', sel: '#livrer:not(:disabled)' };
function AuPrelude(): ReactElement | null {
  const l = useMemo<readonly Geste[]>(() => [{ texte: '', mot: '', cible: LIVRER }], []);
  const { g } = useGeste(l);
  return g ? <Fleche cible={g.cible} mot="" bavard={false} /> : null;
}

function Quitter({ fermer }: { fermer: () => void }): ReactElement {
  return (
    <Fenetre
      titre="On arrête la leçon ?"
      icone={<Icon name="livre" size={34} />}
      large={520}
      onFermer={fermer}
      pied={
        <>
          <Bouton id="quitter-la-lecon" genre="nu" onClick={() => { fermer(); corriger((c) => ({ ...c, quitte: true })); }}>Quitter la leçon</Bouton>
          <Bouton genre="or" onClick={fermer}>On continue</Bouton>
        </>
      }
    >
      <div className="mot-de-la-fin">
        <img className="medaillon agathe-ronde" src="/img/portraits/agathe.webp" alt="Agathe" />
        <p>La partie continue, sans moi pour vous souffler. Si je vous manque, touchez « Apprendre à jouer » à l’accueil : on reprendra ici.</p>
      </div>
    </Fenetre>
  );
}

/* ───────────────── En bataille ───────────────── */

/** Deux lignes au bas du champ, une chose à la fois ; on les touche pour passer. */
export function LeconAuCombat(): ReactElement | null {
  const s = useApp((x) => x);
  const e = utiliser(regie().etat, (x) => x);
  const c = utiliser(cahier, (x) => x.c);
  const m = useMemo(() => observer(s, e, c), [s.game, s.commands, e.lieu, e.combat, c]);
  const calme = Boolean(m) && !m!.carnet.quitte && !m!.carnet.fini && e.lieu === 'combat' && !e.occupe && !e.bilan && !e.prelude && !e.chargement && !e.scene;
  const l = calme ? leconDeBataille(m!) : null;
  const lu = l?.lu;
  useEffect(() => {
    if (!lu) return;
    if (lu === 'auto') {
      const t = setInterval(() => { if (document.querySelector('[aria-label="Combat automatique"][aria-pressed=true]')) corriger((x) => lire(x, lu)); }, 150);
      return () => clearInterval(t);
    }
    const t = setTimeout(() => corriger((x) => lire(x, lu)), 9000);
    return () => clearTimeout(t);
  }, [lu]);
  if (!l) return null;
  return (
    <>
      <button type="button" className={`tuile lecon lecon-agathe${l.sel ? ' haute' : ''}`} aria-live="polite" key={l.id} data-lecon={l.id} onClick={() => { sonner('page'); corriger((x) => (l.lu ? lire(x, l.lu) : passer(x, `bataille:${l.id}`, m!.g.turn))); }}>
        <img className="medaillon agathe-ronde" src="/img/portraits/agathe.webp" alt="Agathe" />
        <span className="conte">{insecable(auDoigt(l.texte, doigt))}</span>
        <Icon name="fermer" size={16} />
      </button>
      {l.sel ? <Fleche cible={{ quoi: 'bouton', sel: l.sel }} mot="" bavard={false} /> : null}
    </>
  );
}

/** Dans la fenêtre d'avant bataille : mener la première soi-même, puis savoir que l'autre bouton existe. */
export function motDAvantBataille(): { titre: string; texte: string; retenir: () => void } | null {
  const { c } = cahier.lire();
  const faits = gestesDeBataille(getState().commands, []);
  if (!faits.has('frapper')) return { titre: 'Celle-ci, vous la menez', texte: 'Livrez bataille : je vous soufflerai quoi faire, une chose à la fois. Ils sont peu nombreux, et pas très réveillés.', retenir: () => undefined };
  if (c?.lus.includes('rapide')) return null;
  return { titre: 'Deux façons de faire', texte: 'Livrer bataille, c’est mieux quand c’est serré. Contre trois manants, « Résolution rapide » règle l’affaire d’un coup, avec les mêmes règles.', retenir: () => corriger((x) => lire(x, 'rapide')) };
}

/* ───────────────── La petite fête ───────────────── */

function Fete({ c, ordres, nouvelle }: { c: Carnet; ordres: Moment['ordres']; nouvelle: () => void }): ReactElement {
  const b = useMemo(() => bilan(c, ordres), [c, ordres]);
  const finir = (): void => ecrire({ ...c, fini: true });
  useEffect(() => sonner('niveau'), []);
  return (
    <Fenetre
      titre="Vous savez jouer"
      icone={<Icon name="banniere" size={38} />}
      large={760}
      pied={
        <>
          <Bouton id="lecon-nouvelle" onClick={() => { finir(); nouvelle(); }}>Nouvelle partie</Bouton>
          <Bouton id="lecon-continuer" genre="or" icone="epee" onClick={finir}>Continuer cette partie</Bouton>
        </>
      }
    >
      <div className="fete">
        <div className="fete-tete">
          <img className="medaillon agathe-ronde" src="/img/portraits/agathe.webp" alt="Agathe" />
          <div>
            <p className="replique">«&nbsp;Quinzième matin, et le château est toujours debout. Je n’ai plus rien à vous apprendre. Enfin si, mais il faudrait payer.&nbsp;»</p>
            <p className="petit doux">Tout ce que vous avez bâti, pris et recruté est à vous : la partie continue où elle en est.</p>
          </div>
          <Medaillon de="mimi" taille={76} />
        </div>
        <div className="fete-listes">
          {[{ t: 'Sur la carte et au château', l: b.carte }, { t: 'En bataille', l: b.bataille }].map((x) => (x.l.length ? (
            <section key={x.t} className="tuile">
              <h4>{x.t}</h4>
              <ul>{x.l.map((y) => <li key={y}><Coche /> {y}</li>)}</ul>
            </section>
          ) : null))}
        </div>
      </div>
    </Fenetre>
  );
}
