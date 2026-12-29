/** Ce qu'on trouve en bas, contrée par contrée : les noms, les doléances, les pièces. Le ton du pays, avec moins de lumière. */
import type { ResourceKey } from '@auvergne/engine';
import type { Contree } from './contrees.js';

interface Doleance {
  readonly nom: string;
  readonly texte: string;
  readonly merci: string;
  readonly terme: { kind: 'peage'; resource: ResourceKey; need: number } | { kind: 'renom'; level: number } | { kind: 'escorte'; need: number };
  readonly reward: ResourceKey;
  readonly amount: number;
}

export interface Recit {
  /** le grand trésor du fond, et la relique qui n'est que là */
  readonly tresor: { readonly nom: string; readonly relique: string; readonly ecus: number; readonly force: readonly [number, number] };
  /** ce que la contrée donne le mieux */
  readonly filons: readonly (readonly [ResourceKey, string])[];
  readonly repaires: readonly string[];
  /** deux bandes de gens, puis deux de bêtes */
  readonly troupes: readonly string[];
  readonly demeures: readonly (readonly [creature: string, nom: string])[];
  readonly doleances: readonly Doleance[];
}

export const RECITS: Readonly<Record<Contree, Recit>> = {
  gour_des_fades: {
    tresor: { nom: 'Le Battoir d’or du Gour', relique: 'battoir_dor', ecus: 22000, force: [62000, 78000] },
    filons: [['essence', 'Goutte-à-goutte des Fades'], ['filDor', 'Lessive au fil d’or'], ['ecus', 'Bourse oubliée au lavoir'], ['bois', 'Racines du dessus']],
    repaires: ['Lavoir qui lave tout seul', 'Placard à draps', 'Grotte des chaussettes seules', 'Cuvier des Fades', 'Étendoir sans vent'],
    troupes: ['Quelqu’un qui étend du linge', 'Bain de minuit', 'Ça vous a vu en premier', 'Un mouton très bien élevé'],
    demeures: [['ermitage_t5', 'Clairière sans ciel'], ['ermitage_t7', 'Gour profond de la vouivre']],
    doleances: [
      { nom: 'Doléance du linge', texte: 'Le linge des Fades sèche depuis 1312. Sans soleil, il y en a pour un moment. Dix stères de bois, et on fait un feu.', merci: 'C’est sec. Elles ont tout remis à laver, par habitude.', terme: { kind: 'peage', resource: 'bois', need: 10 }, reward: 'essence', amount: 24 },
      { nom: 'Doléance de la bonde', texte: 'Quelqu’un a perdu la bonde du Gour. L’eau s’en va, et avec elle le niveau de la conversation. Dix barres de fer pour en forger une autre.', merci: 'La bonde tient. L’ancienne était sous la table.', terme: { kind: 'peage', resource: 'fer', need: 10 }, reward: 'filDor', amount: 24 },
    ],
  },
  cavernes_vaure: {
    tresor: { nom: 'La Ronde des Fades', relique: 'ruban_de_la_ronde', ecus: 22000, force: [62000, 78000] },
    filons: [['bois', 'Cépée géante'], ['sel', 'Veine de sel de la Vaure'], ['essence', 'Rosée des champignons'], ['ecus', 'Tirelire du mycologue']],
    repaires: ['Cave aux cèpes', 'Champignonnière clandestine', 'Coin à champignons (secret)', 'Omelette abandonnée', 'Panier du mycologue'],
    troupes: ['Cueilleurs qui gardent leur coin', 'Dispute de cueillette', 'La chasse maudite, à l’arrêt', 'Clochette sans battant'],
    demeures: [['ermitage_t6', 'Rochers couverts de mousse'], ['granit_t5', 'Bauge aux truffes']],
    doleances: [
      { nom: 'Doléance du cueilleur', texte: 'Un cueilleur a trouvé le plus beau cèpe du pays et refuse de dire où. Il tremble, il est seul, il a faim. Dix mesures de sel, et il le partage.', merci: 'Il l’a partagé. Il n’a toujours pas dit où.', terme: { kind: 'peage', resource: 'sel', need: 10 }, reward: 'ecus', amount: 7000 },
      { nom: 'Doléance de la ronde', texte: 'La ronde des Fades tourne depuis neuf cents ans et personne n’ose lâcher la main de l’autre. Il faut un héros de niveau 8 pour dire « stop ».', merci: 'Elles se sont arrêtées. Elles repartent demain, dans l’autre sens.', terme: { kind: 'renom', level: 8 }, reward: 'essence', amount: 26 },
    ],
  },
  filon_luisant: {
    tresor: { nom: 'Le Coffre du Contremaître', relique: 'lampe_qui_luit', ecus: 26000, force: [66000, 82000] },
    filons: [['fer', 'Galerie 7'], ['granit', 'Front de taille'], ['filDor', 'Filon qui brille un peu trop'], ['ecus', 'Paie jamais distribuée']],
    repaires: ['Réfectoire muré', 'Vestiaire des mineurs', 'Wagonnet blindé', 'Bureau du pointage', 'Galerie interdite (vraiment)'],
    troupes: ['Équipe de nuit', 'Mineurs en pause depuis 1980', 'Quelqu’un dort sur les rubis', 'Ça respire dans la galerie'],
    demeures: [['granit_t6', 'Écurie des chevaux de mine'], ['granit_t7', 'Puits aux griffons']],
    doleances: [
      { nom: 'Doléance de la lampe', texte: 'Ici la roche éclaire, et les mineurs n’arrivent plus à dormir. Douze blocs de granit pour murer la lumière.', merci: 'Il fait noir. Ils dorment. On vous prie de sortir sans rien heurter.', terme: { kind: 'peage', resource: 'granit', need: 12 }, reward: 'fer', amount: 28 },
      { nom: 'Doléance de la paie', texte: 'La paie a quarante ans de retard. Trois mille écus, et l’équipe reprend le travail, ou du moins en parle.', merci: 'Ils ont touché leur paie. Ils ont posé leurs congés dans la foulée.', terme: { kind: 'escorte', need: 3000 }, reward: 'filDor', amount: 30 },
    ],
  },
  mer_sans_soleil: {
    tresor: { nom: 'L’Île du Silure', relique: 'ecaille_du_silure', ecus: 32000, force: [84000, 104000] },
    filons: [['sel', 'Saline sans soleil'], ['essence', 'Geyser tiède'], ['ecus', 'Épave du bac'], ['fer', 'Ancre rouillée']],
    repaires: ['Cabane du passeur', 'Barque pleine de choses', 'Nasse trop lourde', 'Phare éteint', 'Buvette de la plage'],
    troupes: ['Pêcheurs qui attendent que ça morde', 'Baigneurs égarés', 'Ça a bougé dans l’eau', 'Rubis oublié sur la plage'],
    demeures: [['ermitage_t7', 'Nid de vouivres du rivage'], ['granit_t6', 'Écurie du passeur']],
    doleances: [
      { nom: 'Doléance du pêcheur', texte: 'Un pêcheur attend le silure depuis vingt ans. Son bouchon a coulé en mars. Douze mesures de sel pour l’appât.', merci: 'Ça a mordu. On n’a pas revu la canne, ni la barque. Lui va bien.', terme: { kind: 'peage', resource: 'sel', need: 12 }, reward: 'ecus', amount: 8000 },
      { nom: 'Doléance du maître nageur', texte: 'La plage est magnifique et il n’y a jamais personne. Le maître nageur veut un héros de niveau 9 à surveiller.', merci: 'Il vous a sifflé deux fois. C’est le plus beau jour de sa carrière.', terme: { kind: 'renom', level: 9 }, reward: 'sel', amount: 30 },
    ],
  },
  cheminees: {
    tresor: { nom: 'La Marmite du Volcan', relique: 'braise_eternelle', ecus: 26000, force: [66000, 82000] },
    filons: [['granit', 'Orgues de basalte'], ['fer', 'Forge naturelle'], ['ecus', 'Poche fondue'], ['filDor', 'Coulée dorée']],
    repaires: ['Four à pain du Diable', 'Chauffage central', 'Cheminée habitée', 'Grille d’aération', 'Marmite sur le feu'],
    troupes: ['Ramoneurs perdus', 'Comité du barbecue', 'Frileux qui ne repartiront pas', 'Chiens couchés au chaud'],
    demeures: [['ermitage_t6', 'Colosses au chaud'], ['granit_t7', 'Aire des griffons roussis']],
    doleances: [
      { nom: 'Doléance du ramoneur', texte: 'Il est descendu ramoner une cheminée. Elle fait onze lieues. Dix fioles d’essence, pour la lampe du retour.', merci: 'Il remonte. Il sera chez lui au printemps, propre d’un côté.', terme: { kind: 'peage', resource: 'essence', need: 10 }, reward: 'granit', amount: 34 },
      { nom: 'Doléance du four', texte: 'Le pain est cuit avant d’être enfourné. Le boulanger demande quatorze blocs de granit pour s’éloigner un peu.', merci: 'Le pain est bon. Le boulanger aussi, à point.', terme: { kind: 'peage', resource: 'granit', need: 14 }, reward: 'filDor', amount: 26 },
    ],
  },
};

/** Les pièces majeures qu'on ne trouve qu'en bas (`packages/content/src/artifacts.ts`). */
export const MAJEURS_D_EN_BAS: readonly string[] = ['casque_de_mineur', 'bottes_de_passeur', 'collier_de_cepes', 'gant_de_lavandiere', 'pioche_du_contremaitre', 'anneau_du_geyser', 'banniere_sans_vent', 'sifflet_du_dernier_train'];
