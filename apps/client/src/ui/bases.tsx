/** Les pièces de l'interface : boutons, fenêtres, vignettes, infobulles. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CREATURES, HEROES } from '@auvergne/content';
import { REGLES_DU_JOUR, RESOURCE_KEYS, creatureDef } from '@auvergne/engine';
import type { ArmyStack, CreatureId, HeroId, ResourceKey, Resources } from '@auvergne/engine';
import { Icon } from '@auvergne/ui';
import { eveillerAudio, jouerEffet, type CleEffet, type OptionsEffet } from '../landing/audio-bridge.js';
import { capacite } from '../logique/mots.js';
import { blasonDe, livreeDe } from './blason.js';
import { nombre } from '../screens/format.js';
import { getState } from '../state/store.js';

const style = (v: Record<string, string | number>): CSSProperties => v as CSSProperties;

export function sonner(s: CleEffet, options?: OptionsEffet): void {
  eveillerAudio();
  jouerEffet(s, options);
}

/* ── Infobulles ──────────────────────────────────────────────────────────── */

/**
 * Pose une infobulle sur n'importe quel élément : au survol de la souris, ou au
 * doigt maintenu. Rend les attributs à étaler sur l'élément.
 */
export interface Bulle {
  onPointerEnter(e: React.PointerEvent): void;
  onPointerLeave(): void;
  onPointerDown(e: React.PointerEvent): void;
  onPointerUp(): void;
  onContextMenu(e: React.MouseEvent): void;
}
let montrer: (c: ReactNode, x: number, y: number) => void = () => undefined;
/** l'élément qui porte la bulle : s'il quitte l'écran, elle le suit */
let porteur: Element | null = null;
let minuteur = 0;
let doigt = false;
export function cacherBulle(): void {
  clearTimeout(minuteur);
  montrer(null, 0, 0);
}
export function bulle(contenu: ReactNode | (() => ReactNode)): Bulle {
  const lire = (): ReactNode => (typeof contenu === 'function' ? contenu() : contenu);
  const viser = (e: React.PointerEvent, delai: number): void => {
    const el = e.currentTarget;
    clearTimeout(minuteur);
    minuteur = window.setTimeout(() => {
      if (!el.isConnected) return;
      porteur = el;
      const r = el.getBoundingClientRect();
      montrer(lire(), r.left + r.width / 2, r.top);
    }, delai);
  };
  return {
    onPointerEnter: (e) => {
      if (e.pointerType === 'mouse') viser(e, 260);
    },
    onPointerLeave: cacherBulle,
    onPointerDown: (e) => {
      doigt = e.pointerType !== 'mouse';
      if (doigt) viser(e, 420);
      else cacherBulle();
    },
    onPointerUp: () => {
      clearTimeout(minuteur);
      if (doigt) minuteur = window.setTimeout(() => montrer(null, 0, 0), 1400);
    },
    onContextMenu: (e) => e.preventDefault(),
  };
}
export function HoteDeBulle(): ReactElement | null {
  const [b, poser] = useState<{ c: ReactNode; x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    montrer = (c, x, y) => poser(c ? { c, x, y } : null);
    return () => {
      montrer = () => undefined;
    };
  }, []);
  useEffect(() => {
    if (!b) return;
    const t = setInterval(() => {
      if (porteur && !porteur.isConnected) poser(null);
    }, 120);
    return () => clearInterval(t);
  }, [b]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !b) return;
    const { offsetWidth: l, offsetHeight: h } = el;
    const x = Math.max(8, Math.min(innerWidth - l - 8, b.x - l / 2));
    const y = b.y - h - 10 < 8 ? Math.min(innerHeight - h - 8, b.y + 62) : b.y - h - 10;
    el.style.transform = `translate(${x}px,${y}px)`;
  });
  return b
    ? createPortal(
        <div className="bulle" ref={ref} role="tooltip">
          {b.c}
        </div>,
        document.body,
      )
    : null;
}

/* ── Boutons ─────────────────────────────────────────────────────────────── */

