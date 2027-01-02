/** Le siège d'ouverture : Mimi conseille par-dessus la bataille, puis propose une vraie partie. */
import { useEffect, useState, type ReactElement } from 'react';
import { FinDuSiegePublic } from '../edition/fin-siege.js';
import { PUBLIQUE } from '../edition/index.js';
import { leconDuMoment, MOTS, type Lecon } from '../logique/lecon.js';
import { navigate } from '../router.js';
import { Bouton, Fenetre, Icon, sonner } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { BilanDeBataille, Pertes } from './combat.js';
import { Medaillon } from './dames.js';
import { insecable } from './ecrans.js';
import { jouer } from './menus.js';
import { regie } from './regie.js';

export function LeconDeMimi(): ReactElement | null {
  const c = utiliser(regie().etat, (e) => e.combat);
  const libre = utiliser(regie().etat, (e) => !e.occupe && !e.bilan && !e.chargement);
  const quoi = c ? leconDuMoment(c) : null;
  /* un conseil suivi ou refermé ne revient pas ; au bout d'un round, il a fait son temps */
  const [dit, dire] = useState<{ quoi: Lecon; round: number; ferme: boolean } | null>(null);
  useEffect(() => {
    if (!c || !quoi || !libre) return;
    dire((d) => (d?.quoi === quoi ? d : { quoi, round: c.round, ferme: false }));
  }, [c, quoi, libre]);
  if (!c || !quoi || !libre || dit?.quoi !== quoi || dit.ferme || c.round > dit.round + 1) return null;
  return (
    <button type="button" className="tuile lecon" data-lecon={quoi} aria-live="polite" key={quoi} onClick={() => { sonner('page'); dire({ ...dit, ferme: true }); }}>
      <Medaillon de="mimi" taille={58} />
      <span className="conte">«&nbsp;{insecable(MOTS[quoi])}&nbsp;»</span>
      <Icon name="fermer" size={16} />
    </button>
  );
}

export function FinDuSiege(): ReactElement | null {
  const b = utiliser(regie().etat, (e) => e.bilan);
  if (!b) return null;
  if (PUBLIQUE) return <FinDuSiegePublic b={b} pertes={<><Pertes b={b} camp={0} titre="Vos pertes" /><Pertes b={b} camp={1} titre="Pertes d’Agathe" /></>} />;
  if (b.propose) return <BilanDeBataille />;
  return (
    <Fenetre
      titre={b.gagne ? 'La cité est à vous' : 'La porte a tenu'}
      icone={<Icon name={b.gagne ? 'banniere' : 'tour'} size={38} />}
      large={680}
      pied={
        <>
          <Bouton id="quitter-siege" genre="nu" onClick={() => navigate({ name: 'accueil' })}>Accueil</Bouton>
          <Bouton id="rejouer-siege" genre={b.gagne ? '' : 'or'} onClick={() => void regie().ouvrirLeSiege()}>Recommencer</Bouton>
          <Bouton id="vraie-partie" genre={b.gagne ? 'or' : ''} icone="banniere" onClick={() => jouer(1)}>Une vraie partie</Bouton>
        </>
      }
    >
      <div className="mot-de-la-fin">
        <Medaillon de="mimi" taille={76} />
        <p className="replique">«&nbsp;{b.gagne ? 'Bien joué. Agathe dit que la porte était ouverte. Elle ment très bien.' : 'Agathe vous a gardé une part de tarte. Mangez, soufflez, et on recommence.'}&nbsp;»</p>
      </div>
      <div className="pertes">
        <Pertes b={b} camp={0} titre="Vos pertes" />
        <Pertes b={b} camp={1} titre="Pertes d’Agathe" />
      </div>
      {b.gagne ? (
        <div className="suite-siege">
          <h3>Et maintenant, une vraie partie ?</h3>
          <p>Tout un pays, des mines, des cités à prendre, et des cousins qui entrent sans frapper.</p>
        </div>
      ) : null}
    </Fenetre>
  );
}
