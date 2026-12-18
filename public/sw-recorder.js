// --- sw-recorder.js ---
// Service worker minimal : rend l'application Recorder installable.

self.addEventListener('install', function () {
    self.skipWaiting();
});

self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {
    // Pas de mise en cache : on laisse le navigateur faire son travail.
});
