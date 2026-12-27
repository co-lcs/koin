import { error, redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { generateDue } from '#lib/server/accounts/recurrences.js';
import { SESSION_COOKIE, secureCookies } from '#lib/server/auth/config.js';
import { registerNotifications } from '#lib/server/notifications/triggers.js';
import { purgeOldAlerts } from '#lib/server/notifications/service.js';
import { purgeExpiredChallenges } from '#lib/server/auth/passkeys.js';
import { clearSessionCookie, loadSession, purgeExpiredSessions } from '#lib/server/auth/session.js';
import { runMigrations } from '#lib/server/db/index.js';
import { logger } from '#lib/server/logger.js';
import { securityHeaders } from '#lib/server/security-headers.js';

// Runs once when the server starts: apply pending migrations (single instance).
export const init: ServerInit = async () => {
	await runMigrations();
	registerNotifications();
	const hourly = async () => {
		await purgeExpiredSessions().catch((e) =>
			logger.error({ err: String(e) }, 'session purge failed')
		);
		await purgeExpiredChallenges().catch((e) =>
			logger.error({ err: String(e) }, 'challenge purge failed')
		);
		await purgeOldAlerts().catch((e) => logger.error({ err: String(e) }, 'alert purge failed'));
		await generateDue();
	};
	await hourly();
	setInterval(hourly, 60 * 60 * 1000).unref();
};

const PUBLIC_PREFIXES = ['/invite/', '/reset/', '/login/passkey/'];
const PUBLIC_PATHS = new Set(['/login', '/healthz']);

const authenticate: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.session = null;
	event.locals.pending = null;

	const token = event.cookies.get(SESSION_COOKIE);
	if (token) {
		const loaded = await loadSession(token);
		if (!loaded) clearSessionCookie(event.cookies);
		else if (loaded.pending) event.locals.pending = { id: loaded.id, userId: loaded.user.id };
		else {
			event.locals.user = loaded.user;
			event.locals.session = { id: loaded.id };
		}
	}
	const theme = event.locals.user?.theme;
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme ? `data-theme="${theme}"` : '')
	});
};

const guard: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	const { user, pending } = event.locals;

	if (pathname === '/healthz' || pathname === '/logout') return resolve(event);

	if (pathname === '/login/totp') {
		if (!pending) redirect(303, '/login');
		return resolve(event);
	}

	const isPublic =
		PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
	if (isPublic) {
		if (user && pathname === '/login') redirect(303, '/');
		return resolve(event);
	}

	if (!user) redirect(303, '/login');

	const needsTotpSetup = !user.totpExempt && !user.totpEnabled;
	if (needsTotpSetup && pathname !== '/setup-2fa' && pathname !== '/logout') {
		redirect(303, '/setup-2fa');
	}
	if (pathname.startsWith('/admin') && user.role !== 'admin') error(403, 'Accès refusé');

	return resolve(event);
};

const headers: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	for (const [name, value] of Object.entries(securityHeaders(secureCookies))) {
		response.headers.set(name, value);
	}
	if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'no-store');
	return response;
};

export const handle: Handle = sequence(headers, authenticate, guard);
