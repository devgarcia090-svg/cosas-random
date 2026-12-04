// Service worker del panel: solo muestra los avisos (no guarda nada en caché).
self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Aviso', {
      body: d.texto || '',
      icon: '/iconos/icono-192.png',
      badge: '/iconos/icono-192.png',
      data: { url: d.url || '/panel/' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/panel/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) if (v.url.includes('/panel/')) return v.focus();
      return self.clients.openWindow(url);
    }),
  );
});
