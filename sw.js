/* Programme de fond de l'application : la rend installable (bureau du Mac ou du PC, écran d'accueil du téléphone) et
   affiche les notifications. La page se charge toujours depuis le site, à jour ; sont gardés la page « hors connexion »
   et les fichiers versionnés (?v=), dont l'adresse change à chaque modification. */
// Seule la page « hors connexion » (et ce qu'elle affiche) est gardée : quand le réseau manque, elle remplace l'erreur
// du navigateur. Tout le reste vient toujours du site.
var RESERVE = 'hors-ligne-1', FICHIERS = 'fichiers-1', PAGES = ['hors-ligne.html', 'assets/polices/polices.css', 'assets/polices/geist-normal-latin.woff2',
  'assets/polices/bodoni-moda-normal-latin.woff2', 'assets/marque/logo.svg', 'assets/marque/logo-clair.svg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(RESERVE).then(function (c) { return c.addAll(PAGES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k !== RESERVE && k !== FICHIERS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).catch(function () { return caches.match('hors-ligne.html'); }));
    return;
  }
  // Scripts, styles et polices du studio : servis depuis l'appareil tout de suite, puis relus sur le site en arrière-plan
  // pour la fois suivante (audit du 07/12/2026). L'ouverture n'attend plus les quelque 430 Ko de fichiers ; un fichier
  // modifié sans changer son ?v= arrive quand même à l'ouverture d'après. Les anciennes versions d'un même fichier sont
  // effacées. config.js, la page et les données ne passent jamais par ici.
  var u = new URL(r.url);
  if (u.origin === self.location.origin && (/[?&]v=/.test(u.search) && /\.(js|css)$/.test(u.pathname)
      || /\/assets\/polices\/[^/]+\.woff2$/.test(u.pathname) || /\/assets\/vendeur\/supabase-[0-9.]+\.js$/.test(u.pathname))) {
    e.respondWith(caches.open(FICHIERS).then(function (c) {
      var frais = fetch(r).then(function (rep) {
        if (rep.ok && rep.type === 'basic') {
          var copie = rep.clone();
          c.keys().then(function (cles) {
            cles.forEach(function (k) { var a = new URL(k.url); if (a.pathname === u.pathname && a.search !== u.search) c.delete(k); });
            return c.put(r, copie);
          });
        }
        return rep;
      });
      return c.match(r).then(function (garde) {
        if (garde) { e.waitUntil(frais.catch(function () {})); return garde; }
        return frais;
      });
    }));
    return;
  }
  // Ressources de la page hors connexion : réseau d'abord, réserve si le réseau manque
  if (new URL(r.url).origin === self.location.origin && PAGES.some(function (p) { return r.url.indexOf(p) >= 0; }) && !/[?]v=/.test(r.url)) {
    e.respondWith(fetch(r).catch(function () { return caches.match(r, { ignoreSearch: true }); }));
  }
});
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { corps: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Studio Lili', {
    body: d.corps || '', icon: 'assets/marque/icone-192.png', badge: 'assets/marque/icone-192.png', tag: d.tag || 'studio-' + Date.now(), data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (fen) {
    for (var i = 0; i < fen.length; i++) if ('focus' in fen[i]) { if ('navigate' in fen[i]) fen[i].navigate(url).catch(function () {}); return fen[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
