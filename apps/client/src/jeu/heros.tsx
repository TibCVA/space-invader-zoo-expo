/** La fiche du héros, son grimoire de campagne et ses montées de niveau. */
import { useEffect, useState, type ReactElement } from 'react';
import { ARTIFACTS, HEROES, replique, SKILLS, SPELLS } from '@auvergne/content';
import { coutDuSort, heroProgress, heroStats, phraseDeParole } from '@auvergne/engine';
import type { ArtifactSlot, HeroUid } from '@auvergne/engine';
import { RANGS, NOMS_EMPLACEMENTS, nombre, ORDRE_EMPLACEMENTS, signe } from '../screens/format.js';
import { besaceDuHeros, choixDeNiveau, commandeDeNiveau, commandeDequipement, commandeDeRetrait, commandeDeSort, rangeesDArmee, sortsDAventure } from '../screens/heros-actions.js';
import { specialiteDe } from '../logique/specialites.js';
import { dispatch, useApp } from '../state/store.js';
import { Bouton, bulle, couleurDe, Fenetre, Icon, imgHeros, Jauge, Onglets, Portrait, sonner } from '../ui/bases.js';
import { Soleil } from './eclat.js';
import { regie } from './regie.js';
import { Troupes } from './troupes.js';

const PRIMAIRES = [
  ['vaillance', 'Vaillance', 'epee', 'Ajoutée à l’attaque de toutes vos troupes.'],
  ['garde', 'Garde', 'bouclier', 'Ajoutée à la défense de toutes vos troupes.'],
  ['mystique', 'Mystique', 'etoile', 'Rend vos sorts plus puissants et plus longs.'],
  ['savoir', 'Savoir', 'livre', 'Donne dix points de mana chacun.'],
] as const;

