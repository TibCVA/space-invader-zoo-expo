/** La mini-carte : le pays connu, les châteaux, les héros, les combats, et ce que regarde la caméra. */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fogAt, type GameState, type HeroInstance, type PlayerId, type WorldMap } from '@auvergne/engine';
import { mondeDeLEtage, partieDeLEtage } from '../carte/etages.js';
import { finesseMini, MARGE } from '../carte/parchemin.js';
import { renderForezMinimap } from '../landing/minimap.js';
import { LIBELLES_DIFFICULTE, sousTitreDe, TONS_DIFFICULTE } from '../screens/estimation.js';
import { Bouton, couleurDe, Fanion, Fenetre, Icon, imgHeros, style } from '../ui/bases.js';
import { useTelephone, utiliser } from '../ui/magasin.js';
import { arriveesDe, ficheDuRepere, poser, reperesDe, toucher, type Pose, type Repere } from './reperes.js';
import { regie } from './regie.js';

interface Vue {
  g: GameState;
  monde: WorldMap;
  moi: PlayerId;
  /** le héros que l'on mène */
  heros: HeroInstance | null;
}
/** Un survol, un appui, ou le clic qui suit : le clic ne dit pas partout si c'était un doigt. */
type Geste = React.PointerEvent | React.MouseEvent;
/** Un point de la carte, en cases, et ce qui s'y trouve. */
interface Point {
  x: number;
  y: number;
  r: Repere | null;
}

/** La même vue, réduite à l'étage que l'on regarde : c'est elle que l'on dessine. Les fiches, elles, lisent la partie entière. */
function useEtage(v: Vue): Vue {
  const etage = utiliser(regie().etat, (e) => e.etage);
  const { g, monde, moi, heros } = v;
  return useMemo(() => {
    const ici = partieDeLEtage(g, monde, etage);
    return { g: ici, monde: mondeDeLEtage(monde, etage), moi, heros: heros && (ici.heroes[heros.uid] ?? null) };
  }, [g, monde, moi, heros, etage]);
}

/** Connaît-on un passage vers l'autre étage ? Avant cela, on n'en dit rien. */
export const connaitEnBas = (g: GameState, monde: WorldMap, moi: PlayerId): boolean => monde.dessous !== undefined && Object.values(g.objects).some((o) => o.data['portail'] === true && fogAt(g, moi, monde, o.at) > 0);

/** L'échelle : on regarde l'autre étage, et l'on revient. */
export function Echelle({ g, monde, moi, large = false }: Pick<Vue, 'g' | 'monde' | 'moi'> & { large?: boolean }): ReactElement | null {
  const etage = utiliser(regie().etat, (e) => e.etage);
  if (!connaitEnBas(g, monde, moi) && !etage) return null;
  const nom = etage ? 'En-Haut' : 'En-Bas';
  return (
    <button type="button" className={`echelle${large ? ' large' : ''}`} aria-label={etage ? 'Regarder le pays du dessus' : 'Regarder le Pays d’En-Bas'} title={`${etage ? 'Le pays du dessus' : 'Le Pays d’En-Bas'} (B)`} onClick={() => void regie().changerDEtage()}>
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={etage ? 'M3 17H17M10 13V3M5.5 7.5L10 3L14.5 7.5' : 'M3 3H17M10 7V17M5.5 12.5L10 17L14.5 12.5'} />
      </svg>
      {nom}
    </button>
  );
}

/* ───────────────── Les dessins ───────────────── */

