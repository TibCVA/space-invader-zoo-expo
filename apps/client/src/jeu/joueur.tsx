/** « Qui va là ? » : le nom et le pays, demandés avant la première partie. */
import { useState, type ReactElement } from 'react';
import { JoueurSchema, NOM_MAX, parseOrMessages } from '@auvergne/protocol';
import { demanderUnCode, joueurs, lierAvec, LISTE_DES_PAYS, nomDuPays, proposition, sEffacer, sePresenter } from '../online/joueur.js';
import { dire } from '../online/partie.js';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { Medaillon } from './dames.js';

export function Drapeau({ pays }: { pays: string }): ReactElement {
  return <img className="drapeau" src={`/img/drapeaux/${pays}.svg`} alt={nomDuPays(pays)} title={nomDuPays(pays)} width={24} height={16} />;
}

/** Une action au serveur à la fois, et l'erreur en clair. */
function useEnvoi(): { travail: boolean; avis: string | null; dit: (a: string | null) => void; faire: (f: () => Promise<void>) => void } {
  const [travail, setTravail] = useState(false);
  const [avis, dit] = useState<string | null>(null);
  const faire = (f: () => Promise<void>): void => {
    if (travail) return;
    setTravail(true);
    dit(null);
    void f().catch((e: unknown) => dit(dire(e))).finally(() => setTravail(false));
  };
  return { travail, avis, dit, faire };
}

/** Le même formulaire sert à se présenter et à changer de nom. */
export function QuiJoue({ fermer, suite, passer }: { fermer: () => void; /** une fois le nom donné */ suite?: () => void; /** jouer sans se présenter, là où c'est permis */ passer?: () => void }): ReactElement {
  const deja = utiliser(joueurs, (e) => e.joueur !== null);
  const pourquoi = utiliser(joueurs, (e) => e.aRevoir?.avis ?? null);
  const [{ nom, pays }, poser] = useState(proposition);
  const [changer] = useState(deja);
  const [ailleurs, setAilleurs] = useState(false);
  const [code, setCode] = useState('');
  const [sur, setSur] = useState(false);
  const { travail, avis, dit, faire } = useEnvoi();
  const fini = (): void => (suite ?? fermer)();
  const valider = (): void => {
    if (ailleurs) return faire(async () => { await lierAvec(code); fini(); });
    const lu = parseOrMessages(JoueurSchema, { nom, pays });
    if (!lu.ok) return dit(lu.messages[0] ?? 'Ce nom ne passe pas.');
    faire(async () => { await sePresenter(lu.value); fini(); });
  };
  const pret = ailleurs ? code.replace(/[^a-z0-9]/gi, '').length === 6 : nom.trim().length > 1;
  return (
    <Fenetre
      titre={changer ? 'Votre nom de joueur' : 'Qui va là ?'}
      icone={<Icon name="banniere" size={34} />}
      large={520}
      onFermer={fermer}
      tenace
      pied={<>{passer ? <Bouton id="joueur-passer" genre="nu" inactif={travail} onClick={passer}>Plus tard</Bouton> : null}<Bouton id="joueur-valider" genre="or" taille="grand" classe="large" inactif={travail || !pret} son="clic_lourd" onClick={valider}>{travail ? 'On vous inscrit…' : ailleurs ? 'C’est moi' : changer ? 'Enregistrer' : 'C’est parti !'}</Bouton></>}
    >
      <div className="qui-joue">
        {changer ? null : <p className="r-dit"><Medaillon de="mimi" taille={60} /><span className="conte">«&nbsp;Chez moi, on dit son nom avant de s’asseoir. Et d’où l’on vient.&nbsp;»</span></p>}
        {avis ?? pourquoi ? <p className="ton-rouge" role="alert">{avis ?? pourquoi}</p> : null}
        {ailleurs ? (
          <>
            {changer ? <p className="doux">Cet appareil prendra le nom de l’autre, et leurs points se rejoindront.</p> : null}
            <p>Sur l’appareil où vous avez déjà un nom, ouvrez <b className="ton-or">Classement mondial</b>, puis <b className="ton-or">Jouer sur un autre appareil</b>. Recopiez ici le code qui s’affiche.</p>
            <input id="joueur-code" className="champ code" aria-label="Code de votre autre appareil" placeholder="ABC DEF" maxLength={9} value={code} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </>
        ) : (
          <>
            <label>
              <span>Votre nom de joueur</span>
              <input id="joueur-nom" className="champ" value={nom} maxLength={NOM_MAX} placeholder="Loïc le Terrible" autoComplete="nickname" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => poser({ nom: e.target.value, pays })} />
            </label>
            <label>
              <span>Votre pays</span>
              <span className="avec-drapeau">
                <Drapeau pays={pays} />
                <select id="joueur-pays" className="champ" value={pays} onChange={(e) => poser({ nom, pays: e.target.value })}>
                  {LISTE_DES_PAYS.map((g) => <optgroup key={g.titre} label={g.titre}>{g.pays.map((p) => <option key={p} value={p}>{nomDuPays(p)}</option>)}</optgroup>)}
                </select>
              </span>
            </label>
            <p className="petit doux">Tout le monde les verra dans le classement mondial. Un prénom ou un surnom suffit : pas de nom de famille.</p>
          </>
        )}
        <button type="button" className="lien" id="joueur-ailleurs" onClick={() => { setAilleurs(!ailleurs); dit(null); }}>{!ailleurs ? 'J’ai déjà un nom, sur un autre appareil' : changer ? 'Non, je garde ce nom-ci' : 'Je n’ai pas encore de nom'}</button>
        {changer && !ailleurs ? (
          sur ? (
            <div className="tuile sur-sur">
              <p>Votre nom, votre pays et vos points disparaissent du classement. Vos parties, elles, restent là.</p>
              <div className="rang-boutons"><Bouton taille="mini" onClick={() => setSur(false)}>Non, je reste</Bouton><Bouton id="joueur-effacer" taille="mini" genre="nu" inactif={travail} onClick={() => faire(async () => { await sEffacer(); fermer(); })}>Oui, m’effacer</Bouton></div>
            </div>
          ) : <button type="button" className="lien" onClick={() => setSur(true)}>Me retirer du classement</button>
        ) : null}
      </div>
    </Fenetre>
  );
}

