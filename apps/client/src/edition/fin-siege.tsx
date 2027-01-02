/** After the opening siege: a stranger has just learned to fight, and here is the rest of the game. No name asked. */
import { useEffect, type ReactElement, type ReactNode } from 'react';
import { BilanDeBataille } from '../jeu/combat.js';
import { Medaillon } from '../jeu/dames.js';
import { leconGardee } from '../jeu/didacticiel.js';
import { apprendre, commencerUneSoiree, reprendre, retrouverLaLecon } from '../jeu/menus.js';
import { regie, type Bilan } from '../jeu/regie.js';
import { navigate } from '../router.js';
import { partieReprenable } from '../state/persistence.js';
import { poserNotice } from '../state/store.js';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';
import { VersionComplete } from './accueil.js';

/** The siege must be left before anything else opens: its screen clears the table on the way out. */
async function ensuite(ouvrir: () => Promise<unknown>): Promise<void> {
  navigate({ name: 'accueil' });
  await new Promise((r) => setTimeout(r, 0));
  if ((await ouvrir()) === 'seule') poserNotice('Your current game could not be put away safely. Try again in a moment.');
}

export function FinDuSiegePublic({ b, pertes }: { b: Bilan; pertes: ReactNode }): ReactElement {
  /* the map has been waiting: fetch it while the visitor reads */
  useEffect(() => void (b.propose || regie().devancer()), [b.propose]);
  if (b.propose) return <BilanDeBataille />;
  const lecon = leconGardee() === 'ouverte';
  const enCours = !lecon && partieReprenable();
  return (
    <Fenetre
      titre={b.gagne ? 'The town is yours' : 'The gate held'}
      icone={<Icon name={b.gagne ? 'banniere' : 'tour'} size={38} />}
      large={620}
      pied={
        <>
          <Bouton id="quitter-siege" genre="nu" onClick={() => navigate({ name: 'accueil' })}>Home</Bouton>
          <Bouton id="rejouer-siege" genre={b.gagne ? 'nu' : 'or'} onClick={() => void regie().ouvrirLeSiege()}>{b.gagne ? 'Play again' : 'Try again'}</Bouton>
        </>
      }
    >
      <div className="mot-de-la-fin">
        <Medaillon de="mimi" taille={76} />
        <p className="replique">“{b.gagne ? 'Well done. Colette says the gate was open. She lies very well.' : 'Colette saved you a slice of pie. Eat, catch your breath, and try again.'}”</p>
      </div>
      <div className="suites-siege">
        {enCours ? <Bouton id="suite-reprendre" genre={b.gagne ? 'or' : ''} taille="grand" icone="epee" onClick={() => void ensuite(reprendre)}>Back to your game</Bouton> : null}
        <Bouton id="suite-apprendre" genre={b.gagne && !enCours ? 'or' : ''} taille="grand" icone="pas" onClick={() => void ensuite(lecon ? retrouverLaLecon : () => apprendre(false))}>
          {lecon ? 'Back to your lesson' : 'Learn the whole game'}
          <small>a real game, one step at a time</small>
        </Bouton>
        <Bouton id="suite-partie" taille="grand" icone="banniere" onClick={() => void ensuite(commencerUneSoiree)}>
          Play a short game
          <small>35 days, one county, one rival</small>
        </Bouton>
      </div>
      <details className="pertes-pliees"><summary>What it cost both sides</summary><div className="pertes">{pertes}</div></details>
      <p className="suite-publique"><VersionComplete mot="What comes next?" /></p>
    </Fenetre>
  );
}