/** Une tour et ses trois merlons, de gauche à droite. */
const tour = (x0: number, x1: number, haut: number, dent: number): string => {
  const c = (x1 - x0) / 5;
  return `V${haut}h${c}v${dent}h${c}v${-dent}h${c}v${dent}h${c}v${-dent}h${c}`;
};
/** Dessinés dans un carré de 24 : le trait se cerne de sombre, puis d'un filet clair, et tient sur l'herbe comme sur le parchemin. */
const CHATEAU = `M-12 11${tour(-12, -5.6, -3.6, 2.4)}V1.6h1.4${tour(-4.2, 4.2, -9, 2.8)}V1.6h1.4${tour(5.6, 12, -3.6, 2.4)}V11Z`;
const BOURG = `M-11.5 11V1.5L-7.4 -3L-3.6 1${tour(-3.6, 3.6, -9.5, 3)}V1L7.4 -3L11.5 1.5V11Z`;
const PORTE = 'M-2.5 11V6.6a2.5 2.5 0 0 1 5 0V11Z';
const LAMES = 'M-8.6 -9.4L6.6 6.8M8.6 -9.4L-6.6 6.8';
const GARDES = 'M2.4 8L8 2.4M-2.4 8L-8 2.4M6.6 6.8L9.4 9.8M-6.6 6.8L-9.4 9.8';
const ETOILE = 'M0 -10.5L2.9 -3.8L10.2 -3.2L4.7 1.6L6.4 8.7L0 4.9L-6.4 8.7L-4.7 1.6L-10.2 -3.2L-2.9 -3.8Z';
/** La stèle des bornes, et la pierre levée : l'une est taillée, l'autre non. */
const STELE = 'M-6 10V-3a6 6 0 0 1 12 0V10Z';
const PIERRE = 'M-7.5 10.5L-5.5 -3L-1 -11L4.5 -8L7.5 10.5Z';
const NUIT = '#0a0704';
const PASSAGES: ReadonlySet<Repere['sorte']> = new Set<Repere['sorte']>(['borne', 'pierre', 'descente', 'remontee']);

