// Guarda o jogo no aparelho. `phone.js` preenche a versão e a lista de arquivos a cada build.

const VERSION = "7b9690cdbac5";
const FILES = ["assets/academy-Cj_FB1ye.m4a","assets/academy-Cj_FB1ye.opus","assets/air-attack-1-BocW_dQ0.m4a","assets/air-attack-1-BocW_dQ0.opus","assets/air-order-1-ODXx1B2r.m4a","assets/air-order-1-ODXx1B2r.opus","assets/air-select-1-Ds3iMbKg.m4a","assets/air-select-1-Ds3iMbKg.opus","assets/airfield-DkwuyHF0.m4a","assets/airfield-DkwuyHF0.opus","assets/alegreya-sans-latin-500-italic-DW4h7Ct6.woff2","assets/alegreya-sans-latin-500-normal-C8RXoljA.woff2","assets/alegreya-sans-latin-800-normal-B2pAI65_.woff2","assets/angevin-BESG-POo.m4a","assets/angevin-BESG-POo.opus","assets/anglozulu-cQNZRpRb.m4a","assets/anglozulu-cQNZRpRb.opus","assets/archer-attack-1-BnHeHB97.m4a","assets/archer-attack-1-BnHeHB97.opus","assets/archer-attack-2-CGJ3lSDm.m4a","assets/archer-attack-2-CGJ3lSDm.opus","assets/archer-attack-3-CSLm-4ft.m4a","assets/archer-attack-3-CSLm-4ft.opus","assets/archer-order-1-xCFd6IN4.m4a","assets/archer-order-1-xCFd6IN4.opus","assets/archer-select-1-DjfyIbPt.m4a","assets/archer-select-1-DjfyIbPt.opus","assets/archer-select-2-BIY9zUjO.m4a","assets/archer-select-2-BIY9zUjO.opus","assets/archive-C6SvI_zD.m4a","assets/archive-C6SvI_zD.opus","assets/ascending-the-vale-x--eP7f2.m4a","assets/ascending-the-vale-x--eP7f2.opus","assets/at-launch-B9_aUnzO.m4a","assets/at-launch-B9_aUnzO.opus","assets/barracks-gKXLxKSC.m4a","assets/barracks-gKXLxKSC.opus","assets/castle-CGRzfpH6.m4a","assets/castle-CGRzfpH6.opus","assets/cavalry-attack-1-CGxAUzZq.m4a","assets/cavalry-attack-1-CGxAUzZq.opus","assets/cavalry-attack-2-BEDZ6WZF.m4a","assets/cavalry-attack-2-BEDZ6WZF.opus","assets/cavalry-attack-3-Ci5rPSYY.m4a","assets/cavalry-attack-3-Ci5rPSYY.opus","assets/cavalry-order-1-xmS_oz7q.m4a","assets/cavalry-order-1-xmS_oz7q.opus","assets/cavalry-order-2-CG5YJXur.m4a","assets/cavalry-order-2-CG5YJXur.opus","assets/cavalry-select-1-XgtzoyhM.m4a","assets/cavalry-select-1-XgtzoyhM.opus","assets/citizen-order-1-Dzt0ox0Z.m4a","assets/citizen-order-1-Dzt0ox0Z.opus","assets/citizen-select-1-DvMMLVHB.m4a","assets/citizen-select-1-DvMMLVHB.opus","assets/city_center-DSeOkCNN.m4a","assets/city_center-DSeOkCNN.opus","assets/dark-times-DXuqpBlC.m4a","assets/dark-times-DXuqpBlC.opus","assets/dock-D1nTo7y4.m4a","assets/dock-D1nTo7y4.opus","assets/eastern-thought-Cyhz5C8h.m4a","assets/eastern-thought-Cyhz5C8h.opus","assets/elephant-cavalry-attack-1-q-wGIS6K.m4a","assets/elephant-cavalry-attack-1-q-wGIS6K.opus","assets/elephant-cavalry-attack-2-DBvD5osR.m4a","assets/elephant-cavalry-attack-2-DBvD5osR.opus","assets/elephant-order-1-BJSpRKK8.m4a","assets/elephant-order-1-BJSpRKK8.opus","assets/elephant-select-1-B4dgXUZZ.m4a","assets/elephant-select-1-B4dgXUZZ.opus","assets/elephant-siege-attack-1-CsG8zC07.m4a","assets/elephant-siege-attack-1-CsG8zC07.opus","assets/farm-Bi5X2yPj.m4a","assets/farm-Bi5X2yPj.opus","assets/five-armies-DXLA1vIt.m4a","assets/five-armies-DXLA1vIt.opus","assets/forum-DoXXURAV.m4a","assets/forum-DoXXURAV.opus","assets/foundry-DNeZwDdS.m4a","assets/foundry-DNeZwDdS.opus","assets/full-on-D8nhjdTh.m4a","assets/full-on-D8nhjdTh.opus","assets/grand_library-B-tOCINb.m4a","assets/grand_library-B-tOCINb.opus","assets/icon-Dk6F5-lG.png","assets/index-hz0ifwA8.js","assets/index-ubsy_t4C.css","assets/infantry-attack-1-C7PL60ZG.m4a","assets/infantry-attack-1-C7PL60ZG.opus","assets/infantry-attack-2-Cb9sZlBi.m4a","assets/infantry-attack-2-Cb9sZlBi.opus","assets/infantry-attack-3-AsmQRUfn.m4a","assets/infantry-attack-3-AsmQRUfn.opus","assets/infantry-attack-4-D7WHbAvK.m4a","assets/infantry-attack-4-D7WHbAvK.opus","assets/infantry-attack-5-DBqKGWny.m4a","assets/infantry-attack-5-DBqKGWny.opus","assets/infantry-attack-6-DE19VMoI.m4a","assets/infantry-attack-6-DE19VMoI.opus","assets/infantry-attack-7-DJQwobjH.m4a","assets/infantry-attack-7-DJQwobjH.opus","assets/infantry-order-1-DTAElzZo.m4a","assets/infantry-order-1-DTAElzZo.opus","assets/infantry-order-2-DN_46kRc.m4a","assets/infantry-order-2-DN_46kRc.opus","assets/infantry-select-1-I42WrKCk.m4a","assets/infantry-select-1-I42WrKCk.opus","assets/infantry-select-2-BuQtOg_m.m4a","assets/infantry-select-2-BuQtOg_m.opus","assets/ishikari-lore-ihZ3NS5N.m4a","assets/ishikari-lore-ihZ3NS5N.opus","assets/leader-order-1-B-Bc9ufI.m4a","assets/leader-order-1-B-Bc9ufI.opus","assets/leader-select-1-DGtP9yx1.m4a","assets/leader-select-1-DGtP9yx1.opus","assets/library-DOPVqSTs.m4a","assets/library-DOPVqSTs.opus","assets/logo-Cv3RPycj.svg","assets/lost-time-Cl_7lomO.m4a","assets/lost-time-Cl_7lomO.opus","assets/lumber_camp-QA5GWpV4.m4a","assets/lumber_camp-QA5GWpV4.opus","assets/market-BJqjJvq3.m4a","assets/market-BJqjJvq3.opus","assets/menu-battle-chF22HqK.mp4","assets/menu-battle-chF22HqK.webm","assets/mighty-and-meek-Cdckr7VH.m4a","assets/mighty-and-meek-Cdckr7VH.opus","assets/mill-Boh00FEh.m4a","assets/mill-Boh00FEh.opus","assets/mine-Wgf5ZeOO.m4a","assets/mine-Wgf5ZeOO.opus","assets/naval-attack-1-DsP40s8M.m4a","assets/naval-attack-1-DsP40s8M.opus","assets/naval-attack-2-BK6o9igZ.m4a","assets/naval-attack-2-BK6o9igZ.opus","assets/naval-attack-3-B1TOjbj5.m4a","assets/naval-attack-3-B1TOjbj5.opus","assets/naval-order-1-DuthRr_E.m4a","assets/naval-order-1-DuthRr_E.opus","assets/naval-order-2-D3E4wAjK.m4a","assets/naval-order-2-D3E4wAjK.opus","assets/naval-select-1-AtLhCpVM.m4a","assets/naval-select-1-AtLhCpVM.opus","assets/our-story-begins-Cm_W3lZ9.m4a","assets/our-story-begins-Cm_W3lZ9.opus","assets/palace-DhiP0i3B.m4a","assets/palace-DhiP0i3B.opus","assets/playfair-display-sc-latin-700-normal-hRKzsdFR.woff","assets/playfair-display-sc-latin-700-normal-ltnIq3th.woff2","assets/playfair-display-sc-latin-900-normal-BOlgcQ55.woff2","assets/playfair-display-sc-latin-900-normal-BltCjeVo.woff","assets/sawmill-DA3lZpOA.m4a","assets/sawmill-DA3lZpOA.opus","assets/siege-attack-1-BGH4-qLf.m4a","assets/siege-attack-1-BGH4-qLf.opus","assets/siege-attack-2-CGYiTcPP.m4a","assets/siege-attack-2-CGYiTcPP.opus","assets/siege-order-1-CP4Ste8z.m4a","assets/siege-order-1-CP4Ste8z.opus","assets/siege-select-1-B3g5gMI0.m4a","assets/siege-select-1-B3g5gMI0.opus","assets/siege_workshop-BGOd61VZ.m4a","assets/siege_workshop-BGOd61VZ.opus","assets/stable-CU5EBw9y.m4a","assets/stable-CU5EBw9y.opus","assets/supply-order-1-Be4IP-6K.m4a","assets/supply-order-1-Be4IP-6K.opus","assets/supply-select-1-JI6V0mXN.m4a","assets/supply-select-1-JI6V0mXN.opus","assets/supreme_temple-C0sEgCiY.m4a","assets/supreme_temple-C0sEgCiY.opus","assets/tabuk-BTLb7MXs.m4a","assets/tabuk-BTLb7MXs.opus","assets/temple-B8L_EnUg.m4a","assets/temple-B8L_EnUg.opus","assets/tower-DIIv5X3f.m4a","assets/tower-DIIv5X3f.opus","assets/unifrakturcook-latin-700-normal-D9FREbri.woff","assets/unifrakturcook-latin-700-normal-Hw99rxGi.woff2","assets/united-gamers-CLA3XHFm.svg","assets/wonder-FlLPxv-s.m4a","assets/wonder-FlLPxv-s.opus","icon-180.png","icon-192.png","icon-512.png","icon-maskable-512.png","index.html","manifest.webmanifest","sim.wasm"];
const CORE = `roe-core-${VERSION}`;
/** Músicas e vídeo pesam muito mais que o resto: só ficam guardados depois de tocados. O nome deles muda com o conteúdo. */
const MEDIA = "roe-media";

