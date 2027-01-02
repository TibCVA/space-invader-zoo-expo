/** The demo's own words: what the full game says differently. */
import type { Planche } from '../jeu/regles.js';
import { Icon } from '../ui/bases.js';

/** Codex, “How to play”. */
export const BUT_COURT: [string, string, string] = ['banniere', 'The goal', 'Five weeks, and the best conqueror wins. Towns count most, then battles won, then every mine and mill you hold. A house without a town has three days to take one back. After that, its banner becomes a tablecloth.'];

const BAT = '/img/batiments/';
const fort = (f: string) => <img key={f} className="fort" src={`${BAT}${f}-capitole.webp`} alt="" />;

/** The first two pages of the rules. */
export const LE_BUT: Planche = {
  titre: 'How to win',
  idee: <>Five weeks to take what belongs to the others. The <b>best conqueror</b> wins.</>,
  scene: <div className="r-but">{fort('granit')}<span className="r-epees"><Icon name="combat" size={64} /></span>{fort('ermitage')}</div>,
  points: [
    ['banniere', <>You lead a clan. The others are led by the computer, or by your friends.</>],
    ['cite', <>Towns count most, then battles won, then every mine and mill you hold. The score is always close at hand.</>],
    ['sablier', <>A clan without a town has <b>three days</b> to take one back. After that, it is out.</>],
    ['competence_seigneurie', <>During the game, look for <b>the crown</b>: it recalls the goal and shows where each clan stands.</>],
  ],
  qui: 'mimi',
  mot: 'Five weeks. I have had guests stay longer than that.',
};
export const DEUX_CLANS: Planche = {
  titre: 'Two clans, two tempers',
  idee: <>Each clan has its town, its creatures and <b>a trick of its own</b>.</>,
  scene: <div className="r-but">{fort('granit')}<span className="r-epees"><Icon name="banniere" size={64} /></span>{fort('ermitage')}</div>,
  points: [
    ['bouclier', <>The <b>Granite Castellany</b> holds the line: two troops side by side protect each other and strike back harder.</>],
    ['oeil', <>The <b>Blackwood Hermitage</b> reads the land: the forest hides it, springs restore its mana, rain suits it fine.</>],
  ],
  qui: 'lilette',
  mot: 'The Castellany builds walls. The Hermitage waits for the moss.',
};

/** While the opening siege loads: what will help in the next ten minutes, and nothing else. */
export const CONSEILS_DE_SIEGE = [
  'Archers hit hardest when nobody is standing next to them.',
  'The catapult fires on its own. You may choose the wall.',
  'One spell per round, and it costs your troops nothing. Use it.',
  'Everyone gets one free blow back per round. Let the sturdy ones take it.',
  'A troop struck from behind takes more damage.',
];
