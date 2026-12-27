/** Le butin vole jusqu'à sa case du trésor : on voit ce qu'on gagne, et où cela va. */
import type { ResourceKey } from '@auvergne/engine';

export function envoler(k: ResourceKey, nombre: number, x: number, y: number, arrive: () => void): void {
  /* au téléphone, trésor fermé, le butin tombe sur son bouton */
  const cible = document.querySelector<HTMLElement>(`[data-res="${k}"]`) ?? document.getElementById('bouton-tresor');
  if (!cible || document.documentElement.dataset['animations'] === 'reduites') return arrive();
  const c = (cible.querySelector('svg,img') ?? cible).getBoundingClientRect();
  const [cx, cy] = [c.left + c.width / 2, c.top + c.height / 2];
  for (let i = 0; i < nombre; i++) {
    const e = document.createElement('img');
    e.className = 'envol';
    e.src = `/img/carte/ressource-${k}.webp`;
    document.body.append(e);
    const a = (i / nombre) * 6.283 - 1.57;
    const r = nombre > 1 ? 30 + (i % 2) * 14 : 0;
    const place = (px: number, py: number, s: number): string => `translate(${px}px,${py}px) scale(${s})`;
    e.animate(
      [
        { transform: place(x, y, 0.2), opacity: 0, easing: 'cubic-bezier(.1,.8,.3,1)' },
        { transform: place(x + Math.cos(a) * r, y - 34 + Math.sin(a) * r * 0.75, 1.25), opacity: 1, offset: 0.36, easing: 'cubic-bezier(.6,0,.9,.55)' },
        { transform: place(cx, cy, 0.5), opacity: 1 },
      ],
      { duration: 700, delay: i * 40, fill: 'both' },
    ).onfinish = () => {
      e.remove();
      if (i === 0) arrive();
      cible.animate([{ transform: 'scale(1.32)', filter: 'brightness(1.9)' }, { transform: 'none', filter: 'none' }], { duration: 280, easing: 'ease-out' });
    };
  }
}