export function Bouton(p: {
  children: ReactNode;
  onClick?: () => void;
  genre?: 'or' | 'rouge' | 'nu' | '';
  taille?: 'mini' | 'grand' | '';
  icone?: string;
  touche?: string;
  inactif?: boolean | string;
  son?: CleEffet;
  classe?: string;
  aide?: ReactNode;
  id?: string;
}): ReactElement {
  const raison = typeof p.inactif === 'string' ? p.inactif : null;
  const aide = raison ?? p.aide;
  return (
    <button
      type="button"
      id={p.id}
      className={`btn ${p.genre ?? ''} ${p.taille ?? ''} ${p.classe ?? ''}`}
      disabled={p.inactif === true}
      aria-disabled={raison ? true : undefined}
      onClick={() => {
        cacherBulle();
        if (raison) return sonner('alerte');
        sonner(p.son ?? 'clic');
        p.onClick?.();
      }}
      {...(aide ? bulle(aide) : {})}
    >
      {p.icone ? <Icon name={p.icone} size={22} /> : null}
      {p.children}
      {p.touche ? <span className="touche">{p.touche}</span> : null}
    </button>
  );
}

export function Icone(p: { nom: string; /** peinture à montrer à la place du pictogramme */ image?: string; titre: string; /** son nom écrit dessous, en un mot */ mot?: string; aide?: ReactNode; touche?: string; onClick?: () => void; presse?: boolean; inactif?: boolean; point?: number | string | null; id?: string }): ReactElement {
  return (
    <button
      type="button"
      id={p.id}
      className="icone"
      aria-label={p.titre}
      aria-pressed={p.presse}
      disabled={p.inactif}
      onClick={() => {
        cacherBulle();
        sonner('clic');
        p.onClick?.();
      }}
      {...bulle(
        <>
          <strong>
            {p.titre}
            {p.touche ? <span className="raccourci">{` (${p.touche})`}</span> : null}
          </strong>
          {p.aide}
        </>,
      )}
    >
      {p.image ? <img src={p.image} alt="" draggable={false} /> : <Icon name={p.nom} size={28} />}
      {p.mot ? <span className="mot">{p.mot}</span> : null}
      {p.point ? <span className="point">{p.point}</span> : null}
    </button>
  );
}

export function Interrupteur(p: { oui: boolean; onChange: (v: boolean) => void; children: ReactNode }): ReactElement {
  return (
    <div
      className="inter"
      role="switch"
      tabIndex={0}
      aria-checked={p.oui}
      onClick={() => {
        sonner('clic');
        p.onChange(!p.oui);
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          p.onChange(!p.oui);
        }
      }}
    >
      <i />
      <span>{p.children}</span>
    </div>
  );
}

export function Curseur(p: { min?: number; max: number; valeur: number; onChange: (v: number) => void; nom: string }): ReactElement {
  const min = p.min ?? 0;
  const k = p.max > min ? ((p.valeur - min) / (p.max - min)) * 100 : 0;
  return <input type="range" aria-label={p.nom} min={min} max={p.max} value={p.valeur} style={style({ '--k': `${k}%` })} onChange={(e) => p.onChange(Number(e.target.value))} />;
}

export function Onglets<T extends string>(p: { liste: readonly { id: T; nom: ReactNode }[]; actif: T; onChange: (t: T) => void }): ReactElement {
  return (
    <div className="onglets" role="tablist">
      {p.liste.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === p.actif}
          onClick={() => {
            sonner('page');
            p.onChange(o.id);
          }}
        >
          {o.nom}
        </button>
      ))}
    </div>
  );
}

/* ── Fenêtres ────────────────────────────────────────────────────────────── */

const pileFenetres: symbol[] = [];
export const fenetreOuverte = (): boolean => pileFenetres.length > 0;

