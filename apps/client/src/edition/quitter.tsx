/** Leaving the opening siege: nothing is at stake, so there is no ransom to talk about. */
import { type ReactElement } from 'react';
import { navigate } from '../router.js';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';

export function QuitterLeSiege({ fermer }: { fermer: () => void }): ReactElement {
  return (
    <Fenetre
      titre="Leave the siege?"
      icone={<Icon name="banniere" size={34} />}
      onFermer={fermer}
      large={480}
      pied={
        <>
          <Bouton id="quitter-siege" genre="nu" onClick={() => navigate({ name: 'accueil' })}>Leave</Bouton>
          <Bouton id="tenir-bon" genre="or" onClick={fermer}>Keep fighting</Bouton>
        </>
      }
    >
      <p>Nothing is lost: this siege is only for practice, and the gate will still be there when you come back.</p>
    </Fenetre>
  );
}
