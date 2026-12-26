// Guarda o jogo no aparelho. `phone.js` preenche a versão e a lista de arquivos a cada build.

const VERSION = "__VERSION__";
const FILES = [/* arquivos */];
const CORE = `roe-core-${VERSION}`;
/** Músicas e vídeo pesam muito mais que o resto: só ficam guardados depois de tocados. O nome deles muda com o conteúdo. */
const MEDIA = "roe-media";

const url = (file) => new URL(file, self.registration.scope).href;
/** Os sons curtos vão com o jogo, no formato que este navegador toca. */
const apple = /AppleWebKit/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent);
const isAudio = (file) => /\.(opus|m4a)$/.test(file);
const heavy = new Set([/* pesados */]);
const core = FILES.filter((file) => !heavy.has(file) && (!isAudio(file) || file.endsWith(apple ? ".m4a" : ".opus")));
const media = new Set(FILES.filter((file) => !core.includes(file)).map(url));
const start = url("index.html");
const known = new Set(core.map(url));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CORE).then((cache) =>
    cache.addAll(core.map((file) => new Request(url(file), { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("roe-core-") && name !== CORE) await caches.delete(name);
    }
    const cache = await caches.open(MEDIA);
    for (const request of await cache.keys()) if (!media.has(request.url)) await cache.delete(request);
    await self.clients.claim();
  })());
});

// A versão nova só assume quando o jogo é fechado e aberto: assim código e regras são sempre da mesma versão.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const target = request.url.split(/[?#]/)[0];
  if (request.mode === "navigate" && target.startsWith(self.registration.scope)) {
    event.respondWith(caches.open(CORE).then(async (cache) => (await cache.match(start)) ?? fetch(request)));
  } else if (known.has(target)) {
    event.respondWith(caches.open(CORE).then(async (cache) => (await cache.match(target)) ?? fetch(request)));
  } else if (media.has(target)) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA);
      const saved = await cache.match(target);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.status === 200) event.waitUntil(cache.put(target, response.clone()).catch(() => {}));
      return response;
    })());
  }
});
