/** Les quêtes du pays : ce qu'on poursuit, où on en est, et le chemin pour y aller. */
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { ANECDOTE_TREVE } from '@auvergne/content';
import { aventuresEnCours, butsProches, champDeMarche, classementDesConquerants, dameAttend, grandesQuetes, heroName, herosDebout, joursAvantLaFin, laissezPasser, playerName, sermentEnCours, seuilDuSerment, soireeDe, treveJusquau, type ButProche, type Depart, type GameState, type GrandeQuete, type LaissezPasser, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';
import { Bouton, bulle, Fanion, Icon } from '../ui/bases.js';
import { clansDe } from './clans.js';
import { regie } from './regie.js';

export const IMAGES: Record<GrandeQuete['id'], string> = { rochers: '/img/decor/rocher-3.webp', tresor: '/img/carte/coffre.webp', sceaux: '/img/carte/sceau.webp' };
const COURTS: Record<GrandeQuete['id'], string> = { rochers: 'Rochers', tresor: 'Trésor', sceaux: 'Sceaux' };

/** Le but le plus proche du premier héros du clan, à vol d'oiseau. */
function butProche(g: GameState, moi: PlayerId, q: GrandeQuete): MapCoord | null {
  const u = g.players[moi]?.heroes[0];
  const de = u ? g.heroes[u]?.at : null;
  if (!de) return q.buts[0] ?? null;
  const loin = (c: MapCoord): number => Math.max(Math.abs(c.col - de.col), Math.abs(c.row - de.row));
  return [...q.buts].sort((a, b) => loin(a) - loin(b))[0] ?? null;
}

function Jalons({ q }: { q: Pick<GrandeQuete, 'fait' | 'total' | 'unite'> }): ReactElement {
  /* vingt et un losanges ne se lisent pas : au-delà des étapes, on compte ce qui reste */
  if (q.unite) return <b className="jalons">{q.fait < q.total ? jours(q.total - q.fait) : 'c’est signé'}</b>;
  return (
    <span className="jalons" role="img" aria-label={`${q.fait} sur ${q.total}`}>
      {Array.from({ length: q.total }, (_, i) => (
        <i key={i} className={i < q.fait ? 'fait' : ''} />
      ))}
    </span>
  );
}

export const joursDeTreve = (g: GameState): number => Math.max(0, treveJusquau(g) - g.turn + 1);
export const jours = (n: number): string => (n > 1 ? `${n} jours` : 'dernier jour');

/** La tuile permanente, sous la mini-carte : la victoire d'abord, les grandes affaires ensuite. */
export function SuiviQuetes({ g, monde, moi, ouvrir, gagner }: { g: GameState; monde: WorldMap; moi: PlayerId; ouvrir: () => void; gagner: () => void }): ReactElement {
  const treve = joursDeTreve(g);
  const clans = clansDe(g, monde, moi);
  const sursis = clans.find((c) => c.mien)?.sursis ?? null;
  const rivaux = clans.filter((c) => !c.mien);
  const fin = joursAvantLaFin(g);
  const comptes = fin === null ? [] : classementDesConquerants(g);
  const rang = comptes.findIndex((c) => c.player === moi);
  const serment = sermentEnCours(g);
  const seuil = seuilDuSerment(g);
  const but = seuil ? `Tenez ${seuil.cites} cités sur ${seuil.total}, ou soyez la dernière bannière debout. Cliquez pour voir où en est chaque clan.` : fin === null ? 'Soyez la dernière bannière debout. Cliquez pour voir où en est chaque clan.' : 'Au dernier soir, le meilleur conquérant l’emporte. Cliquez pour voir le compte de chaque clan.';
  return (
    <div className="tuile suivi-q">
      <button type="button" id="comment-gagner" className={`but-q${sursis === null && (!serment || serment.player === moi) ? '' : ' alerte'}`} onClick={gagner} {...bulle(<><strong>Comment gagner (V)</strong>{but}</>)}>
        <Icon name="competence_seigneurie" size={22} />
        {sursis !== null ? (
          <><b>Sans cité</b><small>{jours(sursis)}</small></>
        ) : fin !== null ? (
          <><b>{fin > 1 ? `Encore ${fin} jours` : 'Dernier jour !'}</b><small>{rang ? `${rang + 1}e` : '1er'} · {comptes[rang]?.total} pts</small></>
        ) : serment ? (
          <><b>Serment{'\u00a0'}: {jours(serment.reste)}</b><Fanion de={serment.player} /></>
        ) : (
          <>
            <b>Rivaux debout</b>
            {rivaux.length < 4 ? <span className="fanions-q" aria-hidden="true">{rivaux.map((c) => <Fanion key={c.id} de={c.id} tombe={!c.debout} />)}</span> : null}
            <small>{rivaux.filter((c) => c.debout).length}</small>
          </>
        )}
      </button>
      <button type="button" className="reste-q" onClick={ouvrir} {...bulle(<><strong>Quêtes (J)</strong>Les grandes affaires du pays : elles aident, elles ne font pas gagner. Cliquez pour le détail.</>)}>
        {grandesQuetes(g, monde, moi).map((q) => (
          <span key={q.id} className={q.gagnant ? 'pris' : ''}>
            <img src={IMAGES[q.id]} alt="" />
            <b>{COURTS[q.id]}</b>
            {q.gagnant ? <Fanion de={q.gagnant} /> : <Jalons q={q} />}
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
    </div>
  );
}

/* ── Et maintenant ? ─────────────────────────────────────────────────────── */

/** Les champs de marche déjà mesurés : ils ne changent qu'avec le jour, ou quand le héros a bougé. */
let mesures: { monde: WorldMap; champs: Map<string, Int32Array> } | null = null;

/** Un héros à la fois, une fois la fenêtre dessinée : elle s'ouvre sans attendre. `null` tant qu'il en reste. */
function useDeparts(g: GameState, monde: WorldMap, moi: PlayerId): Depart[] | null {
  const debout = herosDebout(g, moi).map((hero) => ({ hero, clef: [g.seed, g.turn, hero.uid, hero.at.col, hero.at.row].join('.') }));
  if (mesures?.monde !== monde) mesures = { monde, champs: new Map() };
  const { champs } = mesures;
  const reste = debout.find((d) => !champs.has(d.clef));
  const [, redessiner] = useState(0);
  useEffect(() => {
    if (!reste) return;
    const t = setTimeout(() => {
      /* ceux d'hier ne serviront plus */
      for (const k of champs.keys()) if (!debout.some((d) => d.clef === k)) champs.delete(k);
      champs.set(reste.clef, champDeMarche(monde, g, reste.hero, g.players[moi]!.fog));
      redessiner((n) => n + 1);
    }, champs.size ? 16 : 120);
    return () => clearTimeout(t);
    /* le reste suit : un héros mesuré change `reste`, un autre écran qui se redessine n'y change rien */
  }, [monde, champs, reste?.clef]);
  return reste ? null : debout.map(({ hero, clef }) => ({ hero, champ: champs.get(clef)! }));
}

const IMAGES_BUTS: Record<ButProche['genre'], string> = { bourg: '/img/carte/village.webp', sceau: '/img/carte/sceau.webp', maison: '/img/carte/maison-tresor.webp', montjoie: '/img/carte/obelisque.webp', adverse: '/img/carte/ville.webp' };
const RIEN: Record<'bourg' | 'sceau' | 'montjoie', { titre: string; texte: string }> = {
  bourg: { titre: 'Un bourg libre', texte: 'Il en reste, mais aucun en vue. Envoyez quelqu’un voir.' },
  sceau: { titre: 'Un Sceau, un montjoie', texte: 'Ni l’un ni l’autre en vue. Du haut d’un belvédère, on y verrait plus clair.' },
  montjoie: { titre: 'Un montjoie', texte: 'Aucun en vue. Du haut d’un belvédère, on y verrait plus clair.' },
};

function pourquoi(g: GameState, b: ButProche): string {
  if (b.genre === 'bourg') return 'Un bourg sans maître. Il paie chaque matin qui lui rend visite le premier.';
  if (b.genre === 'sceau') return 'Un Sceau des Marches : trois ouvrent la Maison du Trésor.';
  if (b.genre === 'maison') return soireeDe(g) ? 'Pas besoin de Sceaux, ce soir : battez la garde, et elle compte pour vous.' : 'Vos trois Sceaux en ouvrent la porte.';
  if (b.genre === 'montjoie') return 'Un morceau de la carte de Guy II dort dessous.';
  return `La cité ennemie la plus proche. Elle est à ${playerName(g, b.owner!)}.`;
}

/** Une ligne du carnet : une image, deux phrases, et le chemin quand on le connaît. */
function Ligne({ image, titre, note, at, fermer, children, id }: { image: string; titre: ReactNode; note?: ReactNode; at: MapCoord | null; fermer: () => void; children: ReactNode; id: string }): ReactElement {
  return (
    <div data-but={id} style={{ display: 'grid', gridTemplateColumns: '46px minmax(0,1fr) auto', gap: '2px 12px', alignItems: 'center' }}>
      <img src={image} alt="" style={{ width: 46, height: 46, objectFit: 'contain' }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 10px' }}>
          <b>{titre}</b>
          {note ? <b className="ton-or">{note}</b> : null}
        </div>
        <p className="petit doux" style={{ margin: 0 }}>{children}</p>
      </div>
      {at ? (
        <Bouton taille="mini" icone="oeil" onClick={() => { fermer(); regie().regarder(at, 16); }}>
          Voir
        </Bouton>
      ) : <span />}
    </div>
  );
}

const bloc = { display: 'grid', gap: 10, padding: 14 } as const;

function EtMaintenant({ g, monde, moi, fermer }: { g: GameState; monde: WorldMap; moi: PlayerId; fermer: () => void }): ReactElement {
  const departs = useDeparts(g, monde, moi);
  const buts = departs ? butsProches(g, monde, moi, departs) : [];
  const quand = (b: ButProche): string => {
    if (b.jours === null || !b.avec) return 'route barrée';
    const qui = departs && departs.length > 1 ? `, avec ${heroName(g.heroes[b.avec]!)}` : '';
    return (b.jours > 1 ? `${b.jours} jours` : 'aujourd’hui') + qui;
  };
  /* ce qu'on n'a pas encore trouvé se dit aussi : c'est une raison de partir */
  const tresor = grandesQuetes(g, monde, moi).find((q) => q.id === 'tresor');
  const pierre = soireeDe(g) ? 'montjoie' : 'sceau';
  const reste = { bourg: Object.values(g.towns).some((t) => !t.owner), [pierre]: (pierre === 'sceau' && g.players[moi]!.seals.length < 3) || (tresor !== undefined && !tresor.gagnant) };
  const manque = (['bourg', pierre] as const).filter((k) => reste[k] && !buts.some((b) => b.genre === k || (k !== 'bourg' && /^(sceau|maison|montjoie)$/.test(b.genre))));
  const ligne = (b: ButProche): ReactElement => (
    <Ligne key={b.genre} id={b.genre} image={IMAGES_BUTS[b.genre]} titre={b.nom} note={departs?.length ? quand(b) : undefined} at={b.at} fermer={fermer}>
      {pourquoi(g, b)}
    </Ligne>
  );
  return (
    <article className="tuile" style={{ ...bloc, minHeight: 208, alignContent: 'start' }} data-maintenant>
      <h3 className="ton-or">Et maintenant ?</h3>
      {departs ? (
        <>
          {buts.map(ligne)}
          {manque.map((k) => (
            <Ligne key={k} id={`${k}-inconnu`} image={IMAGES_BUTS[k]} titre={RIEN[k].titre} at={null} fermer={fermer}>
              {RIEN[k].texte}
            </Ligne>
          ))}
        </>
      ) : (
        <p className="petit doux">On déplie la carte et l’on compte les étapes.</p>
      )}
    </article>
  );
}

const CLEFS_DAMES = { mimi: 'Mimi vous attend. Elle a quelque chose à vous dire, cette semaine.', lilette: 'Lilette a remué son chaudron. Il est question du temps qu’il fera.' } as const;

function passe(l: LaissezPasser): { texte: string; at: MapCoord | null } {
  if (l.obtenu) return l.depot ? { texte: 'Laissez-passer en poche, et vous savez où est le dépôt. Il n’y a plus qu’à se servir.', at: l.depot } : { texte: 'Laissez-passer en poche. Le dépôt, lui, reste à trouver.', at: null };
  if (l.bureau) return { texte: l.depot ? 'Dépôt vu, bureau vu : passez au bureau d’abord.' : 'Bureau vu. Le laissez-passer s’y donne à qui le demande.', at: l.bureau };
  return { texte: 'Dépôt vu, bureau à trouver.', at: null };
}

/** Ce qu'on a commencé : histoires en route, dames qui attendent, papiers de la douane. */
function EnRoute({ g, monde, moi, fermer }: { g: GameState; monde: WorldMap; moi: PlayerId; fermer: () => void }): ReactElement | null {
  const histoires = aventuresEnCours(g, monde, moi);
  const dames = Object.values(g.objects).filter((o) => (o.data.dame === 'mimi' || o.data.dame === 'lilette') && dameAttend(g, moi, o));
  const papiers = laissezPasser(g, monde, moi);
  if (!histoires.length && !dames.length && !papiers.length) return null;
  return (
    <article className="tuile" style={bloc} data-en-route>
      <h3 className="ton-or">En route</h3>
      {histoires.map((a) => (
        <Ligne key={a.id} id={`aventure-${a.id}`} image="/img/carte/quete.webp" titre={a.titre} note={a.fait ? <Jalons q={a} /> : undefined} at={a.at} fermer={fermer}>
          {a.but}
        </Ligne>
      ))}
      {dames.map((o) => {
        const d = o.data.dame as keyof typeof CLEFS_DAMES;
        return (
          <Ligne key={o.uid} id={`dame-${d}`} image={`/img/portraits/${d}.webp`} titre={String(o.data.name)} at={o.entrance} fermer={fermer}>
            {CLEFS_DAMES[d]}
          </Ligne>
        );
      })}
      {papiers.map((l) => {
        const p = passe(l);
        return (
          <Ligne key={l.couleur} id={`passe-${l.couleur}`} image={l.obtenu || !l.bureau ? '/img/carte/garde-frontiere.webp' : '/img/carte/tente-clef.webp'} titre={`Saisies de la douane ${l.couleur}`} at={p.at} fermer={fermer}>
            {p.texte}
          </Ligne>
        );
      })}
    </article>
  );
}

/** Le détail, en tête du journal. */
export function Quetes({ g, monde, moi, fermer }: { g: GameState; monde: WorldMap; moi: PlayerId; fermer: () => void }): ReactElement {
  const treve = joursDeTreve(g);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <EtMaintenant g={g} monde={monde} moi={moi} fermer={fermer} />
      <EnRoute g={g} monde={monde} moi={moi} fermer={fermer} />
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
                {q.unite ? <span className="petit doux">avant de signer le Grand Livre</span> : <b>{q.fait} sur {q.total}</b>}
              </p>
              {q.gagnant ? (
                <p className={aMoi ? 'ton-vert' : 'ton-rouge'}>{aMoi ? 'Le gros lot est chez vous.' : `Trop tard : ${playerName(g, q.gagnant)} est parti avec le gros lot.${q.id === 'sceaux' ? ' La Maison du Trésor, elle, reste à prendre.' : ''}${q.id === 'rochers' && q.fait < q.total ? ' Les rochers paient encore ceux qui les touchent.' : ''}`}</p>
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
