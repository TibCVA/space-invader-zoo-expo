/** Lecture stricte et locale. Ni préférence persistée, ni donnée de partie. */
export function actif(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('refonte') === '1';
}
