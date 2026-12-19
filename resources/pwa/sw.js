/* ITFleet service worker. Served by PwaController with __VERSION__ and __PRECACHE__ injected. */
const VERSION = '__VERSION__';
const PRECACHE_URLS = __PRECACHE__;

const SHELL_CACHE = `itfleet-shell-${VERSION}`;
const PAGES_CACHE = 'itfleet-pages-v1';
const RUNTIME_CACHE = 'itfleet-runtime-v1';
const KNOWN_CACHES = [SHELL_CACHE, PAGES_CACHE, RUNTIME_CACHE];

const NETWORK_TIMEOUT_MS = 4000;
const MAX_RUNTIME_ENTRIES = 120;
const MAX_PAGE_ENTRIES = 150;

/** Same-origin paths that must always hit the network (live data, auth, AI, mutations). */
const NETWORK_ONLY_PREFIXES = ['/fleet-assistant', '/session-keepalive', '/search/quick', '/notifications', '/sw.js', '/demo', '/logout', '/login', '/register', '/forgot-password', '/reset-password', '/api'];

/** Pages warmed after sign-in so a hard refresh works offline too. */
const WARM_PATHS = ['/dashboard', '/devices', '/employees', '/stockrooms', '/licenses', '/maintenance', '/procurement', '/contracts', '/custody', '/mismatches', '/role-profiles', '/my-assets', '/audit-logs'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(SHELL_CACHE);
            await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
            await self.skipWaiting();
        })()
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const names = await caches.keys();
            await Promise.all(names.filter((n) => n.startsWith('itfleet-') && !KNOWN_CACHES.includes(n)).map((n) => caches.delete(n)));
            await self.clients.claim();
        })()
    );
});

self.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'WARM_PAGES') {
        event.waitUntil(warmPages(Array.isArray(data.paths) && data.paths.length ? data.paths : WARM_PATHS));
    } else if (data.type === 'CLEAR_USER_DATA') {
        event.waitUntil(caches.delete(PAGES_CACHE));
    }
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Wipe cached authenticated pages when the user signs out.
    if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/logout') {
        event.respondWith(
            fetch(request).finally(() => caches.delete(PAGES_CACHE))
        );
        return;
    }

    if (request.method !== 'GET') {
        return;
    }

    if (url.origin !== self.location.origin) {
        handleCrossOrigin(event, url);
        return;
    }

    if (NETWORK_ONLY_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'))) {
        return;
    }

    if (url.pathname.startsWith('/build/') || url.pathname.startsWith('/images/') || url.pathname === '/manifest.webmanifest' || url.pathname === '/favicon.ico') {
        event.respondWith(cacheFirst(request, SHELL_CACHE, RUNTIME_CACHE));
        return;
    }

    if (url.pathname.startsWith('/user/') || url.pathname.startsWith('/storage/') || url.pathname.startsWith('/hardware')) {
        event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
        return;
    }

    const isInertia = request.headers.has('X-Inertia');
    const isNavigation = request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html');

    if (isInertia || isNavigation) {
        event.respondWith(handlePage(request, url, isInertia));
    }
});

function handleCrossOrigin(event, url) {
    const isFontCss = url.hostname === 'fonts.bunny.net' || url.hostname === 'fonts.googleapis.com';
    const isFontFile = url.hostname.endsWith('bunny.net') || url.hostname === 'fonts.gstatic.com';
    const isImage = /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(url.pathname) || url.hostname.endsWith('wikimedia.org');

    if (isFontCss || isFontFile || isImage) {
        event.respondWith(staleWhileRevalidate(event.request, RUNTIME_CACHE));
    }
}

/** Cache key: Inertia JSON and full HTML for the same URL are different documents. */
function pageKey(url, isInertia) {
    return new Request(`${url.origin}${url.pathname}${url.search}${url.search ? '&' : '?'}__variant=${isInertia ? 'inertia' : 'html'}`);
}

async function handlePage(request, url, isInertia) {
    const key = pageKey(url, isInertia);
    const cache = await caches.open(PAGES_CACHE);

    try {
        const response = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
        if (isCacheablePage(response, url)) {
            cache.put(key, response.clone()).then(() => trimCache(PAGES_CACHE, MAX_PAGE_ENTRIES));
        }
        return response;
    } catch {
        const cached = await cache.match(key);
        if (cached) {
            return cached;
        }

        // Inertia XHR with only the HTML variant cached (or vice-versa): serve the other kind via full-page reload.
        if (isInertia) {
            const htmlVariant = await cache.match(pageKey(url, false));
            if (htmlVariant) {
                return new Response('', { status: 409, headers: { 'X-Inertia-Location': url.href } });
            }
        }

        const shell = await caches.open(SHELL_CACHE);
        const offline = await shell.match('/offline');
        if (!isInertia && offline) {
            return offline;
        }

        return new Response(JSON.stringify({ message: 'You are offline and this page has not been cached yet.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}

function isCacheablePage(response, url) {
    if (!response || response.status !== 200 || response.redirected) {
        return false;
    }
    const type = response.headers.get('Content-Type') || '';
    if (!type.includes('text/html') && !type.includes('application/json')) {
        return false;
    }
    return !NETWORK_ONLY_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'));
}

async function cacheFirst(request, primaryCacheName, fallbackCacheName) {
    const primary = await caches.open(primaryCacheName);
    const hit = (await primary.match(request)) || (await (await caches.open(fallbackCacheName)).match(request));
    if (hit) {
        return hit;
    }

    try {
        const response = await fetch(request);
        if (response && response.status === 200) {
            const runtime = await caches.open(fallbackCacheName);
            runtime.put(request, response.clone());
        }
        return response;
    } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
    }
}

async function staleWhileRevalidate(request, cacheName) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);

    const network = fetch(request)
        .then((response) => {
            if (response && (response.status === 200 || response.type === 'opaque')) {
                cache.put(request, response.clone()).then(() => trimCache(cacheName, MAX_RUNTIME_ENTRIES));
            }
            return response;
        })
        .catch(() => null);

    if (cached) {
        return cached;
    }

    return (await network) || new Response('', { status: 504, statusText: 'Offline' });
}

function fetchWithTimeout(request, ms) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        fetch(request).then(
            (res) => {
                clearTimeout(timer);
                resolve(res);
            },
            (err) => {
                clearTimeout(timer);
                reject(err);
            }
        );
    });
}

async function trimCache(cacheName, max) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > max) {
        await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
    }
}

/** Prefetch full-page HTML for primary routes so hard refreshes work offline after first sign-in.
 *  Inertia XHR variants fill the cache naturally as the user navigates (they need the live asset version header). */
async function warmPages(paths) {
    const cache = await caches.open(PAGES_CACHE);

    for (const path of paths) {
        const url = new URL(path, self.location.origin);
        const key = pageKey(url, false);
        if (await cache.match(key)) {
            continue;
        }

        try {
            const response = await fetch(url.href, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
            if (isCacheablePage(response, url)) {
                await cache.put(key, response.clone());
            }
        } catch {
            return; // Offline or server stopped: stop warming.
        }
    }
}
