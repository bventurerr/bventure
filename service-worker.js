
/* ==========================================
   BVENTURE — SERVICE WORKER
   Cache e funcionamento offline
   ========================================== */

const CACHE_NAME = "bventure-v11";

const ARQUIVOS_CACHE = [
    "./",
    "./index.html",
    "./login.html",
    "./manifest.json",

    "./assets/icons/icon-192.png",
    "./assets/icons/icon-512.png",
    "./assets/icons/icon-maskable-192.png",
    "./assets/icons/icon-maskable-512.png",
    "./assets/icons/apple-touch-icon.png"
];


// ==========================================
// INSTALAÇÃO
// ==========================================

self.addEventListener("install", (event) => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ARQUIVOS_CACHE))
    );

    self.skipWaiting();

});


// ==========================================
// ATIVAÇÃO
// ==========================================

self.addEventListener("activate", (event) => {

    event.waitUntil((async () => {

        const nomesCaches = await caches.keys();

        await Promise.all(
            nomesCaches
                .filter(nome =>
                    nome.startsWith("bventure-") &&
                    nome !== CACHE_NAME
                )
                .map(nome => caches.delete(nome))
        );

        await self.clients.claim();

        const clientes = await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true
        });

        clientes.forEach(cliente => {
            cliente.postMessage({
                tipo: "BVENTURE_ATUALIZADO"
            });
        });

    })());

});


// ==========================================
// REQUISIÇÕES
// ==========================================

self.addEventListener("fetch", (event) => {

    const request = event.request;

    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) {
        return;
    }


    // ======================================
    // PÁGINAS HTML
    // ======================================

    if (request.mode === "navigate") {

        event.respondWith((async () => {

            try {

                const response = await fetch(request);

                if (response.ok) {

                    const cache = await caches.open(
                        CACHE_NAME
                    );

                    await cache.put(
                        request,
                        response.clone()
                    );

                }

                return response;

            } catch (erro) {

                const cache = await caches.match(
                    request
                );

                if (cache) {
                    return cache;
                }

                // Não substituir validar.html
                // ou outras páginas por index.html.

                return new Response(
                    `<!DOCTYPE html>
                    <html lang="pt-BR">
                    <head>
                        <meta charset="UTF-8">
                        <meta name="viewport"
                              content="width=device-width, initial-scale=1">
                        <title>Bventure — Offline</title>
                    </head>
                    <body>
                        <h1>Sem conexão</h1>
                        <p>Não foi possível carregar esta página.</p>
                        <p>Verifique sua internet e tente novamente.</p>
                    </body>
                    </html>`,
                    {
                        status: 503,
                        headers: {
                            "Content-Type":
                                "text/html; charset=utf-8"
                        }
                    }
                );

            }

        })());

        return;
    }


    // ======================================
    // CSS, JS E ARQUIVOS LOCAIS
    // ======================================

    event.respondWith((async () => {

        try {

            const response = await fetch(request);

            if (response.ok) {

                const cache = await caches.open(
                    CACHE_NAME
                );

                await cache.put(
                    request,
                    response.clone()
                );

            }

            return response;

        } catch (erro) {

            const cache = await caches.match(
                request
            );

            return cache || Response.error();

        }

    })());

});
