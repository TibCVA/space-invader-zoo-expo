/** Laisser passer les longues compilations de WebGL, sans jamais bloquer un combat
 * sur une requête pendante. On compte les secondes où le navigateur peut traiter
 * les réponses. Une suspension de l'onglet ne consomme pas le délai d'un coup. */
export async function borner<T>(nom: string, lire: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controle = new AbortController();
  let restant = 30;
  let seconde: ReturnType<typeof setInterval> | undefined;
  const limite = new Promise<never>((_, refuser) => {
    seconde = setInterval(() => {
      if (--restant > 0) return;
      refuser(new Error('Chargement sans réponse pour ' + nom));
      controle.abort();
    }, 1000);
  });
  try {
    return await Promise.race([lire(controle.signal), limite]);
  } finally {
    clearInterval(seconde);
  }
}