function Dessin({ p, clef }: { p: Pose; clef: string }): ReactElement {
  const { r, t } = p;
  const c = r.de ? couleurDe(r.de) : '#c3c8cc';
  const k = t / 12;
  if (r.sorte === 'bien') return <rect x={p.x - t} y={p.y - t} width={t * 2} height={t * 2} rx="1" fill={c} stroke={NUIT} strokeWidth="1.2" />;
  if (r.sorte === 'combat' && !r.pres) return <circle cx={p.cx} cy={p.cy} r={t} fill="#e4553c" stroke={NUIT} strokeWidth="1.1" />;
  if (r.sorte === 'combat')
    return (
      <g transform={`translate(${p.cx} ${p.cy}) scale(${t / 9})`} fill="none" strokeLinecap="round">
        <path d={LAMES + GARDES} stroke={NUIT} strokeWidth="6" />
        <path d={LAMES} stroke={r.vif ? '#ff4a2e' : '#d5705c'} strokeWidth="3" />
        <path d={GARDES} stroke={r.vif ? '#ffe2a0' : '#d3c3a4'} strokeWidth="2.6" />
      </g>
    );
  if (r.sorte === 'borne' || r.sorte === 'pierre') {
    const [forme, fond] = r.sorte === 'borne' ? [STELE, '#5fd0ff'] : [PIERRE, '#c39bff'];
    return (
      <g transform={`translate(${p.cx} ${p.cy}) scale(${k * 1.1})`} strokeLinejoin="round">
        <path d={forme} stroke={NUIT} strokeWidth="6" />
        <path d={forme} fill={fond} stroke="#fff" strokeWidth="2" />
        {r.garde ? <circle cx="8" cy="-8" r="4.6" fill="#e4553c" stroke={NUIT} strokeWidth="2" /> : null}
      </g>
    );
  }
  if (r.sorte === 'descente' || r.sorte === 'remontee')
    return (
      <g transform={`translate(${p.cx} ${p.cy}) scale(${k * 1.1})`} strokeLinecap="round" strokeLinejoin="round">
        <circle r="10.5" fill={NUIT} stroke={NUIT} strokeWidth="5" />
        <circle r="10.5" fill={r.sorte === 'descente' ? '#2a1c4a' : '#bfe4ff'} stroke="#ffb648" strokeWidth="2.6" />
        <path d="M0 -6V5M-5 0.5L0 6L5 0.5" transform={r.sorte === 'remontee' ? 'rotate(180)' : undefined} fill="none" stroke={r.sorte === 'descente' ? '#ffd35c' : '#1d3f66'} strokeWidth="3.4" />
        {r.garde ? <circle cx="9" cy="-9" r="4.6" fill="#e4553c" stroke={NUIT} strokeWidth="2" /> : null}
      </g>
    );
  if (r.sorte === 'insigne')
    return (
      <g transform={`translate(${p.cx} ${p.cy}) scale(${k * 1.15})`} strokeLinejoin="round">
        <path d={ETOILE} fill={r.de ? c : '#ffd35c'} stroke={NUIT} strokeWidth="5.4" />
        <path d={ETOILE} fill={r.de ? c : '#ffd35c'} stroke="#fff3cf" strokeWidth="1.6" />
      </g>
    );
  if (r.sorte !== 'heros') {
    const forme = r.sorte === 'cite' ? CHATEAU : BOURG;
    const filet = r.mien ? '#ffe9a8' : r.de ? '#ffffff' : '#f0ead8';
    return (
      <g transform={`translate(${p.cx} ${p.cy}) scale(${k})`} strokeLinejoin="round">
        <path d={forme} stroke={NUIT} strokeWidth={7.4} />
        <path d={forme} fill={c} stroke={filet} strokeWidth={r.mien ? 3.6 : 2.4} />
        <path d={forme} fill={c} />
        <path d={PORTE} fill={NUIT} opacity="0.85" />
      </g>
    );
  }
  /* un héros : son portrait dans une épingle, la pointe sur la case où il se tient */
  const cadre = r.mien ? '#ffd35c' : '#ff3b28';
  const a = Math.atan2(p.y - p.cy, p.x - p.cx);
  const bord = (d: number): string => `${p.cx + Math.cos(a + d) * t * 0.96} ${p.cy + Math.sin(a + d) * t * 0.96}`;
  const pointe = `M${bord(-0.62)}L${p.x} ${p.y}L${bord(0.62)}Z`;
  return (
    <g>
      {r.vif ? (
        <g transform={`translate(${p.x} ${p.y})`} fill="none">
          <circle className="onde" r={t * 1.5} stroke="#fff1b8" strokeWidth="2" />
        </g>
      ) : null}
      <g stroke={NUIT} strokeWidth="4.4" strokeLinejoin="round" fill={NUIT}>
        <path d={pointe} />
        <circle cx={p.cx} cy={p.cy} r={t} />
      </g>
      <path d={pointe} fill={cadre} stroke={cadre} strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx={p.cx} cy={p.cy} r={t} fill={cadre} />
      <circle cx={p.cx} cy={p.cy} r={t * 0.87} fill={c} />
      <clipPath id={clef}>
        <circle cx={p.cx} cy={p.cy} r={t * 0.72} />
      </clipPath>
      <image href={imgHeros(r.def ?? '')} x={p.cx - t * 1.02} y={p.cy - t * 0.84} width={t * 2.04} height={t * 2.04} preserveAspectRatio="xMidYMin slice" clipPath={`url(#${clef})`} />
    </g>
  );
}

/* ───────────────── Le pays ───────────────── */