export function FicheHeros({ uid, fermer, lecture }: { uid: HeroUid; fermer: () => void; lecture?: boolean }): ReactElement | null {
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const [onglet, setOnglet] = useState<'talents' | 'besace' | 'sorts'>('talents');
  const h = g?.heroes[uid];
  if (!g || !h) return null;
  const d = HEROES[h.def]!;
  const s = heroStats(g, h);
  const p = heroProgress(h);
  const main = !lecture && h.owner === moi && g.activePlayer === moi;
  const besace = besaceDuHeros(h);
  const sp = specialiteDe(d, h.level);
  const rangees = rangeesDArmee(g, h);
  return (
    <Fenetre titre={d.name} onFermer={fermer} large={880}>
      <div className="duo du-heros">
        <div>
          <div style={{ display: 'flex', gap: 14 }}>
            <span className="portrait" style={{ width: 132, height: 165, borderColor: couleurDe(h.owner) }}>
              <img src={imgHeros(h.def)} alt={d.name} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ton-or">
                {d.class}, niveau {h.level}
              </div>
              <div className="petit doux">{d.title}</div>
              {d.devise ? <p className="conte petit" style={{ marginTop: 6 }}>«&nbsp;{d.devise}&nbsp;»</p> : null}
              <div style={{ marginTop: 8 }} {...bulle(`${nombre(h.xp)} points d’expérience`)}>
                <div className="petit doux">Vers le niveau {h.level + 1}</div>
                <Jauge valeur={p.progressBp} max={10000} couleur="#e2b456" />
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 7, margin: '12px 0' }}>
            {PRIMAIRES.map(([k, nom, ico, aide]) => (
              <div key={k} className="tuile" style={{ textAlign: 'center', padding: '8px 4px' }} {...bulle(<><strong>{nom}</strong>{aide}</>)}>
                <Icon name={ico} size={26} />
                <div style={{ font: '800 1.4em/1.1 var(--texte)' }}>{s[k]}</div>
                <div className="petit doux">{nom}</div>
              </div>
            ))}
          </div>
          <div className="tuile atout-heros" {...bulle(<><strong>Spécialité</strong>Ce que ce héros fait mieux que tous les autres.</>)}>
            <Icon name={sp.icone} size={36} />
            <div><div className="ton-or">{sp.nom}</div><div className="petit">{sp.effet}</div></div>
          </div>
          <div className="stats petit">
            <div {...bulle('Une troupe au moral haut agit parfois deux fois.')}>Moral <b>{signe(s.morale)}</b></div>
            <div {...bulle('La fortune double parfois les dégâts.')}>Fortune <b>{signe(s.fortune)}</b></div>
            <div>Marche <b>{nombre(h.movement)} / {nombre(s.movementMax)}</b></div>
            <div>Mana <b>{h.mana} / {s.manaMax}</b></div>
            <div>Vision <b>{s.vision} cases</b></div>
          </div>
        </div>
        <div>
          <Onglets liste={[{ id: 'talents', nom: 'Compétences' }, { id: 'besace', nom: `Artefacts${besace.length ? ` (${besace.length})` : ''}` }, { id: 'sorts', nom: `Sorts (${h.spells.length})` }]} actif={onglet} onChange={setOnglet} />
          <div style={{ minHeight: 230 }}>
            {onglet === 'talents' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 7 }}>
                {h.skills.map((x) => {
                  const k = SKILLS[x.skill];
                  return k ? (
                    <div key={x.skill} className="tuile" style={{ display: 'flex', gap: 9, padding: 8, alignItems: 'center' }} {...bulle(<><strong>{k.name}</strong>{k.description}<div className="petit ton-or">{k.ranks[x.rank - 1]}</div>{phraseDeParole(g, x.skill, x.rank)}</>)}>
                      <Icon name={k.icon} size={36} />
                      <div style={{ minWidth: 0 }}>
                        <div>{k.name}</div>
                        <div className="petit ton-or">{RANGS[x.rank - 1]}</div>
                      </div>
                    </div>
                  ) : null;
                })}
                {h.skills.length === 0 ? <p className="conte">Tout à apprendre, et la vie devant soi.</p> : null}
              </div>
            ) : onglet === 'besace' ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(66px,1fr))', gap: 7 }}>
                  {ORDRE_EMPLACEMENTS.map((sl) => (
                    <Emplacement key={sl} slot={sl} id={h.artifacts[sl] ?? null} onClick={main && h.artifacts[sl] ? () => dispatch(commandeDeRetrait(h, sl)) : undefined} />
                  ))}
                </div>
                <h4 style={{ margin: '12px 0 6px', color: '#f4d391' }}>Besace</h4>
                {besace.length ? (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {besace.map((b, i) => (
                      <div key={i} className="tuile" style={{ display: 'flex', gap: 10, padding: 8, alignItems: 'center' }}>
                        <Icon name={ARTIFACTS[b.id]?.icon ?? 'etoile'} size={38} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="ton-or">{b.nom}</div>
                          <div className="petit doux">{b.effets.join(' · ')}</div>
                        </div>
                        {main ? (
                          <Bouton taille="mini" inactif={b.refus ?? (b.cible ? false : true)} onClick={() => { if (b.cible && dispatch(commandeDequipement(h, b.id, b.cible)).ok) sonner('niveau'); }}>
                            Porter
                          </Bouton>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="conte petit">Un quignon, une ficelle et de l’espoir.</p>
                )}
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 7 }}>
                {h.spells.map((id) => {
                  const x = SPELLS[id];
                  return x ? (
                    <div key={id} className="tuile" style={{ display: 'flex', gap: 9, padding: 8, alignItems: 'center' }} {...bulle(<><strong>{x.name}</strong><div className="petit">{x.description}</div><div className="petit ton-bleu">{coutDuSort(HEROES[h.def]?.specialty, x)} points de mana</div></>)}>
                      <Icon name={x.icon} size={34} />
                      <div>
                        <div>{x.name}</div>
                        <div className="petit doux">Cercle {x.level} · {x.scope === 'aventure' ? 'carte' : x.scope === 'combat' ? 'combat' : 'carte et combat'}</div>
                      </div>
                    </div>
                  ) : null;
                })}
                {h.spells.length === 0 ? <p className="conte">Le grimoire est vierge. La guilde d’une cité y remédie.</p> : null}
              </div>
            )}
          </div>
        </div>
      </div>
      <hr className="filet" />
      <div style={{ '--t': 'min(64px,calc((100vw - 120px)/7))' } as never}>
        <Troupes g={g} rangees={rangees} verrou={!main} tetes={rangees.length > 1 ? rangees.map((r) => (r.ref.kind === 'hero' ? <Portrait key={r.ref.uid} heros={g.heroes[r.ref.uid]!.def} taille={50} aide={r.titre} /> : <span key={r.ref.uid} className="portrait" style={{ width: 50, height: 50, display: 'grid', placeItems: 'center' }} {...bulle(r.titre)}><Icon name="cite" size={32} /></span>)) : undefined} />
      </div>
    </Fenetre>
  );
}