export function Fenetre(p: { titre: ReactNode; children: ReactNode; pied?: ReactNode; onFermer?: () => void; /** toucher à côté ne la ferme pas : ce qu'on y tape serait perdu */ tenace?: boolean; large?: number; icone?: ReactNode; /** ancrée en bas, la scène reste visible */ basse?: boolean }): ReactElement {
  const fermer = useRef(p.onFermer);
  fermer.current = p.onFermer;
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const moi = Symbol('fenetre');
    pileFenetres.push(moi);
    const avant = document.activeElement as HTMLElement | null;
    boite.current?.focus();
    const touche = (e: KeyboardEvent): void => {
      if (pileFenetres[pileFenetres.length - 1] !== moi) return;
      if (e.key === 'Escape' && fermer.current) {
        e.stopImmediatePropagation();
        fermer.current();
      }
      /* Entrée vaut pour le bouton doré, tant qu'on n'est pas sur un autre bouton */
      if (e.key === 'Enter' && boite.current && !(document.activeElement instanceof HTMLButtonElement) && !(document.activeElement instanceof HTMLTextAreaElement)) {
        const b = boite.current.querySelector<HTMLButtonElement>('footer .btn.or:not(:disabled),.devis .btn.or:not(:disabled)');
        if (b) {
          e.preventDefault();
          e.stopImmediatePropagation();
          b.click();
        }
      }
      if (e.key === 'Tab' && boite.current) {
        const l = [...boite.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]')];
        if (!l.length) return;
        const d = e.shiftKey ? l[0]! : l[l.length - 1]!;
        if (document.activeElement === d || !boite.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? l[l.length - 1]! : l[0]!).focus();
        }
      }
    };
    addEventListener('keydown', touche);
    return () => {
      removeEventListener('keydown', touche);
      pileFenetres.splice(pileFenetres.indexOf(moi), 1);
      avant?.focus?.();
    };
  }, []);
  return createPortal(
    <div
      className={`voile${p.basse ? ' basse' : ''}`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !p.tenace) p.onFermer?.();
      }}
    >
      <div ref={boite} tabIndex={-1} className="cadre fenetre" role="dialog" aria-modal="true" style={style({ '--l': `${p.large ?? 640}px`, outline: 'none' })}>
        <div className="fond" />
        <header>
          {p.icone}
          <h2>{p.titre}</h2>
          {p.onFermer ? (
            <button
              type="button"
              className="fermer"
              aria-label="Fermer"
              onClick={() => {
                sonner('clic');
                p.onFermer?.();
              }}
            >
              ✕
            </button>
          ) : null}
        </header>
        <div className="corps defile">{p.children}</div>
        {p.pied ? <footer>{p.pied}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

/* ── Ressources ──────────────────────────────────────────────────────────── */

export const NOMS_RESSOURCES: Record<ResourceKey, string> = { ecus: 'Écus', bois: 'Bois', granit: 'Granit', fer: 'Fer', sel: 'Sel', essence: 'Essence sylvestre', filDor: 'Fil d’or' };
export const RESSOURCES: readonly ResourceKey[] = RESOURCE_KEYS;

export function Ressource(p: { clef: ResourceKey; valeur: number; manque?: boolean; signe?: boolean }): ReactElement {
  return (
    <span className={`res${p.manque ? ' manque' : ''}`} title={NOMS_RESSOURCES[p.clef]}>
      <Icon name={`ressource_${p.clef}`} size={20} />
      {p.signe && p.valeur > 0 ? '+' : ''}
      {nombre(p.valeur)}
    </span>
  );
}

export function Cout(p: { cout: Partial<Resources>; avoir?: Resources; signe?: boolean }): ReactElement {
  const l = RESSOURCES.filter((k) => p.cout[k]);
  return <span className="cout">{l.length ? l.map((k) => <Ressource key={k} clef={k} valeur={p.cout[k]!} signe={p.signe} manque={p.avoir ? p.avoir[k] < p.cout[k]! : false} />) : <span className="doux">Gratuit</span>}</span>;
}

/* ── Créatures ───────────────────────────────────────────────────────────── */

export const imgCreature = (id: CreatureId): string => `/img/creatures/${id}.webp`;

export function FicheCreature(p: { id: CreatureId; compte?: number }): ReactElement {
  if (!CREATURES[p.id]) return <span>{p.id}</span>;
  const d = creatureDef(p.id, getState().game ?? { regles: REGLES_DU_JOUR });
  return (
    <div style={{ minWidth: 220 }}>
      <strong>
        {p.compte ? `${nombre(p.compte)} ` : ''}
        {(p.compte ?? 1) > 1 ? d.namePlural : d.name}
      </strong>
      <div className="doux petit">
        Rang {d.tier}
        {d.upgraded ? ' amélioré' : ''}
        {d.flying ? ' · vole' : ''}
        {d.shooter ? ` · tire (${d.shots ?? 0})` : ''}
      </div>
      <div className="stats petit" style={{ gridTemplateColumns: '1fr 1fr', margin: '5px 0' }}>
        <div>
          Attaque <b>{d.attack}</b>
        </div>
        <div>
          Défense <b>{d.defense}</b>
        </div>
        <div>
          Dégâts{' '}
          <b>
            {d.dmgMin}–{d.dmgMax}
          </b>
        </div>
        <div>
          Vie <b>{d.hp}</b>
        </div>
        <div>
          Vitesse <b>{d.speed}</b>
        </div>
        <div>
          Initiative <b>{d.initiative}</b>
        </div>
      </div>
      {d.abilities.map((a) => {
        const c = capacite(a);
        return (
          <div key={a.kind} className="petit">
            <span className="ton-or">{c.nom} :</span> {c.texte}
          </div>
        );
      })}
    </div>
  );
}

export function Creature(p: { pile: ArmyStack | null; choisi?: boolean; onClick?: () => void; taille?: number; classe?: string; aide?: ReactNode; cible?: string }): ReactElement {
  const s = p.pile && p.pile.count > 0 ? p.pile : null;
  const d = s ? CREATURES[s.creature] : null;
  const classe = `crea ${s ? '' : 'vide'} ${d?.faction ?? ''} ${p.choisi ? 'choisi' : ''} ${p.classe ?? ''}`;
  const st = p.taille ? style({ '--t': `${p.taille}px` }) : undefined;
  const dedans = s ? (
    <>
      <img src={imgCreature(s.creature)} alt={d?.name ?? s.creature} draggable={false} decoding="async" />
      {d?.upgraded ? <span className="up">★</span> : null}
      <b>{s.count > 9999 ? `${Math.floor(s.count / 1000)}k` : s.count}</b>
    </>
  ) : null;
  const aides = s ? bulle(p.aide ?? <FicheCreature id={s.creature} compte={s.count} />) : p.aide ? bulle(p.aide) : {};
  return p.onClick ? (
    <button type="button" className={classe} style={st} data-cible={p.cible} aria-label={s && d ? `${s.count} ${d.namePlural}` : 'Emplacement vide'} onClick={() => p.onClick?.()} {...aides}>
      {dedans}
    </button>
  ) : (
    <span className={classe} style={st} {...aides}>
      {dedans}
    </span>
  );
}

export function Armee(p: { piles: readonly (ArmyStack | null)[]; choisi?: number | null; onClick?: (i: number) => void; taille?: number }): ReactElement {
  return (
    <div className="armee" style={p.taille ? style({ '--t': `${p.taille}px` }) : undefined}>
      {Array.from({ length: 7 }, (_, i) => (
        <Creature key={i} pile={p.piles[i] ?? null} choisi={p.choisi === i} onClick={p.onClick ? () => p.onClick!(i) : undefined} />
      ))}
    </div>
  );
}

/* ── Héros et bannières ──────────────────────────────────────────────────── */

export const couleurDe = (id: string | null | undefined): string => blasonDe(id).champ;
export const imgHeros = (def: HeroId): string => `/img/portraits/${def}.webp`;

export function Portrait(p: { heros: HeroId; niveau?: number; couleur?: string; taille?: number; onClick?: () => void; aide?: ReactNode; onDouble?: () => void }): ReactElement {
  const d = HEROES[p.heros];
  const st = style({ ...(p.taille ? { '--t': `${p.taille}px` } : {}), ...(p.couleur ? { '--c': p.couleur } : {}) });
  const dedans = (
    <>
      <img src={imgHeros(p.heros)} alt={d?.name ?? p.heros} draggable={false} decoding="async" />
      {p.niveau ? <span className="niv">{p.niveau}</span> : null}
    </>
  );
  const a = p.aide ? bulle(p.aide) : {};
  return p.onClick ? (
    <button type="button" className="portrait" style={st} aria-label={d?.name} onClick={p.onClick} onDoubleClick={p.onDouble} {...a}>
      {dedans}
    </button>
  ) : (
    <span className="portrait" style={st} {...a}>
      {dedans}
    </span>
  );
}

/** L'écu d'une maison ; pâli quand elle est tombée. */
export function Fanion(p: { de: string | null; tombe?: boolean }): ReactElement {
  return <i className={`fanion${p.tombe ? ' tombe' : ''}`} style={style(livreeDe(p.de))} />;
}

export function Jauge(p: { valeur: number; max: number; couleur?: string }): ReactElement {
  const k = p.max > 0 ? Math.max(0, Math.min(100, (p.valeur / p.max) * 100)) : 0;
  return (
    <div className="jauge">
      <i style={style({ '--k': `${k}%`, ...(p.couleur ? { '--cj': p.couleur } : {}) })} />
    </div>
  );
}

export { Icon, style };
