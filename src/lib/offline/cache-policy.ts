/**
 * What the service worker may keep on the device. Everything else always goes to the network.
 * Pages hold personal finance data, so the list is short and explicit (see ADR 0015).
 */

/** Pages readable offline, with the last copy seen. `/operations/*` is not one: editing needs a connection. */
const READABLE_PAGES = ['/', '/comptes', '/enveloppes', '/ajouter'] as const;

/** SvelteKit loads the data of a page from `<path>/__data.json` on client-side navigations. */
const DATA_SUFFIX = '/__data.json';

/** Signing in or out changes who the cached pages belong to. */
// A passkey sign-in has its own endpoint: it must empty the cache like a password one.
const SESSION_PATHS = ['/login', '/login/passkey/verify', '/logout'] as const;

/** The path of a page, without the data suffix and without a trailing slash (but "/" stays). */
function pageOf(pathname: string): string {
	const bare = pathname.endsWith(DATA_SUFFIX) ? pathname.slice(0, -DATA_SUFFIX.length) : pathname;
	return bare === '' ? '/' : bare;
}

/** Whether a GET of this URL may be answered from the last copy when the network is down. */
export function isReadablePage(url: URL): boolean {
	return (READABLE_PAGES as readonly string[]).includes(pageOf(url.pathname));
}

/** A response is kept only when it is a plain success: never an error page or a redirect. */
export function isCacheable(request: { method: string; url: string }, response: Response): boolean {
	return (
		request.method === 'GET' &&
		isReadablePage(new URL(request.url)) &&
		response.status === 200 &&
		!response.redirected &&
		response.type === 'basic'
	);
}

/** A sign-in or sign-out must empty the page cache before the request goes on. */
export function endsSession(request: { method: string; url: string }): boolean {
	return (
		request.method === 'POST' &&
		(SESSION_PATHS as readonly string[]).includes(new URL(request.url).pathname)
	);
}

/** Name of the cache of static files for one build: it changes with the hashed file names. */
export function staticCacheName(paths: readonly string[]): string {
	let hash = 5381;
	for (const path of [...paths].sort())
		for (let i = 0; i < path.length; i++) hash = ((hash * 33) ^ path.charCodeAt(i)) >>> 0;
	return `koin-static-${hash.toString(36)}`;
}

export const PAGES_CACHE = 'koin-pages';
