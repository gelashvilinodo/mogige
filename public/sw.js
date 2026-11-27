// Only the offline explanation is cached. Room APIs, WebSockets and application
// assets always use the network, so a deployment never pins an old game client.
const CACHE = "mogige-offline-v2";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add("/offline")));
  // Activate on the next normal app launch; do not replace an active game.
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => (key.startsWith("mogige-offline-") || key.startsWith("axlosxar-offline-")) && key !== CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.mode !== "navigate" ||
    url.pathname.startsWith("/api/") ||
    url.origin !== self.location.origin
  )
    return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const page = await caches.match("/offline");
      return (
        (page &&
          new Response(page.body, {
            status: page.status,
            headers: page.headers,
          })) ||
        new Response("თამაშს ინტერნეტკავშირი სჭირდება.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );
    }),
  );
});
