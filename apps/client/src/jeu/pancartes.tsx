/**
 * « Et ça, c'est quoi ? » : une pancarte sur chaque lieu en vue, le temps de tenir Alt ou jusqu'à ce qu'on relâche le
 * bouton. Le nom, et d'un coup d'œil ce qu'il y reste à faire ; ce qui est fait s'efface à demi.
 */
import { useEffect, useRef, type ReactElement } from 'react';
import { etatDuLieu, vueDesLieux, type GameState, type HeroInstance, type MapObjectKind, type PlayerId, type WorldMap } from '@auvergne/engine';
import { etatEnMots } from '../logique/etat-en-mots.js';
import { ficheDeLaCite, ficheDuLieu, TONS_DIFFICULTE } from '../screens/estimation.js';
import { regie } from './regie.js';

/** Les plus attendus d'abord : quand la place manque, ce sont les autres qui se taisent. */
const RANG: Partial<Record<MapObjectKind, number>> = { ville: 0, sceau: 1, maison_tresor: 1, village: 2, artefact: 3, quete: 3, mine: 4, demeure: 4, banque: 4 };
const HAUT = 24;

interface Pancarte {
  readonly uid: string;
  readonly nom: string;
  readonly ton: string;
  readonly signe: string;
  readonly rang: number;
  readonly large: number;
}

function ecrire(g: GameState, monde: WorldMap, moi: PlayerId, h: HeroInstance | null, uids: readonly string[]): Pancarte[] {
  const vue = vueDesLieux(g, monde, moi);
  const regard = { moi, fog: g.players[moi]?.fog ?? null, cols: monde.cols, heros: h };
  return uids.flatMap((uid) => {
    const o = g.objects[uid];
    const e = o && etatDuLieu(g, monde, o, moi, h, vue);
    if (!o || !e) return [];
    const cite = g.towns[String(o.data['townUid'])];
    const f = cite ? ficheDeLaCite(g, cite, regard) : ficheDuLieu(g, o, regard);
    const fini = (e.statut === 'fait' || e.statut === 'revient') && e.de !== moi;
    const peril = !fini && e.de !== moi && f.difficulte && f.difficulte !== 'inconnue' ? TONS_DIFFICULTE[f.difficulte] : null;
    const ton = fini ? 'fini' : (peril ?? etatEnMots(g, o, e, h?.uid ?? null)?.ton ?? 'neutre');
    const signe = e.statut === 'fait' && fini ? '✓ ' : e.statut === 'revient' && fini ? '⧗ ' : peril ? '⚔ ' : '';
    return [{ uid, nom: f.titre, ton, signe, rang: (RANG[o.kind] ?? 5) + (fini ? 10 : 0), large: (f.titre.length + signe.length) * 7.2 + 20 }];
  });
}

export function Pancartes({ g, monde, moi, h, telephone }: { g: GameState; monde: WorldMap; moi: PlayerId; h: HeroInstance | null; telephone: boolean }): ReactElement {
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mises = new Map<string, { p: Pancarte; e: HTMLElement }>();
    let ecrites = new Map<string, Pancarte>();
    let prochaine = 0;
    let appel = 0;
    const image = (t: number): void => {
      appel = requestAnimationFrame(image);
      const c = regie().carte;
      if (!c || !boite.current) return;
      const places = c.enVue();
      const parUid = new Map(places.map((x) => [x.uid, x]));
      /* qui parle se décide quatre fois par seconde ; où il parle, à chaque image */
      if (t > prochaine) {
        prochaine = t + 250;
        const neuves = places.filter((x) => !ecrites.has(x.uid)).map((x) => x.uid);
        for (const p of ecrire(g, monde, moi, h, neuves)) ecrites.set(p.uid, p);
        const prises: { x: number; y: number; l: number }[] = [];
        const garder = new Set<string>();
        const dit = [...ecrites.values()].filter((p) => parUid.has(p.uid)).sort((a, b) => a.rang - b.rang || Number(mises.has(b.uid)) - Number(mises.has(a.uid)));
        for (const p of dit) {
          if (garder.size >= (telephone ? 18 : 42)) break;
          const { x, y } = parUid.get(p.uid)!;
          if (prises.some((q) => Math.abs(q.x - x) < (q.l + p.large) / 2 + 4 && Math.abs(q.y - y) < HAUT + 2)) continue;
          prises.push({ x, y, l: p.large });
          garder.add(p.uid);
        }
        for (const [uid, m] of mises)
          if (!garder.has(uid)) {
            m.e.remove();
            mises.delete(uid);
          }
        for (const uid of garder) {
          if (mises.has(uid)) continue;
          const p = ecrites.get(uid)!;
          const e = document.createElement('span');
          e.className = `pancarte ${p.ton}`;
          e.textContent = p.signe + p.nom;
          boite.current.append(e);
          mises.set(uid, { p, e });
        }
      }
      for (const [uid, { e }] of mises) {
        const q = parUid.get(uid);
        if (q) e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`;
      }
    };
    appel = requestAnimationFrame(image);
    return () => {
      cancelAnimationFrame(appel);
      for (const { e } of mises.values()) e.remove();
      ecrites = new Map();
    };
  }, [g, monde, moi, h, telephone]);
  return <div className="pancartes" ref={boite} aria-hidden />;
}
