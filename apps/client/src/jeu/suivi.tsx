/** En ligne : garder le pouls de la partie ouverte, et dire ce qui cloche entre elle et le serveur. */
import { useEffect, type ReactElement } from 'react';
import { reprendreMain } from '../online/api.js';
import { brancherSpectacle, dire, rupture, suivrePartie } from '../online/partie.js';
import { panne } from '../online/relais.js';
import { obtenirSession, useSession } from '../online/session.js';
import { navigate } from '../router.js';
import { retenirEnLigne } from '../state/persistence.js';
import { poserNotice, quitterPartie, useApp } from '../state/store.js';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { regie } from './regie.js';

export function SuiviEnLigne(): ReactElement | null {
  const code = useApp((s) => s.enLigne);
  useEffect(() => {
    if (!code) return;
    brancherSpectacle((base, coups, fin) => regie().assister(base, coups, fin));
    const cesser = suivrePartie(code);
    return () => {
      cesser();
      brancherSpectacle(null);
    };
  }, [code]);
  return code ? <Bandeau code={code} /> : null;
}

/** Un mot en haut de l'écran, sans jamais empêcher de jouer. */
function Bandeau({ code }: { code: string }): ReactElement | null {
  const attend = utiliser(panne, (p) => p.enAttente);
  const e = useSession(obtenirSession(code));
  const confiee = e.etat?.statut === 'en_cours' && e.etat.joueurs.some((j) => j.moi && j.confiee);
  if (!attend && !confiee) return null;
  return (
    <div className="tuile" role="status" style={{ position: 'fixed', zIndex: 27, top: 'calc(66px + var(--ht))', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 10, alignItems: 'center', padding: '6px 14px', maxWidth: '92vw', fontSize: '.92em' }}>
      <Icon name="sablier" size={20} />
      {attend ? (
        <span id="coup-en-attente" style={{ whiteSpace: 'nowrap' }}>Coup en attente d’envoi</span>
      ) : (
        <>
          <span>L’ordinateur tient votre bannière.</span>
          <Bouton taille="mini" genre="or" onClick={() => void reprendreMain(code).then(() => obtenirSession(code).rafraichir(true), (x: unknown) => poserNotice(dire(x)))}>La reprendre</Bouton>
        </>
      )}
    </div>
  );
}

/** Le jeu a changé de version sous la partie : on explique, et on laisse deux portes ouvertes. */
export function Rupture(): ReactElement | null {
  const message = utiliser(rupture, (r) => r.message);
  if (!message) return null;
  const partir = (): void => {
    rupture.poser({ message: null });
    retenirEnLigne(null);
    navigate({ name: 'accueil' });
    regie().quitter();
    quitterPartie();
  };
  return (
    <Fenetre titre="Le jeu a changé en chemin" icone={<Icon name="sablier" size={34} />} large={460} onFermer={partir} pied={<><Bouton onClick={partir}>Retour au menu</Bouton><Bouton id="recharger" genre="or" onClick={() => location.reload()}>Recharger la page</Bouton></>}>
      <p>{message}</p>
      <p className="doux" style={{ marginTop: 10 }}>Rechargez d’abord la page, par acquit de conscience. Si rien ne change, revenez au menu et levez de nouvelles bannières.</p>
    </Fenetre>
  );
}
