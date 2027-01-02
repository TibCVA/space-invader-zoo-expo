/** Le conseil d'Agathe, ou de Mimi si Agathe est de la partie : une chose à la fois, au moment où elle sert. */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { heroOfSide, regles } from '@auvergne/engine';
import { proprietaireLieu } from '../carte/pavois.js';
import { offresRecrues } from '../screens/cite-offres.js';
import { getState, useApp } from '../state/store.js';
import { Bouton } from '../ui/bases.js';
import { TELEPHONE, utiliser } from '../ui/magasin.js';
import { enLecon, leconEnCours, motDAvantBataille } from './didacticiel.js';
import { regie, type Lieu } from './regie.js';
import type { AppState } from '../state/types.js';

interface Conseil {
  id: string;
  lieu: Lieu;
  titre: string;
  texte: string;
  /** ce qu'il faut voir pour que le conseil soit utile */
  quand(s: AppState): boolean;
  /** accompli : le conseil s'efface tout seul */
  fait(s: AppState): boolean;
}
const doigt = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const telephone = typeof matchMedia === 'function' && matchMedia(TELEPHONE).matches;
const mienne = (s: AppState) => (s.game && s.localPlayer ? s.game.players[s.localPlayer] : null);
const mines = (s: AppState): number => (s.game && s.localPlayer ? Object.values(s.game.objects).filter((o) => o.kind === 'mine' && proprietaireLieu(s.game!, o) === s.localPlayer).length : 0);
const heros = (s: AppState) => (s.selection?.kind === 'heros' ? s.game?.heroes[s.selection.uid] : null);

const CONSEILS: readonly Conseil[] = [
  { id: 'marcher', lieu: 'carte', titre: 'Un pied devant l’autre', texte: doigt ? 'Touchez une case de la carte : un chemin se dessine. Touchez-la encore, et votre héros y va. La zone claire, c’est ce qu’il peut faire aujourd’hui.' : 'Cliquez une case de la carte : un chemin se dessine. Cliquez-la encore, et votre héros y va. La zone claire, c’est ce qu’il peut faire aujourd’hui.', quand: () => true, fait: (s) => { const h = heros(s); return Boolean(h && h.movement < h.movementMax); } },
  { id: 'ramasser', lieu: 'carte', titre: 'Tout ce qui traîne est à vous', texte: `Bois, coffres, sacs d’écus : passez dessus, c’est ramassé.${telephone ? ' Tout va dans votre trésor, en haut : touchez-le pour l’ouvrir.' : ''} Pour les gardes, une petite étiquette vous dit si le combat est raisonnable.`, quand: () => true, fait: (s) => (s.game?.journal.length ?? 0) > 4 },
  { id: 'cite', lieu: 'carte', titre: 'Et la maison ?', texte: 'Votre cité peut bâtir un ouvrage par jour. Entrez-y par le petit écu à droite, celui qui porte un marteau.', quand: () => true, fait: (s) => Boolean(s.game && mienne(s)?.towns.some((t) => s.game!.towns[t]?.builtThisTurn)) },
  { id: 'batir', lieu: 'cite', titre: 'Bâtir, d’abord', texte: 'Le marteau, à gauche, montre tout ce qui peut sortir de terre. Au début, visez une demeure de troupes : ce sont elles qui gagnent les guerres.', quand: () => true, fait: (s) => Boolean(s.game && mienne(s)?.towns.some((t) => s.game!.towns[t]?.builtThisTurn)) },
  { id: 'recruter', lieu: 'cite', titre: 'Du monde à l’embauche', texte: 'L’épée, à gauche, ouvre le recrutement. Les volontaires reviennent chaque lundi. Votre bourse, non.', quand: (s) => Boolean(s.game && regie().etat.lire().cite && offresRecrues(s.game, s.game.towns[regie().etat.lire().cite!]!).some((o) => o.disponibles > 0)), fait: (s) => Boolean(s.game && regie().etat.lire().cite && offresRecrues(s.game, s.game.towns[regie().etat.lire().cite!]!).every((o) => o.disponibles === 0)) },
  { id: 'sortir', lieu: 'cite', titre: 'On ne vit pas que de murs', texte: 'Touchez une troupe de la garnison : elle rejoint votre héros. Touchez-la encore, elle rentre au chaud. Puis retournez sur la carte.', quand: () => true, fait: () => false },
  { id: 'finir', lieu: 'carte', titre: 'La journée est faite ?', texte: 'Quand plus personne ne peut marcher, le sablier en bas à droite termine le tour. Demain, tout le monde aura de nouvelles jambes.', quand: (s) => { const h = heros(s); return Boolean(h && h.movement < 200); }, fait: (s) => (s.game?.turn ?? 1) > 1 },
  { id: 'mine', lieu: 'carte', titre: 'La richesse est sous terre', texte: 'Une mine à vos couleurs rapporte tous les jours, même quand vous dormez. Elle a souvent un gardien. Il dort aussi, mais moins bien.', quand: (s) => (s.game?.turn ?? 1) > 1, fait: (s) => mines(s) > 0 },
  { id: 'combat', lieu: 'combat', titre: 'À vous de jouer', texte: `${doigt ? 'Touchez une case verte pour y marcher. Un ennemi marqué d’une épée : touchez-le pour lire ce que ça donnera, puis encore pour frapper.' : 'Cliquez une case verte pour y marcher, un ennemi marqué d’une épée pour frapper : le côté du curseur choisit le côté de l’attaque.'} De dos, ça fait plus mal.`, quand: () => true, fait: () => false },
  { id: 'ranger', lieu: 'combat', titre: 'Chacun à sa place', texte: 'Avant le premier coup, glissez vos troupes sur les cases claires : les tireurs derrière, les costauds devant. Pas envie ? « Au combat ! », et c’est parti.', quand: (s) => Boolean(s.game?.combat?.placement), fait: () => false },
  { id: 'siege', lieu: 'combat', titre: 'Toc toc', texte: 'Votre catapulte tire toute seule, une pierre par round. Les tours, elles, visent votre troupe la plus proche : un costaud devant, puis tous ensemble par la brèche.', quand: (s) => Boolean(s.game?.combat?.catapulte && s.game.combat.attacker.player === s.localPlayer), fait: () => false },
  { id: 'sort', lieu: 'combat', titre: 'Et un sort par-dessus', texte: 'Le livre lance un sort par round, sans prendre le tour de personne : lancez d’abord, frappez ensuite.', quand: (s) => Boolean(s.game?.combat && regles(s.game.combat).sortGratuit && (heroOfSide(s.game, s.game.combat, s.game.combat.attacker.player === s.localPlayer ? 0 : 1)?.spells.length ?? 0) > 0), fait: () => false },
  { id: 'attendre', lieu: 'combat', titre: 'L’art de ne rien faire', texte: 'Le sablier fait attendre une troupe jusqu’à la fin du round. Laissez l’ennemi s’avancer, puis frappez le premier. C’est mesquin. C’est excellent.', quand: () => true, fait: () => false },
  { id: 'niveau', lieu: 'carte', titre: 'Second héros, second souffle', texte: 'La taverne d’une cité loue des héros. Le premier se bat, le second ramasse. À la fin, ils se disputent le mérite.', quand: (s) => (s.game?.turn ?? 1) >= 4 && (mienne(s)?.resources.ecus ?? 0) > 3500, fait: (s) => (mienne(s)?.heroes.length ?? 0) > 1 },
];

