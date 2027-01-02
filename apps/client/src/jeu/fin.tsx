/** La fin d'une partie : l'affiche à envoyer, le compte de chacun, et le gros bouton de la revanche. */
import { useEffect, useState, type ReactElement } from 'react';
import { soireeDe, standings, type GameState, type PlayerId } from '@auvergne/engine';
import { VersionComplete } from '../edition/accueil.js';
import { PUBLIQUE } from '../edition/index.js';
import { dire } from '../online/partie.js';
import { nombre, pluriel } from '../screens/format.js';
import { poserNotice, useApp } from '../state/store.js';
import { Bouton, Fanion, Fenetre, Icon } from '../ui/bases.js';
import { composerAffiche, dessinerAffiche, envoyerAffiche, saitEnvoyer } from './affiche.js';
import { PointsGagnes } from './classement.js';
import { Medaillon } from './dames.js';
import { nomNu } from './nouvelles.js';
import { relancer, rentrer } from './revanche.js';
import { estAuxNotres, vainqueurDe } from './tableaux.js';

export function GrandeFin({ g, moi, raison }: { g: GameState; moi: PlayerId; raison: string }): ReactElement {
  const setup = useApp((s) => s.setup);
  const enLigne = useApp((s) => s.enLigne);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [ratee, setRatee] = useState(false);
  const [travail, setTravail] = useState(false);
  /* éliminé pendant que les autres continuent : l'affiche et la revanche attendront la vraie fin */
  const finie = g.phase === 'termine' || !enLigne;
  useEffect(() => {
    if (!finie) return;
    let url: string | null = null;
    let parti = false;
    void dessinerAffiche(composerAffiche(g, setup)).catch(() => null).then((blob) => {
      if (parti) return;
      if (!blob) return setRatee(true);
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    });
    return () => {
      parti = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [finie]);
  const v = vainqueurDe(g);
  const fete = estAuxNotres(g, setup, v, moi, enLigne !== null);
  const soiree = soireeDe(g);
  const titre = v === moi ? 'Le Forez est à vous' : fete ? `${nomNu(g, v!)} règne sur le Forez` : soiree && g.players[moi]?.alive ? 'La soirée est finie' : 'La bannière est tombée';
  const encore = (): void => {
    setTravail(true);
    void relancer().catch((e: unknown) => {
      setTravail(false);
      poserNotice(enLigne ? dire(e) : 'La carte est restée coincée dans son étui. Réessayez.');
    });
  };
  const envoyer = (): void => void (image && envoyerAffiche(image.blob).then((gardee) => gardee && poserNotice('L’affiche est dans vos téléchargements.')));
  return (
    <Fenetre
      titre={titre}
      icone={<Icon name={fete ? 'banniere' : 'parchemin'} size={40} />}
      large={finie && !ratee ? 940 : 640}
      pied={
        <div className="suites">
          {finie ? <Bouton id="revanche" genre="or" taille="grand" icone="epee" son="clic_lourd" inactif={travail} onClick={encore}>{travail ? 'On remet la table…' : 'Revanche !'}</Bouton> : null}
          {image ? <Bouton id="envoyer-affiche" taille="grand" icone="parchemin" onClick={envoyer}>{saitEnvoyer(image.blob) ? 'Envoyer l’affiche' : 'Garder l’affiche'}</Bouton> : null}
          <Bouton id="rentrer" genre="nu" inactif={travail} onClick={() => rentrer()}>Retour à l’accueil</Bouton>
        </div>
      }
    >
      <div className={`fin-de-partie${finie && !ratee ? '' : ' seule'}`}>
        <PointsGagnes g={g} moi={moi} />
        {finie && !ratee ? <div className="affiche">{image ? <img id="affiche" src={image.url} alt={`L’affiche de la partie : ${nomNu(g, v ?? moi)} l’emporte.`} /> : <p className="conte">Mimi cherche ses pinceaux…</p>}</div> : null}
        <div>
          <p className="r-dit"><Medaillon de="mimi" taille={64} /><span className="conte">«&nbsp;{fete ? 'C’est bien. Maintenant, tu mets la table.' : 'On te garde ta chaise près du feu. C’est là que se préparent les revanches.'}&nbsp;»</span></p>
          <p className="doux">{(finie && g.endReason) || raison}</p>
          <hr className="filet" />
          {standings(g).map((x) => (
            <div key={x.player} className="rang-fin">
              <span><Fanion de={x.player} /> {nomNu(g, x.player)}{g.players[x.player]?.kind === 'ia' ? <small className="doux"> (ordinateur)</small> : null}</span>
              <b className="nb">{soiree ? pluriel(x.total, 'point') : nombre(x.total)}</b>
            </div>
          ))}
          <p className="petit doux" style={{ marginTop: 8 }}>{pluriel(Math.min(g.turn, soiree?.jours ?? g.turn), 'jour')} de campagne.{finie && enLigne ? ' La revanche remet la même table : il n’y aura plus qu’à envoyer le lien.' : ''}{finie ? '' : ' Les autres continuent sans vous : l’affiche et la revanche viendront quand tout sera joué.'}</p>
          {PUBLIQUE && finie ? <p className="suite-publique"><VersionComplete /></p> : null}
        </div>
      </div>
    </Fenetre>
  );
}
