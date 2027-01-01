import { expect, it } from 'vitest';
import { teindre } from './batisse.js';

it('une étoffe sans maître garde sa couleur, une étoffe prise porte celle du joueur', () => {
  /* la matière ne teint que si l'opacité dépasse zéro : à un, les bannières des cités sortaient noires */
  expect(teindre(null).w).toBe(0);
  const bleu = teindre('#2f62b8');
  expect(bleu.w).toBe(1);
  expect(bleu.z).toBeGreaterThan(bleu.x);
});
