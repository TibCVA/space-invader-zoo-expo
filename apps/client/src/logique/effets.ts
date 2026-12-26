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
      return `Muraille de ${n(effect.hexes)} hexagones, ${n(effect.turns)} tours`;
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