const url = (file) => new URL(file, self.registration.scope).href;
/** Os sons curtos vão com o jogo, no formato que este navegador toca. */
const apple = /AppleWebKit/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent);
const isAudio = (file) => /\.(opus|m4a)$/.test(file);
const heavy = new Set(["assets/angevin-BESG-POo.opus","assets/anglozulu-cQNZRpRb.opus","assets/ascending-the-vale-x--eP7f2.opus","assets/at-launch-B9_aUnzO.opus","assets/dark-times-DXuqpBlC.opus","assets/eastern-thought-Cyhz5C8h.opus","assets/five-armies-DXLA1vIt.opus","assets/full-on-D8nhjdTh.opus","assets/ishikari-lore-ihZ3NS5N.opus","assets/lost-time-Cl_7lomO.opus","assets/menu-battle-chF22HqK.webm","assets/mighty-and-meek-Cdckr7VH.opus","assets/our-story-begins-Cm_W3lZ9.opus","assets/tabuk-BTLb7MXs.opus","assets/angevin-BESG-POo.m4a","assets/anglozulu-cQNZRpRb.m4a","assets/ascending-the-vale-x--eP7f2.m4a","assets/at-launch-B9_aUnzO.m4a","assets/dark-times-DXuqpBlC.m4a","assets/eastern-thought-Cyhz5C8h.m4a","assets/five-armies-DXLA1vIt.m4a","assets/full-on-D8nhjdTh.m4a","assets/ishikari-lore-ihZ3NS5N.m4a","assets/lost-time-Cl_7lomO.m4a","assets/menu-battle-chF22HqK.mp4","assets/mighty-and-meek-Cdckr7VH.m4a","assets/our-story-begins-Cm_W3lZ9.m4a","assets/tabuk-BTLb7MXs.m4a"]);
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
