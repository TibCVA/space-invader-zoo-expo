/** Le premier matin, les présentations : contre qui l'on joue, où ils habitent, et que c'est l'ordinateur qui les mène. */
import { useMemo, type ReactElement } from 'react';
import { champDeMarche, regles, soireeDe, type GameState, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';
import { useApp } from '../state/store.js';
import { Bouton, couleurDe, imgHeros, style } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { Medaillon } from './dames.js';
import { chefDe, nomNu } from './nouvelles.js';
import { regie } from './regie.js';

const VENTS = ['à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est'] as const;
/** D'un clocher à l'autre, à l'oreille : « au sud-ouest ». */
export const cap = (de: MapCoord, vers: MapCoord): string => VENTS[(Math.round(Math.atan2(vers.row - de.row, vers.col - de.col) / (Math.PI / 4)) + 8) % 8]!;

const capitale = (g: GameState, p: PlayerId) => Object.values(g.towns).find((t) => t.isCapital && t.owner === p);

/** Combien de jours de marche jusque-là, d'après ce que le joueur sait : une garde qu'il n'a pas vue ne compte pas. */
function journees(g: GameState, moi: PlayerId, world: WorldMap): (at: MapCoord) => number | null {
  const h = g.heroes[g.players[moi]!.heroes[0]!];
  if (!h) return () => null;
  const cout = champDeMarche(world, g, h, g.players[moi]!.fog);
  return (at) => {
    const v = cout[at.row * world.cols + at.col]!;
    /* le compte du carnet de quêtes (`butsProches`) : ce qui reste à marcher aujourd'hui, puis des journées entières */
    return v < 0 ? null : Math.max(1, Math.ceil(v <= h.movement ? 1 : 1 + (v - h.movement) / Math.max(1, h.movementMax)));
  };
}

export function Presentations(): ReactElement | null {
  const ouvert = utiliser(regie().etat, (e) => e.presentation && e.lieu === 'carte' && !e.passation && !e.prelude && !e.bilan && !e.fin);
  const g = useApp((s) => s.game);
  const setup = useApp((s) => s.setup);
  const moi = useApp((s) => s.localPlayer);
  const world = useApp((s) => s.world);
  const jours = useMemo(() => (ouvert && g && moi && world ? journees(g, moi, world) : null), [ouvert, g, moi, world]);
  if (!ouvert || !g || !moi) return null;
  const chez = capitale(g, moi);
  /* la plus proche d'abord : c'est chez elle qu'on ira sonner */
  const rivaux = Object.values(g.players)
    .filter((p) => p.id !== moi && p.alive)
    .map((p) => {
      const ville = capitale(g, p.id);
      return { p, ville, n: ville ? (jours?.(ville.at) ?? null) : null };
    })
    .sort((a, b) => (a.n ?? 99) - (b.n ?? 99));
  const machines = rivaux.filter(({ p }) => chefDe(g, setup, p.id) !== null).length;
  const un = rivaux.length === 1;
  const pillards = regles(g).raidsDes > 0 && rivaux.some(({ p }) => p.kind === 'ia' && p.aiProfile !== 'prudent');
  const conseil = soireeDe(g) ? 'Cinq semaines, pas une de plus.' : regles(g).assautsDesLaSemaine && rivaux.some(({ p }) => p.kind === 'ia') ? 'Garde du monde sur tes murs : dès la deuxième semaine, on viendra y frapper.' : pillards ? 'Avant quinze jours, on viendra compter tes mines à ta place.' : 'Reste au chaud, et tu risques un mois sans visite.';
  return (
    <aside className="tuile presentations" aria-live="polite">
      <h4>{un ? 'Votre rival' : 'Vos rivaux'}</h4>
      <ul>
        {rivaux.map(({ p, ville, n }) => {
          const hero = setup?.players.find((x) => x.id === p.id)?.hero;
          return (
            <li key={p.id} style={style({ '--maison': couleurDe(p.id) })}>
              {hero ? <img src={imgHeros(hero)} alt="" /> : null}
              <span>
                <b>{nomNu(g, p.id)} <em>{chefDe(g, setup, p.id) !== null ? 'ordinateur' : 'en personne'}</em></b>
                {ville ? <small>{ville.name}{chez ? `, ${cap(chez.at, ville.at)}` : ''}{n ? <>, à {n} jour{n > 1 ? 's' : ''}<span className="au-large"> de marche</span></> : null}</small> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {machines === rivaux.length ? <p className="petit machine">C’est l’ordinateur qui {un ? 'joue cette maison' : 'les joue'}. Inutile de {un ? 'lui' : 'leur'} téléphoner.</p> : null}
      <div className="mimi">
        <Medaillon de="mimi" taille={52} />
        <p className="conte">«&nbsp;{conseil} Va donc frapper à {un ? 'sa' : 'leur'} porte.&nbsp;»</p>
      </div>
      <Bouton id="presentations-vu" taille="mini" genre="or" onClick={() => regie().seRetirer()}>J’irai frapper</Bouton>
    </aside>
  );
}
