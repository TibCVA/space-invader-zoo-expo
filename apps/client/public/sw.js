/*
 * Le facteur des rappels. Android refuse les notifications d'une page ordinaire :
 * il faut passer par ce fichier. Il ne garde aucune copie du jeu et n'intercepte
 * aucune requête : une mise à jour n'attend jamais après lui.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((pages) => (pages[0] ? pages[0].focus() : self.clients.openWindow(e.notification.data))),
  );
});
