/** Choisir sa maison : la même carte à remplir en solo, sur un écran partagé ou en ligne. */
import type { ReactElement } from 'react';
import { FACTIONS, HEROES, heroesOf } from '@auvergne/content';
import type { FactionId, HeroId } from '@auvergne/engine';
import { START_KEYS, START_POSITIONS, type StartKey } from '@auvergne/map';
import { couleurDe, Icon, imgHeros, sonner } from '../ui/bases.js';

export interface Maison {
  nom: string;
  faction: FactionId;
  hero: HeroId;
  start: StartKey;
}

export const autreFaction = (f: FactionId): FactionId => (f === 'granit' ? 'ermitage' : 'granit');
export function herosLibre(f: FactionId, pris: readonly string[]): HeroId {
  const l = heroesOf(f);
  return (l.find((h) => !pris.includes(h.id)) ?? l[0]!).id;
}
export const departLibre = (pris: readonly string[]): StartKey => START_KEYS.find((k) => !pris.includes(k)) ?? START_KEYS[0]!;
export const nomDepart = (k: string | null): string => (k && k in START_POSITIONS ? START_POSITIONS[k as StartKey].label : 'à choisir');

const CREDO: Record<FactionId, { devise: string; texte: string }> = {
  granit: { devise: 'Ce qui est droit reste droit.', texte: 'Murs épais, lignes serrées, griffons au plafond. On avance lentement, et on ne recule que pour prendre de l’élan.' },
  ermitage: { devise: 'La forêt a tout son temps.', texte: 'Loups, brumes et archers qu’on ne voit pas. On frappe de côté, puis on nie avoir été là.' },
};

export function ChoixMaison({ m, rang, herosPris, departsPris, changer, verrou }: { m: Maison; rang: number; herosPris: readonly string[]; departsPris: readonly string[]; changer: (p: Partial<Maison>) => void; verrou?: boolean }): ReactElement {
  const c = couleurDe(`P${rang}`);
  const h = HEROES[m.hero];
  return (
    <fieldset disabled={verrou} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <div className="section">
        <h3>Votre maison</h3>
        <div className="choix" role="radiogroup" style={{ '--m': '250px' } as never}>
          {(['granit', 'ermitage'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={m.faction === f} className="tuile carton" onClick={() => { sonner('clic'); if (f !== m.faction) changer({ faction: f, hero: HEROES[m.hero]?.faction === autreFaction(f) ? herosLibre(f, herosPris) : m.hero }); }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <img src={`/img/batiments/${f}-capitole.webp`} alt="" style={{ width: 96, height: 86, objectFit: 'contain' }} />
                <div style={{ minWidth: 0 }}>
                  <h3>{FACTIONS[f]?.name}</h3>
                  <div className="conte petit">« {CREDO[f].devise} »</div>
                </div>
              </div>
              <div className="petit doux" style={{ marginTop: 6 }}>{CREDO[f].texte}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="section">
        <h3>Votre héros</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup">
          {heroesOf(m.faction).map((x) => {
            const pris = herosPris.includes(x.id);
            return (
              <button key={x.id} type="button" role="radio" aria-checked={m.hero === x.id} aria-label={x.name} disabled={pris} className="portrait" style={{ width: 84, height: 100, borderColor: m.hero === x.id ? '#ffe09a' : c, boxShadow: m.hero === x.id ? '0 0 0 2px #ffce5e,0 0 18px #ffb83c' : undefined, opacity: pris ? 0.35 : 1 }} onClick={() => { sonner('clic'); changer({ hero: x.id }); }}>
                <img src={imgHeros(x.id)} alt="" loading="lazy" />
              </button>
            );
          })}
        </div>
        {h ? (
          <div className="tuile" style={{ padding: 13, marginTop: 10, display: 'flex', gap: 16 }}>
            <img src={imgHeros(h.id)} alt="" style={{ width: 118, height: 146, objectFit: 'cover', objectPosition: '50% 12%', borderRadius: 8, flex: 'none' }} />
            <div>
              <h3 style={{ color: '#ffe3a0' }}>{h.name}</h3>
              <div className="petit ton-or">{h.class}, {h.title}</div>
              {h.devise ? <p className="conte" style={{ margin: '5px 0' }}>« {h.devise} »</p> : null}
              <p className="petit doux">{h.bio}</p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="section">
        <h3>Votre départ</h3>
        <div className="choix" role="radiogroup" style={{ '--m': '150px' } as never}>
          {START_KEYS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={m.start === k} disabled={departsPris.includes(k)} className="tuile carton" style={{ padding: '9px 12px' }} onClick={() => { sonner('clic'); changer({ start: k }); }}>
              <Icon name="cite" size={18} /> {START_POSITIONS[k].label}
            </button>
          ))}
        </div>
      </div>
      <label className="section" style={{ display: 'block' }}>
        <h3 style={{ color: '#f4d391', marginBottom: 8 }}>Son nom sur la bannière</h3>
        <input className="champ" type="text" maxLength={32} value={m.nom} onChange={(e) => changer({ nom: e.target.value })} aria-label="Nom de la bannière" />
      </label>
    </fieldset>
  );
}
