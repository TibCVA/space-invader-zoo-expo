/** Deux héros de la maison se retrouvent : ils se passent troupes et trésors. */
import { useState, type ReactElement } from 'react';
import { ARTIFACTS, HEROES } from '@auvergne/content';
import { artifactDefOf, describeEffectList, heroStats, peuventSEchanger } from '@auvergne/engine';
import type { ArtifactId, ArtifactSlot, GameState, HeroInstance, HeroUid } from '@auvergne/engine';
import { ORDRE_EMPLACEMENTS } from '../screens/format.js';
import { dispatch, poserNotice, useApp } from '../state/store.js';
import { Bouton, bulle, couleurDe, Fenetre, Icon, Portrait, sonner } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { regie } from './regie.js';
import { Troupes } from './troupes.js';

interface Tresor {
  /** qui le tient, et où : porté, ou au rang de la besace */
  de: HeroUid;
  id: ArtifactId;
  slot?: ArtifactSlot;
  rang: number;
}

const tresorsDe = (h: HeroInstance): Tresor[] => [
  ...ORDRE_EMPLACEMENTS.flatMap((slot) => (h.artifacts[slot] ? [{ de: h.uid, id: h.artifacts[slot], slot, rang: -1 }] : [])),
  ...h.backpack.map((id, rang) => ({ de: h.uid, id, rang })),
];
const nom = (h: HeroInstance): string => HEROES[h.def]?.name ?? 'ce héros';
const meme = (a: Tresor | null, b: Tresor): boolean => a !== null && a.de === b.de && a.id === b.id && a.slot === b.slot && a.rang === b.rang;

export function Echange(): ReactElement | null {
  const r = utiliser(regie().etat, (e) => (e.occupe ? null : e.echange));
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const a = r && g?.heroes[r.de];
  const b = r && g?.heroes[r.a];
  /* un tour qui finit, un héros reparti : on ne se passe plus rien */
  if (!g || !a || !b || a.owner !== moi || g.activePlayer !== moi || !peuventSEchanger(g, a, b)) return null;
  return <Rencontre g={g} a={a} b={b} />;
}

function Rencontre({ g, a, b }: { g: GameState; a: HeroInstance; b: HeroInstance }): ReactElement {
  const [choisi, choisir] = useState<Tresor | null>(null);
  const fermer = (): void => regie().separer();
  const loge = b.inTown ? g.towns[b.inTown] : null;
  const pris = choisi && [...tresorsDe(a), ...tresorsDe(b)].some((t) => meme(choisi, t)) ? choisi : null;
  const [donne, recoit] = pris?.de === b.uid ? [b, a] : [a, b];
  const confier = (t: Tresor): void => {
    const e = dispatch({ type: 'GiveArtifact', from: donne.uid, to: recoit.uid, artifact: t.id, ...(t.slot ? { slot: t.slot } : {}) });
    choisir(null);
    if (e.ok) sonner('niveau');
    else poserNotice(e.error ?? 'Ce trésor ne veut pas changer de mains.');
  };
  const def = pris ? artifactDefOf(pris.id) : null;
  return (
    <Fenetre titre={`${nom(a)} et ${nom(b)}`} large={760} onFermer={fermer} pied={<Bouton id="fin-echange" genre="or" onClick={fermer}>Chacun sa route</Bouton>}>
      <div className="echange">
        <p className="conte petit">{loge ? `${nom(b)} loge déjà à ${loge.name}, et il n’y a qu’une chambre. Alors on s’arrange sur le pas de la porte.` : 'On se retrouve au bord du chemin. On compare les bottes, puis les troupes.'}</p>
        <Troupes
          g={g}
          rangees={[a, b].map((h) => ({ ref: { kind: 'hero', uid: h.uid }, titre: `Troupe de ${nom(h)}`, piles: h.army }))}
          tetes={[a, b].map((h) => <Portrait key={h.uid} heros={h.def} niveau={h.level} couleur={couleurDe(h.owner)} aide={<Forces g={g} h={h} />} />)}
        />
        <h4 className="ton-or">Trésors</h4>
        <div className="besaces">
          {[a, b].map((h) => {
            const l = tresorsDe(h);
            return (
              <div key={h.uid} className="tuile" data-besace={h.uid}>
                <b>{nom(h)}</b>
                <div className="tresors">
                  {l.map((t) => (
                    <button key={`${t.slot ?? ''}${t.rang}${t.id}`} type="button" className={`tuile${t.slot ? ' porte' : ''}`} aria-pressed={meme(pris, t)} aria-label={ARTIFACTS[t.id]?.name ?? t.id} onClick={() => { sonner('clic'); choisir(meme(pris, t) ? null : t); }}>
                      <Icon name={ARTIFACTS[t.id]?.icon ?? 'etoile'} size={40} />
                    </button>
                  ))}
                  {l.length ? null : <span className="petit doux">Rien dans les poches.</span>}
                </div>
              </div>
            );
          })}
        </div>
        {pris && def ? (
          <div className="tuile don" key={pris.id} ref={(n) => n?.scrollIntoView({ block: 'nearest' })}>
            <div>
              <b className="ton-or">{def.name}</b>
              <div className="petit doux">{describeEffectList(def.effects).join(' · ')}</div>
            </div>
            <Bouton id="confier" taille="mini" genre="or" onClick={() => confier(pris)}>Donner à {nom(recoit)}</Bouton>
          </div>
        ) : (
          <p className="petit doux" {...bulle('Le cadre doré : il le porte sur lui.')}>Touchez un trésor pour le confier à l’autre. Cadre doré : porté sur soi.</p>
        )}
      </div>
    </Fenetre>
  );
}

function Forces({ g, h }: { g: GameState; h: HeroInstance }): ReactElement {
  const s = heroStats(g, h);
  return (
    <>
      <strong>{nom(h)}, niveau {h.level}</strong>
      <div className="petit">Vaillance {s.vaillance} · Garde {s.garde} · Mystique {s.mystique} · Savoir {s.savoir}</div>
    </>
  );
}
