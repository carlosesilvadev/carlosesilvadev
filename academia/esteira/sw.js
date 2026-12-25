// Esteira - service worker de notificacoes das trocas
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) { event.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  var title = data.title || "Esteira";
  var options = {
    body: data.body || "Hora de trocar o ritmo.",
    icon: data.icon || "icon-192.png",
    badge: "icon-192.png",
    tag: data.tag || "esteira",
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: data.url || "./" }
  };
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      var focused = list.some(function (c) { return c.focused || c.visibilityState === "visible"; });
      if (focused) {
        list.forEach(function (c) { c.postMessage({ type: "esteira-push", title: title, body: options.body }); });
        return;
      }
      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ("focus" in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