/** Le fond : le relief là où l'on est passé, la vieille carte à l'encre ailleurs. */
function peindreFond(cv: HTMLCanvasElement, monde: WorldMap, fog: Uint8Array | undefined, papier: HTMLCanvasElement | null): void {
  const c = cv.getContext('2d')!;
  const { width: w, height: h } = cv;
  c.imageSmoothingQuality = 'high';
  c.drawImage(renderForezMinimap(monde), 0, 0, w, h);
  /** un calque d'une case par pixel, agrandi en douceur à la taille de la carte */
  const calque = (couleur: string, garder: (f: number) => boolean): HTMLCanvasElement => {
    const petit = document.createElement('canvas');
    petit.width = monde.cols;
    petit.height = monde.rows;
    const pc = petit.getContext('2d')!;
    const im = pc.createImageData(monde.cols, monde.rows);
    for (let i = 0; i < monde.cols * monde.rows; i++) im.data[i * 4 + 3] = garder(fog ? fog[i]! : 2) ? 255 : 0;
    pc.putImageData(im, 0, 0);
    const grand = document.createElement('canvas');
    grand.width = w;
    grand.height = h;
    const gc = grand.getContext('2d')!;
    gc.drawImage(petit, 0, 0, w, h);
    gc.globalCompositeOperation = 'source-in';
    gc.fillStyle = couleur;
    gc.fillRect(0, 0, w, h);
    return grand;
  };
  c.drawImage(calque('rgba(20,18,24,.16)', (f) => f === 1), 0, 0);
  const inconnu = calque('#a98c5c', (f) => f === 0);
  if (papier) {
    const E = finesseMini(monde);
    const k = w / (monde.cols * E);
    const ic = inconnu.getContext('2d')!;
    ic.globalCompositeOperation = 'source-atop';
    ic.imageSmoothingQuality = 'high';
    ic.drawImage(papier, -MARGE * E * k, -MARGE * E * k, papier.width * k, papier.height * k);
  }
  /* la feuille se tient un peu au-dessus du pays : son ombre en dessine le bord */
  c.shadowColor = '#1a0d02';
  c.shadowBlur = w / 60;
  c.drawImage(inconnu, 0, 0);
}

