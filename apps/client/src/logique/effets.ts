import { CREATURES } from '@auvergne/content';
import { describeEffect, type SpellDef } from '@auvergne/engine';

/** Ces effets appartiennent au héros : le moteur sait déjà les dire. */
const DU_HEROS = new Set(['movement', 'movement_bp', 'vision', 'morale', 'fortune', 'mana_max_bp', 'mana_regen', 'spell_power_bp', 'trade_bp', 'income_bp', 'build_cost_bp', 'tactics_rows', 'first_strike_bp', 'defense_bp', 'siege_damage_bp', 'heal_bp', 'terrain_cost_bp', 'flank_bp', 'resist_bp', 'summon_bp', 'xp_bp']);
const grand = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Un effet de compétence, de sort ou d'artefact, rendu en français lisible. */
export function effetTexte(effect: { kind: string; [k: string]: unknown }): string {
  const bp = (v: unknown): string => `${(Number(v) / 100).toFixed(0)} %`;
  const n = (v: unknown): string => String(v);
  if (effect.kind === 'vision' && effect.radius !== undefined) return `Révèle ${n(effect.radius)} cases à la ronde`;
  if (DU_HEROS.has(effect.kind)) return grand(describeEffect(effect as never));
  switch (effect.kind) {
    case 'damage':
      return `Dégâts : ${n(effect.base)} + ${n(effect.perMystique)} par point de Mystique`;
    case 'heal':
      return `Soins : ${n(effect.base)} + ${n(effect.perMystique)} par point de Mystique${
        effect.resurrect === true ? ', ressuscite' : ''
      }`;
    case 'buff':
      return `+${n(effect.value)} en ${CARACS[n(effect.stat)] ?? n(effect.stat)} pendant ${n(effect.turns)} rounds`;
    case 'debuff':
      return `−${n(effect.value).replace('-', '')} en ${CARACS[n(effect.stat)] ?? n(effect.stat)} pendant ${n(effect.turns)} rounds`;
    case 'shield':
      return `Dégâts reçus : −${bp(Number(effect.bp) >= 10000 ? Number(effect.bp) - 10000 : Math.abs(Number(effect.bp)))} pendant ${n(effect.turns)} rounds`;
    case 'root':
      return `Entrave pendant ${n(effect.turns)} tours`;
    case 'blind':
      return `Aveuglement pendant ${n(effect.turns)} tours`;
    case 'summon':
      return `Invoque ${n(effect.base)} créatures, +${n(effect.perMystique)} par Mystique`;
    case 'teleport':
      return 'Téléportation';
    case 'swap':
      return 'Échange de positions';
    case 'wall':
      return Number(effect.damage) > 0
        ? `Braises sur ${n(effect.hexes)} cases, ${n(effect.turns)} rounds : ${n(effect.damage)} % de pertes à qui les traverse`
        : `Mur de pierre sur ${n(effect.hexes)} cases, ${n(effect.turns)} rounds`;
    case 'dispel':
      return 'Dissipation des enchantements';
    case 'weather_shift':
      return 'Infléchit la météo';
    case 'reveal_map':
      return `Révèle la carte sur ${n(effect.radius)} cases`;
    case 'militia':
      return `Milice : ${n(effect.count)} hommes`;
    case 'growth_bp':
      return `Croissance : +${bp(effect.bp)}`;
    default:
      return effect.kind;
  }
}


const CARACS: Record<string, string> = { attack: 'attaque', defense: 'défense', speed: 'vitesse', initiative: 'initiative' };

/** Ce que fera le sort, chiffré pour le héros qui le lance : une ligne, sans poésie. */
export function effetsSort(s: SpellDef, puissance: number): string {
  const k = (e: { base: number; perMystique: number }): number => e.base + e.perMystique * puissance;
  const qui = s.target === 'all_enemies' ? ' à tous les ennemis' : s.target === 'line' ? ' sur toute une ligne' : s.target === 'battlefield' ? ' à tout le monde' : s.target === 'all_allies' ? ' à toute l’armée' : '';
  const l = s.effects.map((e): string => {
    switch (e.kind) {
      case 'damage':
        return `${k(e)} dégâts${qui}`;
      case 'heal':
        return `${k(e)} vie rendue${e.resurrect ? ', relève les tombés' : ''}`;
      case 'buff':
        return `+${e.value} ${CARACS[e.stat]}, ${e.turns} rounds`;
      case 'debuff':
        return `−${Math.abs(e.value)} ${CARACS[e.stat]}, ${e.turns} rounds`;
      case 'shield':
        return `Bouclier ${Math.round(Math.abs(e.bp >= 10000 ? e.bp - 10000 : e.bp) / 100)} %, ${e.turns} rounds`;
      case 'root':
        return `Immobilise ${e.turns} ${e.turns > 1 ? 'rounds' : 'round'}`;
      case 'blind':
        return `Aveugle ${e.turns} ${e.turns > 1 ? 'rounds' : 'round'}`;
      case 'summon':
        return `Appelle ${k(e)} ${CREATURES[e.creature]?.namePlural ?? 'renforts'}`;
      case 'wall':
        return e.damage > 0 ? `${e.hexes} cases de braises, ${e.turns} rounds` : `${e.hexes} cases de pierre, ${e.turns} rounds`;
      case 'swap':
        return 'Échange deux troupes de place';
      case 'teleport':
        return 'Téléporte le héros';
      case 'dispel':
        return 'Lève tous les sortilèges';
      case 'movement':
        return `+${e.value} de marche`;
      case 'vision':
        return `Voit à ${e.radius} cases`;
      case 'reveal_map':
        return `Dévoile la carte à ${e.radius} cases`;
      case 'weather_shift':
        return 'Change le temps';
    }
  });
  return [...new Set(l)].join(' · ');
}
