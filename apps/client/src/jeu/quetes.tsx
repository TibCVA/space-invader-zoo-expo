/** Les quêtes du pays : ce qu'on poursuit, où on en est, et le chemin pour y aller. */
import { type ReactElement } from 'react';
import { ANECDOTE_TREVE } from '@auvergne/content';
import { grandesQuetes, playerName, treveJusquau, type GameState, type GrandeQuete, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';
import { Bouton, bulle, couleurDe, Icon, style } from '../ui/bases.js';
import { regie } from './regie.js';

const IMAGES: Record<GrandeQuete['id'], string> = { rochers: '/img/decor/rocher-3.webp', tresor: '/img/carte/coffre.webp' };
const COURTS: Record<GrandeQuete['id'], string> = { rochers: 'Rochers', tresor: 'Trésor' };

/** Le but le plus proche du premier héros du clan, à vol d'oiseau. */
function butProche(g: GameState, moi: PlayerId, q: GrandeQuete): MapCoord | null {
  const u = g.players[moi]?.heroes[0];
  const de = u ? g.heroes[u]?.at : null;
  if (!de) return q.buts[0] ?? null;
  const loin = (c: MapCoord): number => Math.max(Math.abs(c.col - de.col), Math.abs(c.row - de.row));
  return [...q.buts].sort((a, b) => loin(a) - loin(b))[0] ?? null;
}

function Jalons({ q }: { q: GrandeQuete }): ReactElement {
  return (
    <span className="jalons" role="img" aria-label={`${q.fait} sur ${q.total}`}>
      {Array.from({ length: q.total }, (_, i) => (
        <i key={i} className={i < q.fait ? 'fait' : ''} />
      ))}
    </span>
  );
}

const joursDeTreve = (g: GameState): number => Math.max(0, treveJusquau(g) - g.turn + 1);
const jours = (n: number): string => (n > 1 ? `${n} jours` : 'dernier jour');

/** La tuile permanente, sous la mini-carte. */
export function SuiviQuetes({ g, monde, moi, ouvrir }: { g: GameState; monde: WorldMap; moi: PlayerId; ouvrir: () => void }): ReactElement {
  const treve = joursDeTreve(g);
  return (
    <button type="button" className="tuile suivi-q" onClick={ouvrir} {...bulle(<><strong>Quêtes (J)</strong>Où en sont les grandes affaires du pays. Cliquez pour le détail.</>)}>
      {grandesQuetes(g, monde, moi).map((q) => (
        <span key={q.id} className={q.gagnant ? 'pris' : ''}>
          <img src={IMAGES[q.id]} alt="" />
          <b>{COURTS[q.id]}</b>
          {q.gagnant ? <i className="fanion-q" style={style({ background: couleurDe(q.gagnant) })} /> : <Jalons q={q} />}
        </span>
      ))}
      {treve > 0 ? (
        <span>
          <Icon name="cloche" size={22} />
          <b>Trêve</b>
          <small>{jours(treve)}</small>
        </span>
      ) : null}
    </button>
  );
}

/** Le détail, en tête du journal. */
export function Quetes({ g, monde, moi, fermer }: { g: GameState; monde: WorldMap; moi: PlayerId; fermer: () => void }): ReactElement {
  const treve = joursDeTreve(g);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {grandesQuetes(g, monde, moi).map((q) => {
        const but = butProche(g, moi, q);
        const aMoi = q.gagnant === moi;
        return (
          <article key={q.id} className="tuile quete" data-quete={q.id}>
            <img src={IMAGES[q.id]} alt="" />
            <div>
              <h3>{q.titre}</h3>
              <p>{q.resume}</p>
              <p className="ligne">
                <Jalons q={q} />
                <b>
                  {q.fait} sur {q.total}
                </b>
              </p>
              {q.gagnant ? (
                <p className={aMoi ? 'ton-vert' : 'ton-rouge'}>{aMoi ? 'Le gros lot est chez vous.' : `Trop tard : ${playerName(g, q.gagnant)} est parti avec le gros lot.${q.id === 'rochers' && q.fait < q.total ? ' Les rochers paient encore ceux qui les touchent.' : ''}`}</p>
              ) : but ? (
                <Bouton taille="mini" genre="or" icone="oeil" onClick={() => { fermer(); regie().regarder(but, 16); }}>
                  Montrer où aller
                </Bouton>
              ) : q.fait < q.total ? (
                <p className="petit doux">{q.fait ? 'Les suivants ne sont pas encore découverts' : 'Rien de découvert pour l’instant'} : il faut explorer.</p>
              ) : null}
            </div>
          </article>
        );
      })}
      {treve > 0 ? (
        <article className="tuile quete">
          <span className="ico-q">
            <Icon name="cloche" size={64} />
          </span>
          <div>
            <h3>Trêve de Dieu : {jours(treve)}</h3>
            <p>Aucune capitale ne peut être attaquée jusqu’au jour {treveJusquau(g)}. Après, chacun chez soi, et surtout chez les autres.</p>
            <p className="petit doux">{ANECDOTE_TREVE.texte.split('. ').slice(0, 2).join('. ')}.</p>
          </div>
        </article>
      ) : null}
    </div>
  );
}
