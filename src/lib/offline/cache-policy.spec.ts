import { describe, expect, it } from 'vitest';
import { endsSession, isCacheable, isReadablePage, staticCacheName } from './cache-policy.js';

const url = (path: string) => new URL(path, 'https://koin.example');
/** A same-origin response as `fetch` returns it: its type is "basic" (a hand-made one is "default"). */
const ok = (init: ResponseInit = {}, type: ResponseType = 'basic') => {
	const response = new Response('x', { status: 200, ...init });
	Object.defineProperty(response, 'type', { value: type });
	return response;
};
const get = (path: string) => ({ method: 'GET', url: url(path).href });

describe('isReadablePage', () => {
	it('allows the few pages meant to be read offline, with or without a query', () => {
		for (const p of [
			'/',
			'/comptes',
			'/enveloppes',
			'/ajouter',
			'/?compte=abc',
			'/ajouter?compte=1'
		])
			expect(isReadablePage(url(p))).toBe(true);
	});
	it('allows the client-side navigation data of those pages', () => {
		for (const p of ['/__data.json', '/comptes/__data.json', '/ajouter/__data.json'])
			expect(isReadablePage(url(p))).toBe(true);
	});
	it('refuses everything holding more personal data than needed, or not meant offline', () => {
		for (const p of [
			'/export',
			'/export?du=2026-01-01&au=2026-12-31',
			'/admin/users',
			'/account',
			'/login',
			'/logout',
			'/operations/123',
			'/operations/123/__data.json',
			'/comptes/123',
			'/graphes',
			'/healthz',
			'/ajouter/extra'
		])
			expect(isReadablePage(url(p))).toBe(false);
	});
});

describe('isCacheable', () => {
	it('keeps a plain success of a readable page', () => {
		expect(isCacheable(get('/'), ok())).toBe(true);
	});
	it('does not keep errors, redirects or anything but GET', () => {
		expect(isCacheable(get('/'), ok({ status: 500 }))).toBe(false);
		expect(isCacheable(get('/'), ok({ status: 404 }))).toBe(false);
		expect(isCacheable({ method: 'POST', url: url('/ajouter').href }, ok())).toBe(false);
		const redirected = ok();
		Object.defineProperty(redirected, 'redirected', { value: true });
		expect(isCacheable(get('/'), redirected)).toBe(false);
	});
	it('does not keep a response that is not a same-origin one', () => {
		expect(isCacheable(get('/'), ok({}, 'opaque'))).toBe(false);
		expect(isCacheable(get('/'), ok({}, 'cors'))).toBe(false);
	});
	it('does not keep a page outside the list', () => {
		expect(isCacheable(get('/export'), ok())).toBe(false);
	});
});

describe('endsSession', () => {
	it('is true for a sign-in or sign-out, only when posted', () => {
		expect(endsSession({ method: 'POST', url: url('/login').href })).toBe(true);
		expect(endsSession({ method: 'POST', url: url('/logout').href })).toBe(true);
		expect(endsSession({ method: 'POST', url: url('/login/passkey/verify').href })).toBe(true);
		expect(endsSession({ method: 'POST', url: url('/login/passkey/options').href })).toBe(false);
		expect(endsSession(get('/login'))).toBe(false);
		expect(endsSession({ method: 'POST', url: url('/ajouter').href })).toBe(false);
	});
});

describe('staticCacheName', () => {
	it('is stable for the same files, whatever their order, and changes with them', () => {
		expect(staticCacheName(['a.js', 'b.js'])).toBe(staticCacheName(['b.js', 'a.js']));
		expect(staticCacheName(['a.js'])).not.toBe(staticCacheName(['a2.js']));
		expect(staticCacheName([])).toMatch(/^koin-static-/);
	});
});
