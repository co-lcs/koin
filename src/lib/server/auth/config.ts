import { AUTH_ENCRYPTION_KEY, ORIGIN, TRUSTED_PROXIES } from '$app/env/private';
import { parseKey } from './crypto.js';

export const origin = ORIGIN;
/** The Secure flag (and the __Host- prefix) only works over https. */
export const secureCookies = new URL(ORIGIN).protocol === 'https:';
export const SESSION_COOKIE = secureCookies ? '__Host-koin' : 'koin_session';
export const encryptionKey = parseKey(AUTH_ENCRYPTION_KEY);
export const trustedProxies = new Set(
	TRUSTED_PROXIES.split(',')
		.map((s) => s.trim())
		.filter(Boolean)
);
