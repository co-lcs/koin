import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import {
	PAGES_CACHE,
	endsSession,
	isCacheable,
	isReadablePage,
	staticCacheName
} from '#lib/offline/cache-policy.js';

/**
 * Makes the app installable and usable without a network (ADR 0015):
 * - build files and static files are kept per build, and served from there;
 * - a few pages (see `cache-policy.ts`) are fetched from the network first and, when it is down,
 *   served from the last copy seen;
 * - everything else, and every request that is not a GET, goes to the network untouched;
 * - the copies of pages are dropped at each sign-in and sign-out.
 */

const staticPaths = [...immutable.map((f) => f.path), ...assets.map((f) => f.path)].map(
	(p) => `/${p.replace(/^\//, '')}`
);
const staticSet = new Set(staticPaths);
const STATIC_CACHE = staticCacheName(staticPaths);

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(STATIC_CACHE)
			.then((cache) => cache.addAll(staticPaths))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((names) =>
				Promise.all(
					names.filter((n) => n !== STATIC_CACHE && n !== PAGES_CACHE).map((n) => caches.delete(n))
				)
			)
			.then(() => self.clients.claim())
	);
});

/** Shown when a page is asked for offline and was never visited. Plain HTML: no script. */
const offlinePage = () =>
	new Response(
		`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors ligne · Koin</title>
<body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem">
<h1 style="font-size:1.4rem">Tu es hors ligne</h1>
<p>Cette page n’est pas disponible sans réseau. Tu peux quand même <a href="/ajouter">ajouter une opération</a> : elle sera envoyée dès le retour du réseau.</p>
<p><a href="">Réessayer</a></p></body></html>`,
		{ status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
	);

async function networkFirst(event: FetchEvent): Promise<Response> {
	const { request } = event;
	const cache = await caches.open(PAGES_CACHE);
	try {
		const response = await fetch(request);
		if (isCacheable(request, response)) event.waitUntil(cache.put(request, response.clone()));
		return response;
	} catch {
		// Same URL first; the query only selects what is shown (an account), so any copy will do.
		const copy =
			(await cache.match(request)) ?? (await cache.match(request, { ignoreSearch: true }));
		if (copy) return copy;
		if (request.mode === 'navigate') return offlinePage();
		throw new TypeError('offline and not cached');
	}
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	if (endsSession(request)) {
		// Signing in or out changes whose pages these are: drop them before the request goes on.
		event.waitUntil(caches.delete(PAGES_CACHE));
		return;
	}
	if (request.method !== 'GET') return;

	if (staticSet.has(url.pathname)) {
		event.respondWith(
			caches.match(request, { cacheName: STATIC_CACHE }).then((hit) => hit ?? fetch(request))
		);
	} else if (isReadablePage(url)) {
		event.respondWith(networkFirst(event));
	} else if (request.mode === 'navigate') {
		event.respondWith(fetch(request).catch(offlinePage));
	}
});
