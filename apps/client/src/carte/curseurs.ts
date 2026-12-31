/** La souris prend la forme de ce qu'un clic va faire : c'est ainsi qu'on lisait la carte dans les vieux jeux. */
type Geste = '' | 'pas' | 'main' | 'porte' | 'epees' | 'non';

const dessin = (trait: string, x: number, y: number, secours: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 34 34" stroke-linejoin="round" stroke-linecap="round">${trait}</svg>`)}") ${x} ${y}, ${secours}`;
/** le même tracé deux fois : son bord sombre, puis lui */
const cerne = (d: string, fond: string): string => `<path d="${d}" fill="none" stroke="#120d06" stroke-width="5"/><path d="${d}" fill="${fond}" stroke="#ffe9b4" stroke-width="1.4"/>`;
const croisees = 'M6 5l15 15M28 5L13 20M17.5 24.5l7-7M16.5 24.5l-7-7M22 21.5l5 6M12 21.5l-5 6';

const CURSEURS: Readonly<Record<Exclude<Geste, ''>, string>> = {
  /* un fer à cheval : le héros y va */
  pas: dessin(cerne('M9 6c-4 5-5 10-3 15 1.5 4 5 7 11 7s9.5-3 11-7c2-5 1-10-3-15l-4 1.5c2.5 4 3.5 8 2.3 11.5-.9 2.700-3 4.3-6.3 4.3s-5.400-1.6-6.3-4.3C9.5 15.5 10.5 11.5 13 7.5z', '#c9a24e'), 17, 17, 'default'),
  main: dessin(cerne('M12 17V6.5a2.3 2.3 0 0 1 4.6 0V14l1.2-.4c1-.3 2 .1 2.5 1l1.400-.3c1-.2 2 .3 2.400 1.2 1.6-.3 2.900.8 2.900 2.400v4.6c0 4-2.8 7-6.8 7h-2.6c-2.2 0-4-.9-5.3-2.6l-5.5-7.100c-1.700-2.3 1.3-4.700 3.2-2.900z', '#f0d9a0'), 14, 5, 'pointer'),
  porte: dessin(cerne('M7 29V15a10 10 0 0 1 20 0v14zM12 29V16a5 5 0 0 1 10 0v13z', '#c9a24e'), 17, 20, 'pointer'),
  epees: dessin(`<path d="${croisees}" fill="none" stroke="#1d0603" stroke-width="7"/><path d="${croisees}" fill="none" stroke="#ff7a52" stroke-width="3.2"/>`, 17, 14, 'crosshair'),
  non: dessin(`<circle cx="17" cy="17" r="10.5" fill="none" stroke="#1d0603" stroke-width="6"/><path d="M10 10l14 14" stroke="#1d0603" stroke-width="6"/><circle cx="17" cy="17" r="10.5" fill="none" stroke="#e8785a" stroke-width="2.8"/><path d="M10 10l14 14" stroke="#e8785a" stroke-width="2.8"/>`, 17, 17, 'not-allowed'),
};

export const curseur = (g: Geste): string => (g ? CURSEURS[g] : '');
