/** Les règles dites en français courant. */
import { SPELLS } from '@auvergne/content';
import type { CreatureAbility } from '@auvergne/engine';

const pc = (bp: number): string => `${Math.round(bp / 100)} %`;
const TERRAIN: Record<string, string> = { route: 'la route', chemin: 'le chemin', prairie: 'la prairie', foret: 'la forêt', pente: 'les pentes', humide: 'les sagnes', rocher: 'le rocher', eau: 'l’eau' };

export function capacite(a: CreatureAbility): { nom: string; texte: string } {
  switch (a.kind) {
    case 'no_retaliation':
      return { nom: 'Coup sans réplique', texte: 'l’ennemi frappé ne riposte jamais.' };
    case 'no_retaliation_flank':
      return { nom: 'Coup de biais', texte: 'de flanc ou de dos, l’ennemi ne riposte pas.' };
    case 'retaliations':
      return { nom: 'Rancune', texte: `riposte ${a.count > 9 ? 'autant de fois qu’on la frappe' : `${a.count} fois par round`}.` };
    case 'charge_bonus':
      return { nom: 'Charge', texte: `+${pc(a.perHex)} de dégâts par case parcourue, jusqu’à +${pc(a.max)}.` };
    case 'knockback':
      return { nom: 'Bousculade', texte: `après ${a.minHexes} cases d’élan, repousse la cible d’une case.` };
    case 'slow_on_hit':
      return { nom: 'Entrave', texte: `la cible touchée perd ${pc(a.bp)} de vitesse.` };
    case 'zone_of_control':
      return { nom: 'On ne passe pas', texte: 'arrête la première pile ennemie qui la frôle.' };
    case 'pierce_defense':
      return { nom: 'Perce-armure', texte: `ignore ${pc(a.bp)} de la défense.` };
    case 'morale_aura':
      return { nom: 'Étendard', texte: `+${a.value} au moral de toute l’armée.` };
    case 'heal_aura':
      return { nom: 'Soins', texte: `rend ${a.amount} points de vie par créature aux voisins, à chaque round.` };
    case 'cleanse':
      return { nom: 'Purification', texte: 'lève les maléfices des voisins.' };
    case 'resurrect_after_win':
      return { nom: 'Relève-toi', texte: `après la victoire, ${pc(a.bp)} des pertes reviennent.` };
    case 'reveal_fortune':
      return { nom: 'Présage', texte: 'annonce la prochaine chance de l’armée.' };
    case 'boulder':
      return { nom: 'Lancer de rocher', texte: `${a.uses} fois par combat, ${a.damage} dégâts par créature.` };
    case 'breath_line':
      return { nom: 'Souffle', texte: `touche ${a.length} cases en ligne.` };
    case 'poison':
      return { nom: 'Venin', texte: `ronge ${pc(a.bp)} de la vie pendant ${a.turns} rounds.` };
    case 'stealth':
      return { nom: 'Camouflage', texte: 'difficile à viser de loin.' };
    case 'double_strike':
      return { nom: 'Coup double', texte: 'frappe ou tire deux fois de suite.' };
    case 'sweep':
      return { nom: 'Grand revers', texte: `les autres ennemis au contact prennent ${pc(a.bp)} du coup.` };
    case 'regenerate':
      return { nom: 'Chair de pierre', texte: 'ses blessures se referment au début de chaque round.' };
    case 'magic_resist':
      return { nom: 'Rétif aux sorts', texte: `${pc(a.bp)} de chances qu’un sort ennemi glisse dessus.` };
    case 'caster':
      return { nom: 'Lanceur de sort', texte: `lance « ${SPELLS[a.spell]?.name ?? 'un sort'} » ${a.uses} fois par combat, à la place de son coup.` };
    case 'range_penalty_immune':
      return { nom: 'Œil de lynx', texte: 'aucun malus de tir à longue distance.' };
    case 'siege_bonus':
      return { nom: 'Casse-muraille', texte: `+${pc(a.bp)} de dégâts contre les remparts.` };
    case 'terrain_bonus':
      return { nom: 'Chez soi', texte: `sur ${TERRAIN[a.terrain] ?? a.terrain}, ${[a.attackBp && `+${pc(a.attackBp)} d’attaque`, a.defenseBp && `+${pc(a.defenseBp)} de défense`].filter(Boolean).join(' et ')}.` };
    case 'burrow':
      return { nom: 'Galerie', texte: 'passe sous les troupes, les murs et les fossés, et ressort où bon lui semble.' };
    case 'smother':
      return { nom: 'Le cauchemar', texte: 'la troupe touchée ne riposte pas, et ne rejoue qu’en dernier.' };
    default:
      return { nom: 'Mystère', texte: 'personne n’a su l’expliquer.' };
  }
}