function Emplacement({ slot, id, onClick }: { slot: ArtifactSlot; id: string | null; onClick?: () => void }): ReactElement {
  const a = id ? ARTIFACTS[id] : null;
  return (
    <button type="button" className="tuile" style={{ aspectRatio: '1', display: 'grid', placeItems: 'center', cursor: onClick ? 'pointer' : 'default', color: 'inherit', padding: 2, opacity: a ? 1 : 0.55 }} onClick={onClick} {...bulle(a ? <><strong>{a.name}</strong><div className="conte petit">{a.lore}</div>{onClick ? <div className="petit doux">Cliquer pour retirer</div> : null}</> : NOMS_EMPLACEMENTS[slot])}>
      {a ? <Icon name={a.icon} size={44} /> : <span className="petit doux" style={{ fontSize: 11, lineHeight: 1.1 }}>{NOMS_EMPLACEMENTS[slot]}</span>}
    </button>
  );
}

/* ───────────────── Grimoire de campagne ───────────────── */

export function Grimoire({ uid, fermer, viser }: { uid: HeroUid; fermer: () => void; viser: (s: string) => void }): ReactElement | null {
  const g = useApp((s) => s.game);
  const h = g?.heroes[uid];
  if (!g || !h) return null;
  const l = sortsDAventure(h);
  return (
    <Fenetre titre="Grimoire de campagne" icone={<Icon name="livre" size={34} />} onFermer={fermer} large={720} pied={<span className="res ton-bleu" style={{ marginRight: 'auto' }}><Icon name="goutte" size={20} /> {h.mana} points de mana</span>}>
      {l.length ? (
        <div className="grimoire">
          {l.map((s) => (
            <button
              key={s.id}
              type="button"
              className="tuile sort"
              disabled={!s.payable}
              onClick={() => {
                sonner('sort');
                fermer();
                if (s.cible === 'requise') viser(s.id);
                else regie().incanter(commandeDeSort(h, s, null));
              }}
            >
              <Icon name={SPELLS[s.id]?.icon ?? 'etoile'} size={52} />
              <strong>{s.nom}</strong>
              <span className="petit doux">{s.description}</span>
              <span className="petit ton-bleu">{s.cout} mana</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="conte" style={{ padding: 20, textAlign: 'center' }}>
          Aucun sort de voyage pour l’instant. Bâtissez une guilde dans vos cités, puis faites-y halte : le savoir s’y copie tout seul.
        </p>
      )}
    </Fenetre>
  );
}

/* ───────────────── Montée de niveau ───────────────── */

export function Niveau({ uid }: { uid: HeroUid }): ReactElement | null {
  const g = useApp((s) => s.game);
  const h = g?.heroes[uid];
  const c = h ? choixDeNiveau(h) : null;
  const gagne = c ? h!.level : 0;
  useEffect(() => {
    if (gagne) sonner('niveau');
  }, [gagne, uid]);
  if (!g || !h || !c) return null;
  const d = HEROES[h.def]!;
  return (
    <Fenetre titre={`${d.name} passe au niveau ${h.level}`} large={640}>
      <div className="promotion">
        <Soleil taille={118}><Portrait heros={h.def} taille={112} niveau={h.level} couleur={couleurDe(h.owner)} /></Soleil>
        <div>
          <b className="ton-or plus-un">+1 en {c.primaire}</b>
          <p className="replique">«&nbsp;{replique(h.def, 'niveau', h.level)}&nbsp;»</p>
        </div>
      </div>
      <p style={{ textAlign: 'center', margin: '4px 0 10px' }}>Et quelle leçon tirer de la route ?</p>
      <div className="choix lecons" style={{ '--m': '220px' } as never}>
        {c.voies.map((v) => (
          <button
            key={v.skill}
            type="button"
            className="tuile carton"
            onClick={() => {
              sonner('page');
              dispatch(commandeDeNiveau(h, v.skill));
              regie().caler();
            }}
          >
            <Icon name={SKILLS[v.skill]?.icon ?? 'etoile'} size={72} />
            <h3>{v.titre}</h3>
            <div className="petit doux">{SKILLS[v.skill]?.description}</div>
            {[phraseDeParole(g, v.skill, v.rank), ...v.effets].filter(Boolean).map((e, i) => (
              <div key={i} className="petit ton-vert">
                {e}
              </div>
            ))}
          </button>
        ))}
      </div>
    </Fenetre>
  );
}
