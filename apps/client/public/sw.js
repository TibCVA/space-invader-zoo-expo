/*
 * Le facteur des rappels. Android refuse les notifications d'une page ordinaire :
 * il faut passer par ce fichier. Il ne garde aucune copie du jeu et n'intercepte
 * aucune requête : une mise à jour n'attend jamais après lui.
 *
 * Page fermée, le serveur le réveille d'un signal vide : c'est lui qui va
 * demander au jeu ce qui se passe, et l'écrit. Rien ne transite par la messagerie.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function annoncer() {
  let attente = null;
  try {
    const r = await fetch('/api/parties/mes-parties', { credentials: 'same-origin', cache: 'no-store' });
    const { parties } = await r.json();
    attente = parties.filter((p) => p.monTour || p.attaque).sort((a, b) => (a.majLe < b.majLe ? 1 : -1))[0] ?? null;
  } catch {
    /* sans réseau, on prévient quand même : le navigateur l'exige */
  }
  const attaque = Boolean(attente?.attaque);
  await self.registration.showNotification(attaque ? 'Aux remparts !' : 'À vous de jouer', {
    body: !attente
      ? 'Le comté vous attend.'
      : attaque
        ? `Partie ${attente.code} : un cousin vous attaque. Venez défendre, ou vos capitaines le feront.`
        : `Partie ${attente.code} : le comté retient son souffle.`,
    tag: attente ? `forez-${attente.code}` : 'forez',
    lang: 'fr',
    icon: '/img/teaser/icone-192.png',
    data: attente ? `/#/en-ligne/${attente.code}` : '/',
  });
}
self.addEventListener('push', (e) => e.waitUntil(annoncer()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((pages) => (pages[0] ? pages[0].focus() : self.clients.openWindow(e.notification.data))),
  );
});
