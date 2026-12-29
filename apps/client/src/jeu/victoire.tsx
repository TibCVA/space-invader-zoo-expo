/** « Comment gagner » : le but en une phrase, qui tient encore debout, et ce que tout le reste rapporte. */
import type { ReactElement } from 'react';
import { classementDesConquerants, grandesQuetes, joursAvantLaFin, joursDeSursis, numberWord, playerName, regleDuSerment, sermentEnCours, seuilDuSerment, soireeDe, treveJusquau, type Conquete, type GameState, type GrandeQuete, type NatureDeConquete, type PlayerId, type WorldMap } from '@auvergne/engine';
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

const MOTS: Record<NatureDeConquete, (n: number) => string> = {
  capitales: (n) => pluriel(n, 'capitale'),
  bourgs: (n) => pluriel(n, 'bourg'),
  tresor: () => 'la Maison du Trésor',
  lieux: (n) => pluriel(n, 'mine ou demeure', 'mines et demeures'),
  batailles: (n) => pluriel(n, 'bataille gagnée', 'batailles gagnées'),
};
const detail = (c: Conquete): string => c.lignes.filter((l) => l.nombre > 0).map((l) => `${MOTS[l.nature](l.nombre)} : ${l.points}`).join(' · ') || 'Rien du tout. Ça se remarque.';

/** `compte` : ses points, dans la partie d'une soirée. `pays` : ses cités et ce qu'il en faut, dans une grande guerre. */
function LigneClan({ c, compte, pays, voir }: { c: Clan; compte?: Conquete | undefined; pays?: { tenues: number; but: number; reste: number | null } | undefined; voir: () => void }): ReactElement {
  const tient = c.debout && c.sursis === null;
  const e = compte && tient
    ? { ton: 'debout', texte: pluriel(compte.total, 'point') }
    : pays && tient
      ? { ton: pays.reste === null ? 'debout' : 'sursis', texte: pays.reste === null ? `${pays.tenues} / ${pays.but} cités` : `Serment : ${jours(pays.reste)}` }
      : etat(c);
  return (
    <li className={`clan-v ${e.ton}`} data-clan={c.id} style={style({ '--c': couleurDe(c.id) })}>
      {c.heros ? <Portrait heros={c.heros} taille={52} couleur={couleurDe(c.id)} /> : <span className="sans-tete"><Fanion de={c.id} /></span>}
      <div>
        <span className="nom-v">
          <Fanion de={c.id} /> <b>{c.nom}</b> <span className="petit doux">· {c.mien ? 'vous' : c.ordinateur ? 'ordinateur' : 'un vrai cousin'}</span>
        </span>
        <span className="petit">{compte && c.debout ? `${c.sursis === null ? '' : 'Une cité, ou c’est fini. '}${detail(compte)}` : cites(c)}</span>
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
  const soiree = soireeDe(g);
  const fin = joursAvantLaFin(g) ?? 0;
  const sansCite = `Un clan sans cité a ${numberWord(joursDeSursis(g))} jours pour en reprendre une. Après, il est éliminé.`;
  const comptes = soiree ? classementDesConquerants(g) : [];
  const seuil = seuilDuSerment(g);
  const serment = sermentEnCours(g);
  const delai = regleDuSerment(g)?.jours ?? 0;
  const rang = (c: Clan): number => (soiree ? comptes.findIndex((x) => x.player === c.id) : 2 * Number(!c.mien) + Number(!c.debout));
  return (
    <Fenetre titre="Comment gagner" onFermer={fermer} large={700} icone={<Icon name="competence_seigneurie" size={36} />}>
      <div className="victoire">
        <p className="but-v">
          {soiree ? (
            <>
              Soyez le <b>meilleur conquérant</b> au soir du jour&nbsp;{soiree.jours}, ou le dernier debout avant.
              <small>
                Une capitale vaut {soiree.points.capitale} points, un bourg {soiree.points.bourg}, la Maison du Trésor&nbsp;{soiree.points.tresor}, une bataille gagnée contre un rival {soiree.points.bataille}, une mine ou une demeure {soiree.points.lieu}. Les écus, l’armée et les beaux bâtiments : zéro. {sansCite}
              </small>
            </>
          ) : (
            <>
              {seuil ? <>Tenez <b>{seuil.cites} cités sur {seuil.total}</b> pendant {delai}&nbsp;jours, ou soyez la <b>dernière bannière debout</b>.</> : <>Soyez la <b>dernière bannière debout</b> : prenez toutes les cités des autres clans.</>}
              <small>{seuil ? `Avec la Maison du Trésor, ${seuil.avecTresor} cités suffisent. ` : ''}{sansCite}</small>
            </>
          )}
        </p>
        {serment ? (
          <div className="treve-v serment-v">
            <Icon name="competence_seigneurie" size={40} />
            <p>
              <b>{serment.player === moi ? `Encore ${jours(serment.reste)} à tenir.` : `Dans ${jours(serment.reste)}, ${playerName(g, serment.player)} l’emporte.`}</b>{' '}
              {serment.player === moi ? 'Le comté vous prêtera serment. Gardez vos cités : on va venir vous en reprendre.' : 'Reprenez-lui assez de cités et tout le compte repart de zéro. N’importe lequel des autres clans peut le faire.'}
            </p>
          </div>
        ) : null}
        <h3>{soiree ? (fin > 1 ? `Encore ${fin} jours à jouer` : 'Dernier jour !') : reste > 1 ? `Encore ${reste} rivaux à abattre` : 'Plus qu’un rival à abattre'}</h3>
        <ul className="clans-v">
          {[...clans].sort((a, b) => rang(a) - rang(b)).map((c) => (
            <LigneClan key={c.id} c={c} compte={comptes.find((x) => x.player === c.id)} pays={seuil ? { tenues: g.players[c.id]?.towns.length ?? 0, but: seuil.cites, reste: serment?.player === c.id ? serment.reste : null } : undefined} voir={() => { fermer(); regie().regarder(c.cites[0]!, 16); }} />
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
