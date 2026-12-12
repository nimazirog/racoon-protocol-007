'use strict';
const CACHE_NAME = 'raccoon-shell-rc1-live';
const CORE = ["/", "/index.html", "/control-room.html", "/manifest.webmanifest", "/alternate.js", "/app.js", "/art.js", "/assets/01-neutral.webp", "/assets/02-laugh.webp", "/assets/03-knife.webp", "/assets/04-shush.webp", "/assets/05-moon.webp", "/assets/06-peek.webp", "/assets/07-tear.webp", "/assets/08-cool.webp", "/assets/09-cloud.webp", "/assets/10-giggle.webp", "/assets/11-whisper.webp", "/assets/apple-touch-icon.png", "/assets/cinema-projection.svg", "/assets/control-drawer-front.png", "/assets/hall-detail-2-front.webp", "/assets/hall-detail-2.webp", "/assets/hall-detail-3-front.webp", "/assets/hall-detail-3.webp", "/assets/hall-detail-7.webp", "/assets/hall-state-2.webp", "/assets/hall-state-3.webp", "/assets/hall-state-7.webp", "/assets/icon-192.png", "/assets/icon-512.png", "/assets/intro.webp", "/assets/object-cinema-5.svg", "/assets/object-cinema-6.svg", "/assets/object-cinema-7.svg", "/assets/object-control-5.svg", "/assets/object-control-6.svg", "/assets/object-control-7.svg", "/assets/object-final-5.svg", "/assets/object-final-6.svg", "/assets/object-final-7.svg", "/assets/object-hall-0.svg", "/assets/object-hall-5.svg", "/assets/object-hall-6.svg", "/assets/object-hall-7.svg", "/assets/object-hideout-5.svg", "/assets/object-hideout-6.svg", "/assets/object-hideout-7.svg", "/assets/object-kitchen-5.svg", "/assets/object-kitchen-6.svg", "/assets/object-kitchen-7.svg", "/assets/object-lab-5.svg", "/assets/object-lab-6.svg", "/assets/object-lab-7.svg", "/assets/object-vault-5.svg", "/assets/object-vault-6.svg", "/assets/object-vault-7.svg", "/assets/room-cinema.webp", "/assets/room-control.webp", "/assets/room-final.webp", "/assets/room-hall-base-layer.webp", "/assets/room-hall-prop-0.webp", "/assets/room-hall-prop-5.webp", "/assets/room-hall-prop-6.webp", "/assets/room-hall-prop-7.webp", "/assets/room-hall-prop-layer.webp", "/assets/room-hall.webp", "/assets/room-hideout.webp", "/assets/room-kitchen.webp", "/assets/room-lab.webp", "/assets/room-vault.webp", "/assets/scene-cinema.svg", "/assets/scene-control.svg", "/assets/scene-final.svg", "/assets/scene-hall.svg", "/assets/scene-hideout.svg", "/assets/scene-kitchen.svg", "/assets/scene-lab.svg", "/assets/scene-vault.svg", "/assets/whisper.webp", "/board.js", "/control-room.css", "/control-room.js", "/director.js", "/echo.js", "/experience.js", "/film.js", "/foley.js", "/hall-props.js", "/hall-states.js", "/living.js", "/mechanics.js", "/narrative.js", "/object-feedback.js", "/room-states.js", "/scene-inspect.js", "/scene-play.js", "/spatial.js", "/style.css", "/tandem.js", "/tray.js", "/voice.js", "/workbench.js", "/workshop.js"];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('raccoon-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
const STATIC_ROUTES = new Set(CORE);
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/api/') || url.pathname === '/health' ||
      !STATIC_ROUTES.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (url.pathname.startsWith('/assets/')) {
      const cachedAsset = await cache.match(url.pathname);
      if (cachedAsset) return cachedAsset;
    }
    try {
      return await fetch(request);
    } catch (error) {
      return (await cache.match(url.pathname)) || Response.error();
    }
  })());
});
