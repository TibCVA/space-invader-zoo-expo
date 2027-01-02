/** Le royaume en un coup d'œil, le journal, et le menu de partie. */
import { useMemo, useState, type ReactElement } from 'react';
import { HEROES } from '@auvergne/content';
import { conquete, objectiveSentence, playerIncomeOf, soireeDe, standings, upkeepOf, victoryProgress, weekSummary } from '@auvergne/engine';
import { proprietaireLieu } from '../carte/pavois.js';
import { commandeDeGabelle, gabelleDe } from '../screens/politiques.js';
import { calendrier, NOMS_VICTOIRE, nombre } from '../screens/format.js';
import { navigate } from '../router.js';
import { dispatch, quitterPartie, selectionner, useApp, viderSauvegarde } from '../state/store.js';
import { Armee, Bouton, couleurDe, Cout, Fanion, Fenetre, Icon, Onglets, Portrait } from '../ui/bases.js';
import { Exploits } from './exploits.js';
import { Quetes } from './quetes.js';
import { regie } from './regie.js';

export function Royaume({ fermer }: { fermer: () => void }): ReactElement | null {
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const [o, setO] = useState<'terres' | 'rivaux' | 'exploits'>('terres');
  const lieux = useMemo(() => {
    const m = new Map<string, number>();
    if (g && moi) for (const x of Object.values(g.objects)) if (x.kind === 'mine' && proprietaireLieu(g, x) === moi) m.set(String(x.data['resource'] ?? 'ecus'), (m.get(String(x.data['resource'] ?? 'ecus')) ?? 0) + 1);
    return [...m];
  }, [g, moi]);
  if (!g || !moi) return null;
  const p = g.players[moi]!;
  const rang = standings(g);
  const v = victoryProgress(g);
  const soiree = soireeDe(g) !== null;
  const gab = gabelleDe(g, moi);
  return (
    <Fenetre titre={`Royaume de ${p.name}`} onFermer={fermer} large={900} icone={<Icon name="banniere" size={34} />}>
      <p className="conte" style={{ marginBottom: 10 }}>{objectiveSentence(g)}</p>
      <Onglets liste={[{ id: 'terres', nom: 'Mes terres' }, { id: 'rivaux', nom: 'Les maisons' }, { id: 'exploits', nom: 'Exploits' }]} actif={o} onChange={setO} />
      {o === 'terres' ? (
        <>
          <div className="stats">
            <div style={{ gridColumn: '1/-1' }}>
              Revenu quotidien <Cout cout={playerIncomeOf(g, moi)} signe />
            </div>
            <div>
              Entretien des armées <b>{nombre(upkeepOf(g, moi))} écus</b>
            </div>
            <div>
              Gisements <b>{lieux.reduce((a, [, n]) => a + n, 0)}</b>
            </div>
          </div>
          <div className="choix" style={{ '--m': '360px', marginTop: 12 } as never}>
            {p.towns.map((u) => {
              const t = g.towns[u];
              return t ? (
                <button key={u} type="button" className="tuile ecu" onClick={() => { fermer(); regie().allerEnCite(u); }}>
                  <img src={`/img/batiments/${t.faction}-capitole.webp`} alt="" />
                  <div>
                    <h4>{t.name}</h4>
                    <div className="petit doux">
                      {t.built.length} ouvrages · {t.builtThisTurn ? 'chantier terminé aujourd’hui' : 'prête à bâtir'}
                    </div>
                    <div className="petit">{t.garrison.filter(Boolean).length ? `${t.garrison.filter(Boolean).length} troupes en garnison` : 'Garnison vide'}</div>
                  </div>
                </button>
              ) : null;
            })}
          </div>
          <div style={{ display: 'grid', gap: 9, marginTop: 12, '--t': 'min(46px,calc((100vw - 150px)/7))' } as never}>
            {p.heroes.map((u) => {
              const h = g.heroes[u];
              return h ? (
                <div key={u} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <Portrait heros={h.def} niveau={h.level} taille={54} couleur={couleurDe(moi)} onClick={() => { fermer(); selectionner({ kind: 'heros', uid: u }); regie().carte?.choisir(u, true); }} aide={HEROES[h.def]?.name} />
                  {h.downUntilTurn > g.turn ? <span className="petit ton-rouge">Vaincu, de retour à la cité au jour {h.downUntilTurn}.</span> : <Armee piles={h.army} />}
                </div>
              ) : null;
            })}
          </div>
          {gab.detenteur ? (
            <div style={{ marginTop: 14 }}>
              <h3 style={{ color: '#f4d391' }}>La gabelle</h3>
              <p className="petit doux" style={{ margin: '3px 0 8px' }}>Vous tenez le sel. Reste à savoir jusqu’où saler l’addition.</p>
              <div className="choix">
                {gab.offres.map((x) => (
                  <button key={x.id} type="button" className="tuile carton" aria-pressed={x.enVigueur} onClick={() => dispatch(commandeDeGabelle(x.id))}>
                    <h3>{x.nom}</h3>
                    <div className="petit">+{x.apercu.ecus} écus, +{x.apercu.sel} sel, agitation {x.apercu.unrest}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : o === 'rivaux' ? (
        <>
          <p className="petit doux">
            Victoire : {NOMS_VICTOIRE[v.mode] ?? v.mode}.
          </p>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
            <thead>
              <tr className="petit doux" style={{ textAlign: 'right' }}>
                <th style={{ textAlign: 'left' }}>Maison</th>
                <th>Cités</th>
                <th>{soiree ? 'Rivaux battus' : 'Sceaux'}</th>
                <th>{soiree ? 'Points' : 'Renom'}</th>
              </tr>
            </thead>
            <tbody>
              {rang.map((r) => {
                const q = g.players[r.player]!;
                const x = v.perPlayer.find((y) => y.player === r.player);
                return (
                  <tr key={r.player} style={{ borderTop: '1px solid #ffffff18', textAlign: 'right', opacity: q.alive ? 1 : 0.45 }} className="nb">
                    <td style={{ textAlign: 'left', padding: '9px 0' }}>
                      <Fanion de={r.player} /> <b className={r.player === moi ? 'ton-or' : ''}>{q.name}</b> <span className="petit doux">{q.kind === 'ia' ? 'ordinateur' : ''}{q.alive ? '' : ' éteinte'}</span>
                    </td>
                    <td>{q.towns.length}</td>
                    <td>{soiree ? conquete(g, r.player).lignes.find((l) => l.nature === 'batailles')!.nombre : (x?.seals ?? 0)}</td>
                    <td>{nombre(r.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : (
        <Exploits g={g} moi={moi} />
      )}
    </Fenetre>
  );
}

export function Journal({ fermer }: { fermer: () => void }): ReactElement | null {
  const g = useApp((s) => s.game);
  const monde = useApp((s) => s.world);
  const moi = useApp((s) => s.localPlayer);
  const [o, setO] = useState<'quetes' | 'passe'>('quetes');
  if (!g || !moi || !monde) return null;
  const w = weekSummary(g);
  const l = [...g.journal].filter((e) => e.player === moi || e.player === null || e.portee === 'publique').reverse().slice(0, 90);
  let jour = -1;
  return (
    <Fenetre titre="Journal de campagne" onFermer={fermer} large={680} icone={<Icon name="parchemin" size={34} />}>
      <Onglets liste={[{ id: 'quetes', nom: 'Quêtes' }, { id: 'passe', nom: 'Ce qui s’est passé' }]} actif={o} onChange={setO} />
      {o === 'quetes' ? <Quetes g={g} monde={monde} moi={moi} fermer={fermer} /> : null}
      {o === 'passe' && w.name ? (
        <div className="tuile" style={{ padding: 12, marginBottom: 12 }}>
          <h4 className="ton-or">{w.name}</h4>
          <p className="conte">{w.text}</p>
        </div>
      ) : null}
      {o !== 'passe' ? null : l.length ? (
        l.map((e, i) => {
          const neuf = e.turn !== jour;
          jour = e.turn;
          return (
            <div key={i}>
              {neuf ? <h4 style={{ color: '#f4d391', margin: '12px 0 4px' }}>{calendrier(e.turn)}</h4> : null}
              <p style={{ padding: '3px 0 3px 14px', borderLeft: '2px solid #7a5c2b' }}>{e.text}</p>
            </div>
          );
        })
      ) : (
        <p className="conte">Rien encore. C’est le moment de faire des bêtises.</p>
      )}
    </Fenetre>
  );
}

export function MenuPartie({ fermer, table }: { fermer: () => void; table: () => void }): ReactElement {
  const [sur, setSur] = useState(false);
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  const enLigne = regie().enLigne;
  const partir = (): void => {
    /* un téléphone qui rechigne à écrire ne retient personne : la partie est déjà gardée à chaque coup */
    void Promise.race([viderSauvegarde(), new Promise((r) => setTimeout(r, 1500))]).finally(() => {
      navigate('#/', true);
      regie().quitter();
      quitterPartie();
    });
  };
  return (
    <Fenetre titre="Une pause ?" onFermer={fermer} large={400}>
      <div style={{ display: 'grid', gap: 10, padding: '4px 0' }}>
        <Bouton genre="or" classe="large" onClick={fermer}>Reprendre</Bouton>
        {enLigne ? <Bouton id="menu-table" classe="large" icone="banniere" onClick={table}>La table : inviter, passer un tour, partir</Bouton> : null}
        <Bouton classe="large" icone="engrenage" onClick={() => { fermer(); navigate({ name: 'options' }); }}>Options</Bouton>
        <Bouton classe="large" icone="livre" onClick={() => { fermer(); navigate({ name: 'codex' }); }}>Codex du Forez</Bouton>
        <Bouton classe="large" icone="cite" onClick={partir} aide="La partie est sauvegardée en continu : vous la retrouverez telle quelle.">Sauver et quitter</Bouton>
        {!g || g.activePlayer !== moi ? null : sur ? (
          <Bouton genre="rouge" classe="large" onClick={() => { fermer(); dispatch({ type: 'Surrender' }); }}>Oui, je me rends</Bouton>
        ) : (
          <Bouton genre="nu" classe="large" onClick={() => setSur(true)}>Abaisser ma bannière…</Bouton>
        )}
        {enLigne ? <p className="petit doux" style={{ textAlign: 'center' }}>Partie en ligne : le serveur garde tout.</p> : null}
      </div>
    </Fenetre>
  );
}