/** Sous quel nom on joue, et de quoi en changer. */
export function MonNom({ avant }: { avant: string }): ReactElement | null {
  const moi = utiliser(joueurs, (e) => e.joueur);
  const [ouvert, setOuvert] = useState(false);
  if (!moi) return null;
  return (
    <div className="mon-nom">
      <span>{avant} <Drapeau pays={moi.pays} /> <b className="ton-or">{moi.nom}</b></span>
      <Bouton id="changer-nom" taille="mini" genre="nu" onClick={() => setOuvert(true)}>Changer</Bouton>
      {ouvert ? <QuiJoue fermer={() => setOuvert(false)} /> : null}
    </div>
  );
}

/** Le même joueur, au téléphone et à l'ordinateur. */
export function DeuxiemeAppareil(): ReactElement {
  const [code, setCode] = useState<{ code: string; minutes: number } | null>(null);
  const { travail, avis, faire } = useEnvoi();
  return (
    <div>
      <Bouton id="second-appareil" taille="mini" genre="nu" icone="coffre" inactif={travail} onClick={() => faire(async () => setCode(await demanderUnCode()))}>Jouer sur un autre appareil</Bouton>
      {avis ? <p className="ton-rouge" role="alert">{avis}</p> : null}
      {code ? (
        <div className="tuile second-appareil">
          <b className="ton-or" id="code-appareil">{code.code.slice(0, 3)} {code.code.slice(3)}</b>
          <p className="petit">Sur l’autre appareil, lancez une partie (ou touchez « Changer » à côté de votre nom), puis « J’ai déjà un nom », et recopiez ce code. Il sert une fois, pendant {code.minutes} minutes.</p>
        </div>
      ) : null}
    </div>
  );
}
