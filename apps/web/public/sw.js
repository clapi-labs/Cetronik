// Service worker del portal: recibe las notificaciones y, al tocarlas, abre el portal donde está lo que avisan.
// No guarda nada en caché: el portal siempre se ve en vivo.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  // Siempre se muestra: iPhone retira el permiso si un aviso llega sin notificación.
  event.waitUntil(
    self.registration.showNotification(data.title || "Cetronik", {
      body: data.body || "",
      // Una por chat o equipo: la nueva reemplaza a la anterior y vuelve a sonar.
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      vibrate: [200, 100, 200],
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(url);
      try {
        await open.focus();
      } catch {
        // Si el sistema no deja traerla al frente, igual se le pide que vaya.
      }
      open.postMessage({ type: "abrir", url });
    })(),
  );
});
