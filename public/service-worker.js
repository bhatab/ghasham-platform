// Bump cache names when offline behavior or cached route markup changes so an
// already-installed service worker does not keep serving the previous UI.
const APP_CACHE = "ghasham-app-shell-v3";
const ASSET_CACHE = "ghasham-static-assets-v3";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await cache.addAll(["/offline-shell.html", "/offline-generic.html"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("ghasham-") && ![APP_CACHE, ASSET_CACHE].includes(name)).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "CACHE_OFFLINE_APP") {
    event.waitUntil((async () => {
      const cache = await caches.open(APP_CACHE);
      const cachedPaths = [];
      const paths = ["/", "/offline", "/offline-unavailable", "/books", "/lessons", "/plans", "/profile", "/competition", "/tests/training", "/tests/mock", "/tools", "/tools/ai", "/tools/explanations", "/tools/question-search", "/tools/study-timer", "/tools/weighted-grade", "/free-content"];
      for (let offset = 0; offset < paths.length; offset += 3) {
        await Promise.all(paths.slice(offset, offset + 3).map(async (path) => {
        try {
          const response = await fetch(path, { credentials: "include", cache: "no-store" });
          if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return;
          const html = await response.clone().text();
          // This route is target-specific. Caching it under the bare path can
          // replay another page's offline message and discard its target query.
          if (path !== "/offline-unavailable") await cache.put(path, response.clone());
          cachedPaths.push(path);
          const assetCache = await caches.open(ASSET_CACHE);
          const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
            .map((match) => new URL(match[1].replaceAll("&amp;", "&"), self.location.origin))
            .filter((asset) => asset.pathname.startsWith("/_next/static/") || asset.pathname.startsWith("/_next/image") || asset.pathname.startsWith("/brand/"))
            .filter((asset) => asset.origin === self.location.origin);
          assets.push(new URL("/brand/logo.svg", self.location.origin), new URL("/brand/logo-white.svg", self.location.origin));
          await Promise.all(assets.map(async (asset) => {
            const cached = await assetCache.match(asset.href);
            if (cached) return;
            const assetResponse = await fetch(asset.href, { credentials: "same-origin" });
            if (assetResponse.ok) await assetCache.put(asset.href, assetResponse);
          }));
        } catch { /* Keep the generic offline shell available when the route cannot be fetched. */ }
        }));
      }
      event.ports[0]?.postMessage({ type: "CACHE_OFFLINE_APP_COMPLETE", cachedPaths });
    })());
  }
  if (event.data?.type === "PURGE_PRIVATE_SHELLS") {
    event.waitUntil((async () => {
      const cache = await caches.open(APP_CACHE);
      await Promise.all(["/", "/offline", "/offline-unavailable", "/books", "/lessons", "/plans", "/profile", "/competition", "/tests/training", "/tests/mock", "/tools", "/tools/ai", "/tools/explanations", "/tools/question-search", "/tools/study-timer", "/tools/weighted-grade", "/free-content"].map((path) => cache.delete(path)));
    })());
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  if (url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/brand/")) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return cached ?? Response.error();
      }
    })());
    return;
  }

  if (request.mode !== "navigate") return;
  if (["/", "/offline", "/offline-unavailable", "/books", "/lessons", "/plans", "/profile", "/competition", "/tests/training", "/tests/mock", "/tools", "/tools/ai", "/tools/explanations", "/tools/question-search", "/tools/study-timer", "/tools/weighted-grade", "/free-content"].includes(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
          if (response.ok && url.pathname !== "/offline-unavailable") {
          const cache = await caches.open(APP_CACHE);
          await cache.put(url.pathname, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(url.pathname);
        if (cached) return cached;
        if (url.pathname !== "/offline-unavailable") {
          const target = `${url.pathname}${url.search}`;
          return Response.redirect(new URL(`/offline-unavailable?target=${encodeURIComponent(target)}`, self.location.origin), 302);
        }
        const fallback = await caches.match("/offline-generic.html");
        if (fallback) return fallback;
        return Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    try { return await fetch(request); }
    catch {
      const target = `${url.pathname}${url.search}`;
      return Response.redirect(new URL(`/offline-unavailable?target=${encodeURIComponent(target)}`, self.location.origin), 302);
    }
  })());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data?.json() ?? {}; } catch { payload = { body: event.data?.text() ?? "" }; }
  event.waitUntil(self.registration.showNotification(payload.title || "Ghasham", {
    body: payload.body || "",
    icon: "/brand/logo-icon-192.png",
    badge: "/brand/logo-icon-192.png",
    data: { url: typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/notifications", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => "focus" in client);
    if (existing) { void existing.navigate(target); return existing.focus(); }
    return self.clients.openWindow(target);
  }));
});