const CLEF = 'auvergne.guide.faits.v1';
const lire = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CLEF) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const retenir = (l: string[]): void => {
  try {
    localStorage.setItem(CLEF, JSON.stringify(l));
  } catch {
    /* sans importance */
  }
};

/** On n'est pas à la fois l'adversaire et la conseillère : quand Agathe mène une maison, c'est Mimi qui conseille. */
const VOIX = { agathe: 'Agathe', mimi: 'Mimi' } as const;
const conseillere = (s: AppState): keyof typeof VOIX => (s.setup?.players.some((p) => p.hero === 'agathe') ? 'mimi' : 'agathe');

/** Les conseils de bataille se donnent avant la bataille : pendant, ils cacheraient les troupes. Un par combat. */
export function ConseilDeBataille(): ReactElement | null {
  const qui = useApp(conseillere);
  const [lecon] = useState(() => (leconEnCours(getState()) ? motDAvantBataille() : null));
  const [conseil] = useState(() => (enLecon(getState()) || localStorage.getItem('auvergne.guide.v1') === 'non' ? undefined : CONSEILS.find((x) => x.lieu === 'combat' && !lire().includes(x.id) && x.quand(getState()))));
  const c = lecon ?? conseil;
  useEffect(() => {
    if (conseil) retenir([...new Set([...lire(), conseil.id])]);
    lecon?.retenir();
  }, [conseil, lecon]);
  return c ? (
    <p className="petit conseil-bataille">
      <img src={`/img/portraits/${qui}.webp`} alt={VOIX[qui]} />
      <span>
        <b className="ton-or">{c.titre}.</b> {c.texte}
      </span>
    </p>
  ) : null;
}

export function Guide(): ReactElement | null {
  const s = useApp((x) => x);
  const lieu = utiliser(regie().etat, (e) => e.lieu);
  const libre = utiliser(regie().etat, (e) => !e.occupe && !e.chargement && !e.prelude && !e.bilan && !e.passation && !e.fin && !e.presentation && e.annonces.length === 0);
  const [vus, setVus] = useState<string[]>(lire);
  const affiche = useRef<string | null>(null);
  /* la partie de leçon a son propre programme */
  const muet = !s.game || enLecon(s) || !libre || lieu === 'combat' || localStorage.getItem('auvergne.guide.v1') === 'non' || s.game.activePlayer !== s.localPlayer;
  const c = muet ? undefined : CONSEILS.find((x) => x.lieu === lieu && !vus.includes(x.id) && x.quand(s) && !x.fait(s));
  const garder = (l: string[]): void => {
    setVus(l);
    retenir(l);
  };
  /* un conseil suivi est un conseil appris : il ne revient pas chaque matin */
  useEffect(() => {
    const p = CONSEILS.find((x) => x.id === affiche.current);
    if (p && s.game && !vus.includes(p.id) && p.fait(s)) garder([...vus, p.id]);
    if (c) affiche.current = c.id;
  });
  if (!c) return null;
  return (
    <aside className="tuile guide" aria-live="polite">
      <img className="tete-g" src={`/img/portraits/${conseillere(s)}.webp`} alt={VOIX[conseillere(s)]} />
      <h4>{c.titre}</h4>
      <p className="petit">{c.texte}</p>
      <div className="barre">
        <Bouton taille="mini" genre="nu" onClick={() => { localStorage.setItem('auvergne.guide.v1', 'non'); garder([...vus]); }}>Je connais</Bouton>
        <Bouton taille="mini" genre="or" onClick={() => garder([...vus, c.id])}>Compris</Bouton>
      </div>
    </aside>
  );
}
