/** « Comment gagner » : le but en une phrase, qui tient encore debout, et ce que tout le reste rapporte. */
import type { ReactElement } from 'react';
import { grandesQuetes, playerName, treveJusquau, type GameState, type GrandeQuete, type PlayerId, type WorldMap } from '@auvergne/engine';
import { Bouton, couleurDe, Fanion, Fenetre, Icon, Portrait, style } from '../ui/bases.js';
import { pluriel } from '../screens/format.js';
import { clansDe, rivauxDebout, type Clan } from './clans.js';
import { IMAGES, jours, joursDeTreve } from './quetes.js';
import { regie } from './regie.js';
import { useApp } from '../state/store.js';

/** Le gros lot de chaque grande quête, en une ligne. */
const GAINS: Record<GrandeQuete['id'], string> = {
  rochers: 'La Couronne des Trois Rochers, à porter.',
  tresor: '15 000 écus, des matériaux, et une cassette qui se remplit seule.',
  sceaux: '10 000 écus, un beau collier, et votre nom dans le Grand Livre.',
};

function etat(c: Clan): { ton: string; texte: string } {
  if (!c.debout) return { ton: 'tombe', texte: c.tombeLe ? `Tombé le jour ${c.tombeLe}` : 'Tombé' };
  if (c.sursis !== null) return { ton: 'sursis', texte: c.sursis > 1 ? `Sans cité : ${c.sursis} jours` : 'Sans cité : dernier jour' };
  return { ton: 'debout', texte: 'Debout' };
}

function cites(c: Clan): string {
  if (!c.debout) return 'Rideau.';
  if (c.mien) return c.cites.length ? pluriel(c.cites.length, 'cité', 'cités') : 'Vite, une cité !';
  if (c.sursis !== null) return 'Une cité, ou c’est fini.';
  return c.cites.length ? `${pluriel(c.cites.length, 'cité repérée', 'cités repérées')} : à prendre` : 'Aucune cité repérée : à trouver';
}

function LigneClan({ c, voir }: { c: Clan; voir: () => void }): ReactElement {
  const e = etat(c);
  return (
    <li className={`clan-v ${e.ton}`} data-clan={c.id} style={style({ '--c': couleurDe(c.id) })}>
      {c.heros ? <Portrait heros={c.heros} taille={52} couleur={couleurDe(c.id)} /> : <span className="sans-tete"><Fanion de={c.id} /></span>}
      <div>
        <span className="nom-v">
          <Fanion de={c.id} /> <b>{c.nom}</b> <span className="petit doux">· {c.mien ? 'vous' : c.ordinateur ? 'ordinateur' : 'un vrai cousin'}</span>
        </span>
        <span className="petit">{cites(c)}</span>
      </div>
      <span className="etat-v">{e.texte}</span>
      {!c.mien && c.debout && c.cites.length ? <Bouton taille="mini" icone="oeil" onClick={voir}>Voir</Bouton> : null}
    </li>
  );
}

export function CommentGagner({ g, monde, moi, fermer, quetes }: { g: GameState; monde: WorldMap; moi: PlayerId; fermer: () => void; quetes: () => void }): ReactElement {
  const setup = useApp((s) => s.setup);
  const clans = clansDe(g, monde, moi, setup);
  const reste = rivauxDebout(g, moi);
  const treve = joursDeTreve(g);
  return (
    <Fenetre titre="Comment gagner" onFermer={fermer} large={700} icone={<Icon name="competence_seigneurie" size={36} />}>
      <div className="victoire">
        <p className="but-v">
          Soyez la <b>dernière bannière debout</b> : prenez toutes les cités des autres clans.
          <small>Un clan sans cité a sept jours pour en reprendre une. Après, il est éliminé.</small>
        </p>
        <h3>{reste > 1 ? `Encore ${reste} rivaux à abattre` : 'Plus qu’un rival à abattre'}</h3>
        <ul className="clans-v">
          {[...clans].sort((a, b) => Number(b.mien) - Number(a.mien) || Number(b.debout) - Number(a.debout)).map((c) => (
            <LigneClan key={c.id} c={c} voir={() => { fermer(); regie().regarder(c.cites[0]!, 16); }} />
          ))}
        </ul>
        {treve > 0 ? (
          <div className="treve-v">
            <Icon name="cloche" size={40} />
            <p>
              <b>Trêve de Dieu : {treve > 1 ? `encore ${jours(treve)}` : jours(treve)}.</b> D’ici au soir du jour {treveJusquau(g)}, personne ne peut attaquer une capitale. Les bourgs, les mines et les héros, eux, ne sont pas protégés.
            </p>
          </div>
        ) : null}
        <h3 className="avec-b">Les quêtes aident, sans faire gagner <Bouton taille="mini" onClick={quetes}>Détail</Bouton></h3>
        <ul className="lots-v">
          {grandesQuetes(g, monde, moi).map((q) => (
            <li key={q.id}>
              <img src={IMAGES[q.id]} alt="" />
              <span>
                <b>{q.titre}</b>
                <span className="petit">{q.gagnant ? (q.gagnant === moi ? 'Le gros lot est chez vous.' : `Déjà emporté par ${playerName(g, q.gagnant)}.`) : GAINS[q.id]}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Fenetre>
  );
}
