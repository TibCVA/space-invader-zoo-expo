/** « Qui êtes-vous ? » : les clans face à face, et le cousin choisi au milieu. Le même écran sert partout. */
import { useState, type ReactElement } from 'react';
import { CREATURES, estCousin, FACTIONS, HEROES, heroesOf, COUSINS } from '@auvergne/content';
import type { FactionId, HeroId } from '@auvergne/engine';
import { START_POSITIONS, departsDe, expositionDe, type StartKey } from '@auvergne/map';
import { CLANS as FACE, herosOuvert, PUBLIQUE } from '../edition/index.js';
import { specialiteDe } from '../logique/specialites.js';
import { MimiPreside } from './dames.js';
import { bulle, Creature, Icon, imgHeros, sonner } from '../ui/bases.js';

export interface Maison {
  nom: string;
  faction: FactionId;
  hero: HeroId;
  start: StartKey;
}

/** Le clan le moins servi à cette table ; entre clans à égalité, `de` tranche. */
export function clanLibre(pris: readonly FactionId[], de = 0): FactionId {
  const n = (f: FactionId): number => pris.filter((x) => x === f).length;
  const l = FACE.filter((f) => n(f) === Math.min(...FACE.map(n)));
  return l[de % l.length]!;
}
/** Un capitaine encore libre, un cousin de préférence ; `au` tire au sort parmi eux. */
export function herosLibre(f: FactionId, pris: readonly string[], au?: number): HeroId {
  const l = [...COUSINS.filter((c) => HEROES[c]?.faction === f), ...heroesOf(f).filter((h) => !estCousin(h.id) && herosOuvert(h) && (f !== 'fades' || h.faction === f)).map((h) => h.id)].filter((h) => !pris.includes(h));
  const cousins = l.filter(estCousin);
  const parmi = cousins.length ? cousins : l;
  return parmi[(au ?? 0) % Math.max(1, parmi.length)] ?? heroesOf(f)[0]!.id;
}
const cle = (s: string): string => s.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase().replace(/(.)\1/g, '$1');
/** Qui tape « Mathilde » joue Mathilde, tant qu'elle est libre. Un « Mathieu » se reconnaît aussi. */
export function heroDuPrenom(prenom: string, pris: readonly string[], clan: FactionId): { hero: HeroId; faction: FactionId } | null {
  const h = Object.values(HEROES).find((x) => cle(x.name) === cle(prenom) && !pris.includes(x.id) && herosOuvert(x));
  return h ? { hero: h.id, faction: h.faction === 'neutre' ? clan : h.faction } : null;
}
export const departLibre = (carte: string, pris: readonly string[]): StartKey => departsDe(carte).find((k) => !pris.includes(k)) ?? departsDe(carte)[0]!;
export const nomDepart = (k: string | null): string => (k && k in START_POSITIONS ? START_POSITIONS[k as StartKey].label : 'à choisir');

const CLANS: Record<FactionId, { devise: string; texte: string }> = {
  granit: { devise: 'Ce qui est droit reste droit.', texte: 'Murs épais, lignes serrées, griffons au plafond.' },
  ermitage: { devise: 'La forêt a tout son temps.', texte: 'Loups, brumes et archers qu’on ne voit pas.' },
  fades: { devise: 'Vous avez frappé notre reflet.', texte: 'Des gens d’en dessous, qui creusent, étouffent et se dédoublent.' },
};

export function ChoixCousin({ hero, faction, pris, choisir, valider, verrou }: { hero: HeroId; faction: FactionId; pris: readonly string[]; choisir: (h: HeroId, f: FactionId) => void; valider?: () => void; verrou?: boolean }): ReactElement {
  const [tous, setTous] = useState(() => !estCousin(hero));
  const d = HEROES[hero];
  const s = d ? specialiteDe(d) : null;
  return (
    <fieldset className="clans" disabled={verrou}>
      {PUBLIQUE ? null : <MimiPreside />}
      {FACE.map((f) => (
        <section key={f} className={`clan ${f}`} aria-label={FACTIONS[f].name}>
          <header>
            <img src={`/img/batiments/${f}-capitole.webp`} alt="" />
            <div>
              <h3>{FACTIONS[f].name}</h3>
              <p className="conte petit">«&nbsp;{CLANS[f].devise}&nbsp;»</p>
              <p className="petit doux">{CLANS[f].texte}</p>
            </div>
          </header>
          <div className="cousins" role="radiogroup" aria-label={FACTIONS[f].name}>
            {[...COUSINS.filter((c) => HEROES[c]?.faction === f), ...heroesOf(f).filter((h) => !estCousin(h.id) && herosOuvert(h) && (tous || h.faction === 'fades')).map((h) => h.id)].map((id) => {
              const h = HEROES[id]!;
              const occupe = pris.includes(id);
              const la = id === hero && (h.faction !== 'neutre' || f === faction);
              return (
                <button key={id} type="button" role="radio" aria-checked={la} aria-label={h.name} disabled={occupe} className="cousin" data-heros={id} onClick={() => { sonner('clic'); choisir(id, f); }} onDoubleClick={() => { if (la) valider?.(); }} {...bulle(occupe ? 'Déjà pris par un autre cousin.' : `${h.name}, ${h.title}`)}>
                  <img src={imgHeros(id)} alt="" />
                  <b>{h.name}</b>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {d && s ? (
        <article className="tuile elu" key={d.id}>
          <img className="effigie" src={imgHeros(d.id)} alt="" />
          <div className="mots">
            <h2>{d.name}</h2>
            <p className="ton-or">{d.title}</p>
            {d.devise ? <p className="conte devise">«&nbsp;{d.devise}&nbsp;»</p> : null}
            <p className="petit bio">{d.bio}</p>
            <p className="atout"><Icon name={s.icone} size={30} /><span><b className="ton-or">{s.nom}</b><br /><span className="petit">{s.effet}</span></span></p>
            <div className="suite">
              {d.start.army.map((a) => <Creature key={a.creature} pile={a} aide={CREATURES[a.creature]?.name} />)}
            </div>
          </div>
        </article>
      ) : null}
      <button type="button" className="lien" onClick={() => setTous(!tous)}>{tous ? 'Rien que les cousins' : 'Voir aussi les autres capitaines du comté'}</button>
    </fieldset>
  );
}

export function ChoixDepart({ carte, start, pris = [], choisir, hasard }: { carte: string; start: StartKey | null; pris?: readonly string[]; choisir: (k: StartKey | null) => void; hasard?: boolean }): ReactElement {
  return (
    <div className="choix" role="radiogroup" aria-label="Votre départ" style={{ '--m': '230px' } as never}>
      {hasard ? <button type="button" role="radio" aria-checked={start === null} className="tuile carton court" onClick={() => { sonner('clic'); choisir(null); }}>Au hasard</button> : null}
      {departsDe(carte).map((k) => {
        const { risque, phrase } = expositionDe(carte, k);
        return (
          <button key={k} type="button" role="radio" aria-checked={start === k} disabled={pris.includes(k)} className="tuile carton depart" onClick={() => { sonner('clic'); choisir(k); }}>
            <h3>{START_POSITIONS[k].label}{risque ? <span className="risque" data-risque={risque}>{risque}</span> : null}</h3>
            <div className="petit doux">{phrase}</div>
          </button>
        );
      })}
    </div>
  );
}