/** Le pays et ses repères, à la taille que lui donne la page. `vers` reçoit chaque survol et chaque toucher. */
function Pays({ g, monde, moi, heros, vise, vers }: Vue & { vise?: Point | null; vers: (p: Point | null, e: Geste) => void }): ReactElement {
  const boite = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const cadre = useRef<SVGGElement>(null);
  const [{ w, h }, mesurer] = useState({ w: 0, h: 0 });
  const [papier, setPapier] = useState<HTMLCanvasElement | null>(null);
  const clef = useId();
  /* masquée au téléphone, elle ne mesure rien : rien ne se peint pour personne */
  useEffect(() => {
    const o = new ResizeObserver(([e]) => mesurer({ w: Math.round(e!.contentRect.width), h: Math.round(e!.contentRect.height) }));
    o.observe(boite.current!);
    return () => o.disconnect();
  }, []);
  const fog = g.players[moi]?.fog;
  useEffect(() => {
    if (!w || !h) return;
    const cv = toile.current!;
    const dpr = Math.min(3, devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    peindreFond(cv, monde, fog, papier);
  }, [monde, fog, papier, w, h]);
  /* ce que regarde la caméra : sous les repères, qu'il ne cache jamais */
  useEffect(() => {
    if (!w) return;
    const suivre = (): void => {
      const cam = regie().carte?.cam;
      if (!cam) return;
      setPapier(regie().carte!.miniParchemin);
      const k = w / monde.cols;
      const [l, p] = [cam.recul * 0.62 * cam.camera.aspect * k, cam.recul * 0.72 * k];
      cadre.current?.setAttribute('transform', `translate(${cam.cible.x * k} ${cam.cible.z * k}) rotate(${(-cam.azimut * 180) / Math.PI})`);
      for (const r of cadre.current?.children ?? []) for (const [n, v] of [['x', -l / 2], ['y', -p / 2], ['width', l], ['height', p]] as const) r.setAttribute(n, String(v));
    };
    suivre();
    const t = setInterval(suivre, 120);
    return () => clearInterval(t);
  }, [w, monde]);
  const reperes = useMemo(() => (w ? reperesDe(g, monde, moi, heros) : []), [g, monde, moi, heros, w > 0]);
  const echelle = w > 260 ? 1.35 : w > 180 ? 1 : 0.8;
  const poses = useMemo(() => poser(reperes, monde.cols, monde.rows, w, h, echelle), [reperes, monde, w, h, echelle]);
  const doigt = useRef(false);
  const lire = (e: Geste): void => {
    if ('pointerType' in e) doigt.current = e.type === 'click' ? doigt.current : e.pointerType !== 'mouse';
    const b = e.currentTarget.getBoundingClientRect();
    const [x, y] = [((e.clientX - b.left) / b.width) * w, ((e.clientY - b.top) / b.height) * h];
    const r = toucher(poses, x, y, doigt.current ? 8 : 2);
    vers({ x: (x / w) * monde.cols, y: (y / h) * monde.rows, r }, e);
  };
  return (
    <div ref={boite} className="pays-mini" style={style({ '--forme': `${monde.cols}/${monde.rows}` })} role="img" aria-label="Carte du pays connu" onPointerDown={lire} onPointerMove={lire} onClick={lire} onPointerLeave={(e) => vers(null, e)}>
      <canvas ref={toile} />
      <svg viewBox={`0 0 ${w || 1} ${h || 1}`} aria-hidden="true">
        <g ref={cadre} fill="none">
          <rect rx="2" stroke="#000a" strokeWidth="3.6" />
          <rect rx="2" stroke="#fff6da" strokeWidth="1.5" fill="#fff6da1f" />
        </g>
        {vise?.r ? arriveesDe(g, monde, moi, vise.r).map((a) => (
          <path key={`${a.x},${a.y}`} className="passage-mini" style={{ stroke: vise.r!.sorte === 'borne' ? '#5fd0ff' : '#c39bff' }} d={`M${(vise.x / monde.cols) * w} ${(vise.y / monde.rows) * h}L${(a.x / monde.cols) * w} ${(a.y / monde.rows) * h}`} />
        )) : null}
        {poses.map((p) => (
          <Dessin key={p.r.uid} p={p} clef={`${clef}${p.r.uid}`} />
        ))}
        {vise ? <circle className="visee-mini" cx={(vise.x / monde.cols) * w} cy={(vise.y / monde.rows) * h} r="9" /> : null}
      </svg>
    </div>
  );
}

/** Ce que l'on sait de ce repère : la même fiche que sur la carte, en trois lignes. */
function Dit({ g, monde, moi, heros, r }: Vue & { r: Repere }): ReactNode {
  const f = ficheDuRepere(g, monde, moi, heros, r);
  if (!f) return null;
  const nature = sousTitreDe(f);
  return (
    <>
      <strong>{f.titre}</strong>
      {nature || f.proprietaire ? (
        <div className="petit doux">
          {nature}
          {f.proprietaire && !(r.mien && r.sorte === 'heros') ? <> <Fanion de={f.proprietaire.id} /> {r.mien ? 'à vous' : f.proprietaire.nom}</> : null}
        </div>
      ) : null}
      {PASSAGES.has(r.sorte) ? <div className="petit">{f.notes[0]}</div> : null}
      {f.piles.length && !r.mien ? <div className="petit">{f.piles.slice(0, 3).map((p) => `${p.quantite} ${p.nom}`).join(', ')}</div> : null}
      {f.difficulte && f.difficulte !== 'inconnue' ? <span className={`puce ${TONS_DIFFICULTE[f.difficulte]}`}>{LIBELLES_DIFFICULTE[f.difficulte]}</span> : null}
    </>
  );
}

function allerA(p: Point): void {
  const cam = regie().carte?.cam;
  cam?.interrompre();
  cam?.placer(p.x, p.y);
}

/** Celle du coin de l'écran : on y promène la caméra, on y lit ce que l'on survole. */
export function MiniCarte({ agrandir, ...v }: Vue & { agrandir: () => void }): ReactElement {
  const ici = useEtage(v);
  const [dit, dire] = useState<{ r: Repere; x: number; y: number } | null>(null);
  const attente = useRef(0);
  useEffect(() => () => clearTimeout(attente.current), []);
  const vers = (p: Point | null, e: Geste): void => {
    if (e.type === 'click' || !('pointerType' in e)) return;
    if (p && (e.type === 'pointerdown' || e.buttons)) allerA(p);
    const r = p?.r ?? null;
    /* la bulle se tient à gauche de la carte : elle n'en couvre rien */
    dire(r ? { r, x: e.currentTarget.getBoundingClientRect().left, y: e.clientY } : null);
    clearTimeout(attente.current);
    if (r && e.pointerType !== 'mouse') attente.current = window.setTimeout(() => dire(null), 2600);
  };
  return (
    <div className="tuile minicarte">
      <Pays {...ici} vers={vers} />
      <Echelle {...v} />
      <button type="button" className="agrandir" aria-label="Ouvrir la grande carte" title="Grande carte (M)" onClick={agrandir}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="#ffe3a0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6" />
        </svg>
      </button>
      {dit ? createPortal(<div className="bulle" style={{ left: 'auto', right: innerWidth - dit.x + 14, top: Math.min(innerHeight - 140, Math.max(8, dit.y - 40)), maxWidth: 260 }}><Dit {...v} r={dit.r} /></div>, document.body) : null}
    </div>
  );
}

/* ───────────────── La grande carte ───────────────── */

const LEGENDE: readonly (readonly [Partial<Repere> & Pick<Repere, 'sorte'>, number, string])[] = [
  [{ sorte: 'cite', mien: true }, 11, 'Vos châteaux'],
  [{ sorte: 'cite' }, 10, 'Autres châteaux'],
  [{ sorte: 'bourg' }, 9, 'Bourgs'],
  [{ sorte: 'combat', pres: true, vif: true }, 7.5, 'Combat gagnable'],
  [{ sorte: 'combat', pres: true }, 7, 'Combat trop fort'],
  [{ sorte: 'combat' }, 3.4, 'Combat lointain'],
  [{ sorte: 'borne' }, 9.5, 'Bornes'],
  [{ sorte: 'pierre' }, 9.5, 'Pierres jumelles'],
  [{ sorte: 'descente' }, 9.5, 'Vers l’En-Bas'],
  [{ sorte: 'insigne' }, 8, 'Sceaux et trésor'],
  [{ sorte: 'bien', mien: true }, 4, 'Mines, lieux tenus'],
  [{ sorte: 'bien' }, 4, 'Mines à prendre'],
];

function Legende({ moi, heros, enBas, jumelles }: { moi: PlayerId; heros: HeroInstance | null; enBas: boolean; jumelles: boolean }): ReactElement {
  return (
    <ul className="legende-c">
      {heros ? (
        <li>
          <img src={imgHeros(heros.def)} alt="" /> Votre héros
        </li>
      ) : null}
      <li>
        <svg viewBox="-15 -15 30 30" width="30" height="30" aria-hidden="true">
          <path d="M-7 0L0 13.4L7 0M-7 -4a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" fill={NUIT} stroke={NUIT} strokeWidth="5" strokeLinejoin="round" />
          <path d="M-7 0L0 13L7 0Z" fill="#ff3b28" />
          <circle cy="-4" r="6.6" fill="#5b6472" stroke="#ff3b28" strokeWidth="3" />
        </svg>
        Héros d’un rival
      </li>
      {LEGENDE.filter(([r]) => (enBas || r.sorte !== 'descente') && (jumelles || r.sorte !== 'pierre')).map(([r, t, nom]) => (
        <li key={nom}>
          <svg viewBox="-15 -15 30 30" width="30" height="30" aria-hidden="true">
            <Dessin clef="" p={{ x: 0, y: 0, cx: 0, cy: 0, t, autres: [], r: { uid: '', x: 0, y: 0, poids: 2, pres: false, vif: false, mien: false, de: r.mien ? moi : null, ...r } }} />
          </svg>
          {nom}
        </li>
      ))}
    </ul>
  );
}

/** En grand, dans une fenêtre : au doigt, on touche pour savoir et l'on retouche pour s'y rendre ; à la souris, un clic y mène. */
export function GrandeCarte({ fermer, ...v }: Vue & { fermer: () => void }): ReactElement {
  const ici = useEtage(v);
  const [vise, viser] = useState<Point | null>(null);
  /* au doigt, pas de survol : on touche une fois pour savoir, une fois pour partir */
  const [doigt, auDoigt] = useState(useTelephone());
  /* téléphone couché : le pays, tout en hauteur, garde une taille lisible et se fait défiler ; il s'ouvre sur le héros */
  const cadre = useRef<HTMLDivElement>(null);
  const [defile, defiler] = useState(false);
  useLayoutEffect(() => {
    const c = cadre.current!;
    defiler(c.scrollHeight > c.clientHeight + 8);
    if (ici.heros) c.scrollTop = ((ici.heros.at.row + 0.5) / ici.monde.rows) * c.scrollHeight - c.clientHeight / 2;
    viser(null);
  }, [ici.monde]);
  const partir = (p: Point): void => {
    allerA(p);
    fermer();
  };
  const vers = (p: Point | null, e: Geste): void => {
    /* c'est le clic qui décide : un doigt qui fait défiler la carte ne va nulle part */
    if (e.type !== 'click') {
      if (!('pointerType' in e)) return;
      auDoigt(e.pointerType !== 'mouse');
      if (e.pointerType === 'mouse') viser(p?.r ? { x: p.r.x, y: p.r.y, r: p.r } : null);
      return;
    }
    if (!p) return;
    if (!doigt) partir(p);
    else if (vise && (p.r ? p.r.uid === vise.r?.uid : !vise.r && Math.hypot(p.x - vise.x, p.y - vise.y) < 6)) partir(vise);
    else viser(p.r ? { x: p.r.x, y: p.r.y, r: p.r } : p);
  };
  /* un pays plus large que haut a besoin d'une fenêtre plus large */
  const large = ici.monde.cols > ici.monde.rows ? 980 : 700;
  return (
    <Fenetre titre={ici.monde.dessous === undefined ? 'Le pays connu' : 'Le Pays d’En-Bas'} icone={<Icon name="carte" size={28} />} large={large} onFermer={fermer}>
      <div className="grande-c" style={style({ '--forme': `${ici.monde.cols}/${ici.monde.rows}`, '--place': `${large - 250}px` })}>
        <Echelle {...v} large />
        <div className="cadre-c" ref={cadre}>
          <Pays {...ici} vise={vise} vers={vers} />
        </div>
        <div className="cote-c" aria-live="polite">
          {vise ? (
            <div className="dit-c">
              <div>{vise.r ? <Dit {...v} r={vise.r} /> : <strong>{ici.g.players[v.moi]?.fog[Math.floor(vise.y) * v.monde.cols + Math.floor(vise.x)] ? (ici.monde.dessous === undefined ? 'Un coin de lande' : 'Un coin de galerie') : 'Terres inconnues'}</strong>}</div>
              {doigt ? <Bouton genre="or" taille="mini" onClick={() => partir(vise)}>Aller voir</Bouton> : null}
            </div>
          ) : (
            <p className="petit doux">{doigt ? `${defile ? 'Faites glisser la carte. ' : ''}Touchez un lieu pour savoir, encore pour aller voir.` : 'Survolez un lieu pour savoir ce que c’est, cliquez pour aller voir.'}</p>
          )}
          <Legende moi={v.moi} heros={v.heros} enBas={connaitEnBas(v.g, v.monde, v.moi)} jumelles={Object.values(v.g.objects).some((o) => o.kind === 'monolithe')} />
        </div>
      </div>
    </Fenetre>
  );
}
