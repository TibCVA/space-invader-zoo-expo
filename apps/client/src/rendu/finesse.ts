/**
 * Finesse de l'image : on dessine un peu moins fin quand la machine peine, à condition que cela serve.
 * Un iPhone en mode économie d'énergie plafonne à 30 images par seconde quoi qu'on dessine : baisser
 * n'y gagne rien, alors on rend la finesse et l'on juge la suite d'après ce plafond.
 */
const PLANCHER = 0.65;
const PLEINE = 60;
/** secondes de peine, celles de répit déduites, avant de dire qu'un niveau est trop lourd */
const HALEINE = 30;

export class Finesse {
  /** part de la résolution voulue, de PLANCHER à 1 */
  echelle = 1;
  /** la cadence que la machine peut atteindre, au mieux */
  plafond = PLEINE;
  private essai: { ips: number; echelle: number } | null = null;
  private stable = 0;
  /** secondes de calme avant de remonter d'un cran ; double à chaque remontée ratée */
  private patience = 12;
  private montee = false;
  private las = 0;

  /** Voilà longtemps que l'image est lente, ou qu'on la tient fluide en la dessinant bien moins fin. */
  get essouffle(): boolean {
    return this.las > HALEINE;
  }

  /** Une seconde d'images vient de passer : rend vrai si la finesse change. */
  juger(ips: number): boolean {
    const avant = this.echelle;
    this.las = Math.max(0, this.las + (ips < 45 || avant < 0.8 ? 1 : -1));
    if (ips > this.plafond + 8) this.plafond = PLEINE;
    if (this.essai) {
      const { ips: i, echelle } = this.essai;
      this.essai = null;
      if (ips < i * 1.1) {
        this.plafond = Math.max(20, ips, i);
        this.echelle = echelle;
        return this.echelle !== avant;
      }
    }
    if (ips < this.plafond * 0.8) {
      this.stable = 0;
      if (this.montee) this.patience = Math.min(600, this.patience * 2);
      this.montee = false;
      if (this.echelle > PLANCHER) {
        this.essai = { ips, echelle: this.echelle };
        this.echelle = Math.max(PLANCHER, this.echelle * Math.sqrt(ips / this.plafond));
      }
    } else if (ips > this.plafond * 0.95 && this.echelle < 1 && ++this.stable > this.patience) {
      this.stable = 0;
      this.montee = true;
      this.echelle = Math.min(1, this.echelle + 0.1);
    }
    return this.echelle !== avant;
  }
}
