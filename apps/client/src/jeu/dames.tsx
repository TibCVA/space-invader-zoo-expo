/** Mimi et Lilette, telles qu'on les croise dans les menus : un médaillon qui répond quand on le salue. */
import { useState, type ReactElement } from 'react';
import { DOYENNES, type DoyenneId } from '@auvergne/content';
import { sonner } from '../ui/bases.js';
import { insecable } from './ecrans.js';

export const imgDame = (id: DoyenneId): string => `/img/portraits/${id}.webp`;
/** Le même portrait, resserré sur le visage : pour les médaillons. */
export const imgRonde = (id: DoyenneId): string => `/img/portraits/${id}-rond.webp`;

export function Medaillon({ de, taille = 84 }: { de: DoyenneId; taille?: number }): ReactElement {
  return <img className={`medaillon ${de}`} src={imgRonde(de)} alt={DOYENNES[de].name} width={taille} height={taille} style={{ width: taille, height: taille }} />;
}

/** Mimi, au milieu des clans et au-dessus d'eux. On la touche, elle a toujours quelque chose à dire. */
export function MimiPreside(): ReactElement {
  const d = DOYENNES.mimi;
  const [i, setI] = useState(() => Math.floor(Math.random() * d.mots.length));
  return (
    <button type="button" className="preside" onClick={() => { sonner('page'); setI((i + 1) % d.mots.length); }}>
      <Medaillon de="mimi" />
      <span>
        <b>{d.name}</b> <i>{d.title}</i>
        <span className="conte" key={i} aria-live="polite">«&nbsp;{insecable(d.mots[i] ?? '')}&nbsp;»</span>
      </span>
    </button>
  );
}
