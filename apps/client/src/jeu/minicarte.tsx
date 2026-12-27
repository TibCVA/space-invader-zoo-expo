/** La mini-carte : le pays connu, les bannières, et ce que regarde la caméra. */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { GameState, PlayerId, WorldMap } from '@auvergne/engine';
import { finesseMini, MARGE } from '../carte/parchemin.js';
import { proprietaireLieu } from '../carte/pavois.js';
import { renderForezMinimap } from '../landing/minimap.js';
import { couleurDe } from '../ui/bases.js';
import { regie } from './regie.js';

export function MiniCarte({ g, monde, moi }: { g: GameState; monde: WorldMap; moi: PlayerId }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  const fond = useRef<HTMLCanvasElement | null>(null);
  const etat = useRef({ g, moi });
  etat.current = { g, moi };
  const E = finesseMini(monde);
  const [papier, setPapier] = useState<HTMLCanvasElement | null>(null);
  /* sur téléphone elle est masquée : rien ne se peint pour personne */
  const [montree, setMontree] = useState(false);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setMontree(e!.contentRect.width > 0));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!montree) return;
    const cv = document.createElement('canvas');
    cv.width = Math.round(monde.cols * E);
    cv.height = Math.round(monde.rows * E);
    fond.current = cv;
    const c = cv.getContext('2d')!;
    c.imageSmoothingEnabled = true;
    c.drawImage(renderForezMinimap(monde), 0, 0, cv.width, cv.height);
    const fog = g.players[moi]?.fog;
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
      grand.width = cv.width;
      grand.height = cv.height;
      const gc = grand.getContext('2d')!;
      gc.drawImage(petit, 0, 0, cv.width, cv.height);
      gc.globalCompositeOperation = 'source-in';
      gc.fillStyle = couleur;
      gc.fillRect(0, 0, cv.width, cv.height);
      return grand;
    };
    c.drawImage(calque('rgba(12,16,24,.24)', (f) => f === 1), 0, 0);
    /* l'inconnu : la vieille carte à l'encre, trouée là où l'on est passé */
    const inconnu = calque('#a98c5c', (f) => f === 0);
    if (papier) {
      const ic = inconnu.getContext('2d')!;
      ic.globalCompositeOperation = 'source-atop';
      ic.drawImage(papier, -MARGE * E, -MARGE * E);
    }
    c.drawImage(inconnu, 0, 0);
    const connu = (col: number, row: number): boolean => !fog || fog[row * monde.cols + col]! > 0;
    for (const o of Object.values(g.objects)) {
      if (!connu(o.at.col, o.at.row) || o.spent) continue;
      const p = proprietaireLieu(g, o);
      const [x, y] = [(o.at.col + 0.5) * E, (o.at.row + 0.5) * E];
      if (o.kind === 'ville') {
        c.fillStyle = '#05080c';
        c.fillRect(x - 9, y - 9, 18, 18);
        c.fillStyle = p ? couleurDe(p) : '#c4ccd4';
        c.fillRect(x - 7, y - 7, 14, 14);
        c.strokeStyle = '#ffe9b4';
        c.lineWidth = 1.5;
        c.strokeRect(x - 7, y - 7, 14, 14);
      } else if (p) {
        c.fillStyle = '#05080c';
        c.fillRect(x - 4.5, y - 4.5, 9, 9);
        c.fillStyle = couleurDe(p);
        c.fillRect(x - 3.2, y - 3.2, 6.4, 6.4);
      } else if (o.kind === 'sceau' || o.kind === 'maison_tresor') {
        c.fillStyle = '#ffd879';
        c.beginPath();
        c.arc(x, y, 5, 0, 7);
        c.fill();
      }
    }
    for (const h of Object.values(g.heroes)) {
      if (h.downUntilTurn > g.turn) continue;
      if (h.owner !== moi && (!fog || fog[h.at.row * monde.cols + h.at.col] !== 2)) continue;
      const [x, y] = [(h.at.col + 0.5) * E, (h.at.row + 0.5) * E];
      c.beginPath();
      c.moveTo(x, y - 9);
      c.lineTo(x + 7, y);
      c.lineTo(x, y + 9);
      c.lineTo(x - 7, y);
      c.closePath();
      c.fillStyle = couleurDe(h.owner);
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = h.owner === moi ? '#fff6da' : '#05080c';
      c.stroke();
    }
  }, [g, monde, moi, papier, montree, E]);

  useEffect(() => {
    if (!montree) return;
    const dessiner = (): void => {
      const cv = ref.current;
      const cam = regie().carte?.cam;
      if (cam) setPapier(regie().carte!.miniParchemin);
      if (!cv || !fond.current || !cam) return;
      const c = cv.getContext('2d')!;
      c.drawImage(fond.current, 0, 0);
      const l = cam.recul * 0.62 * cam.camera.aspect * E;
      const h = cam.recul * 0.72 * E;
      c.save();
      c.translate(cam.cible.x * E, cam.cible.z * E);
      c.rotate(-cam.azimut);
      c.strokeStyle = '#fff6da';
      c.lineWidth = 3;
      c.shadowColor = '#000';
      c.shadowBlur = 5;
      c.strokeRect(-l / 2, -h / 2, l, h);
      c.restore();
    };
    dessiner();
    const t = setInterval(dessiner, 120);
    return () => clearInterval(t);
  }, [montree, E]);

  const aller = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (e.buttons === 0 && e.type !== 'pointerdown') return;
    const r = e.currentTarget.getBoundingClientRect();
    const cam = regie().carte?.cam;
    cam?.interrompre();
    cam?.placer(((e.clientX - r.left) / r.width) * monde.cols, ((e.clientY - r.top) / r.height) * monde.rows);
  };
  return (
    <div className="tuile minicarte">
      <canvas ref={ref} width={Math.round(monde.cols * E)} height={Math.round(monde.rows * E)} onPointerDown={aller} onPointerMove={aller} aria-label="Mini-carte" />
    </div>
  );
}
