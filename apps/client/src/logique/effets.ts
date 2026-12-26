import type { SpellDef } from '@auvergne/engine';
import { CREATURES } from '@auvergne/content';
/** Un effet de compétence, de sort ou d'artefact, rendu en français lisible. */
export function effetTexte(effect: { kind: string; [k: string]: unknown }): string {
  const bp = (v: unknown): string => `${(Number(v) / 100).toFixed(0)} %`;
  const n = (v: unknown): string => String(v);
  switch (effect.kind) {
    case 'movement':
      return `Marche : +${n(effect.value)} points`;
    case 'movement_bp':
      return `Marche : ×${bp(effect.bp)}`;
    case 'vision':
      return `Vision : +${n(effect.value ?? effect.radius)} cases`;
    case 'morale':
      return `Moral : +${n(effect.value)}`;
    case 'fortune':
      return `Fortune : +${n(effect.value)}`;
    case 'mana_max_bp':
      return `Réserve de mana : ×${bp(effect.bp)}`;
    case 'mana_regen':
      return `Mana regagné : +${n(effect.value)} par jour`;
    case 'spell_power_bp':
      return `Puissance des sorts : ×${bp(effect.bp)}`;
    case 'trade_bp':
      return `Change au marché : ×${bp(effect.bp)}`;
    case 'income_bp':
      return `Revenus : ×${bp(effect.bp)}`;
    case 'build_cost_bp':
      return `Coût des constructions : ×${bp(effect.bp)}`;
    case 'tactics_rows':
      return `Déploiement : +${n(effect.value)} rangée`;
    case 'first_strike_bp':
      return `Premier assaut : ×${bp(effect.bp)}`;
    case 'defense_bp':
      return `Défense : ×${bp(effect.bp)}`;
    case 'siege_damage_bp':
      return `Dégâts de siège : ×${bp(effect.bp)}`;
    case 'heal_bp':
      return `Soins : ×${bp(effect.bp)}`;
    case 'terrain_cost_bp':
      return `Coût du terrain « ${n(effect.terrain)} » : ×${bp(effect.bp)}`;
    case 'flank_bp':
      return `Prise à revers : ×${bp(effect.bp)}`;
    case 'resist_bp':
      return `Résistance à la magie : ×${bp(effect.bp)}`;
    case 'summon_bp':
      return `Invocations : ×${bp(effect.bp)}`;
    case 'xp_bp':
      return `Expérience gagnée : ×${bp(effect.bp)}`;
    case 'damage':
      return `Dégâts : ${n(effect.base)} + ${n(effect.perMystique)} par point de Mystique`;
    case 'heal':
      return `Soins : ${n(effect.base)} + ${n(effect.perMystique)} par point de Mystique${
        effect.resurrect === true ? ', ressuscite' : ''
      }`;
    case 'buff':
      return `Bonus de ${n(effect.stat)} : +${n(effect.value)} pendant ${n(effect.turns)} tours`;
    case 'debuff':
      return `Malus de ${n(effect.stat)} : ${n(effect.value)} pendant ${n(effect.turns)} tours`;
    case 'shield':
      return `Bouclier : ×${bp(effect.bp)} pendant ${n(effect.turns)} tours`;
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
