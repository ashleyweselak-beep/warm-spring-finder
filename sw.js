// The app's own files: newest from the network, saved copy when offline. Fonts: saved copy first.
const APP = "warm-spring-app", FONTS = "warm-spring-fonts";
const FILES = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
const CSS = "https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;800&display=swap";

async function saveFonts() {
  const cache = await caches.open(FONTS), css = await fetch(CSS);
  if (!css.ok) return;
  const urls = (await css.clone().text()).match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) || [];
  await cache.addAll([...new Set(urls)]);
  await cache.put(CSS, css);
}

// Android's Share menu posts here. Leave it for the page, then open the app.
async function shared(request) {
  try {
    const form = await request.formData(), box = await caches.open("warm-spring-share");
    const photo = form.getAll("photo").find(f => f.size);
    await box.delete("photo");
    if (photo) await box.put("photo", new Response(photo));
    await box.put("info", new Response(["url", "text", "title"].map(k => form.get(k) || "").join("\n")));
  } catch {}
  return Response.redirect("./", 303);
}

self.addEventListener("install", e => e.waitUntil((async () => {
  await (await caches.open(APP)).addAll(FILES.map(f => new Request(f, { cache: "reload" })));
  await saveFonts().catch(() => {}); // without it, the phone's own font is used
  await self.skipWaiting();
})()));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const { request: q } = e, url = new URL(q.url);
  if (q.method === "POST" && url.href === new URL("share", registration.scope).href) return e.respondWith(shared(q));
  if (q.method !== "GET") return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(q.url, { ignoreVary: true }).then(hit => hit || fetch(q)));
  } else if (url.origin === location.origin) {
    const key = q.mode === "navigate" ? "./" : q;
    e.respondWith((async () => {
      const cache = await caches.open(APP);
      try {
        const res = await fetch(q, { signal: AbortSignal.timeout(4000) });
        if (res.ok) await cache.put(key, res.clone());
        return res;
      } catch (err) {
        const hit = await cache.match(key);
        if (hit) return hit;
        throw err;
      }
    })());
  }
});
