/** Les grandes scènes, à l'écran : la peinture avance lentement, la bannière prend les couleurs de la maison, on touche pour passer. */
import { useEffect, type CSSProperties, type ReactElement } from 'react';
import { HEROES } from '@auvergne/content';
import { imgHeros } from '../ui/bases.js';
import { blasonDe, livreeDe } from '../ui/blason.js';
import { utiliser } from '../ui/magasin.js';
import { regie } from './regie.js';
import { BRODERIES, MISES } from './tableaux.js';

const ECLATS = Array.from({ length: 16 }, (_, i) => ({ left: `${(i * 37 + 9) % 100}%`, '--s': `${3 + ((i * 5) % 6)}px`, animationDelay: `${-((i * 1.7) % 7)}s`, animationDuration: `${6 + ((i * 3) % 5)}s` }) as CSSProperties);

export function GrandeScene(): ReactElement | null {
  const s = utiliser(regie().etat, (e) => e.scene);
  const levee = s?.levee ?? false;
  useEffect(() => {
    if (!levee) return;
    /* le doigt qui menait la bataille tape encore : il ne doit pas emporter le tableau à peine ouvert */
    const debut = performance.now();
    const passer = (e: Event): void => {
      e.stopPropagation();
      if (e.type === 'keydown') e.preventDefault();
      if (performance.now() - debut > 600) regie().passerLaScene();
    };
    addEventListener('keydown', passer, true);
    addEventListener('click', passer, true);
    return () => {
      removeEventListener('keydown', passer, true);
      removeEventListener('click', passer, true);
    };
  }, [levee]);
  if (!s) return null;
  const { image, drap, surtitre } = MISES[s.quoi];
  const { fil, meuble } = blasonDe(s.de);
  return (
    <div key={s.clef} className={`scene ${s.quoi}${levee ? ' levee' : ''}${s.breve ? ' breve' : ''}`} role="dialog" aria-modal="true" aria-label={s.titre} style={livreeDe(s.de) as CSSProperties}>
      {levee ? (
        <>
          <div className="vue">
            <div className="peinture" style={{ backgroundImage: `url(${image})` }}>
              {drap ? ['drap', 'drap teinte'].map((c) => <div key={c} className={c} style={{ '--drap': `url(${drap})` } as CSSProperties} />) : null}
              <svg viewBox="0 0 1536 1024" aria-hidden="true">
                {(BRODERIES[s.quoi] ?? []).map(([x, y, t, pente]) => <path key={x} d={meuble} fill={fil} transform={`translate(${x} ${y}) skewY(${pente}) scale(${t / 24}) translate(-12 -12)`} />)}
              </svg>
            </div>
          </div>
          {s.quoi === 'cite' || s.quoi === 'sacre' || s.quoi === 'tresor' ? <div className="eclats" aria-hidden="true">{ECLATS.map((st, i) => <i key={i} style={st} />)}</div> : null}
          <div className="dit">
            {s.heros ? <div className="effigie"><img src={imgHeros(s.heros)} alt={HEROES[s.heros]?.name ?? ''} /></div> : null}
            <div>
              <small>{surtitre}</small>
              <h1>{s.titre}</h1>
              <p>{s.texte}</p>
            </div>
          </div>
          <span className="passer">Toucher pour continuer</span>
        </>
      ) : null}
    </div>
  );
}
