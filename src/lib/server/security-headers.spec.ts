import { describe, expect, it } from 'vitest';
import { securityHeaders } from './security-headers.js';

describe('securityHeaders', () => {
	it('always sets the baseline headers', () => {
		const h = securityHeaders(false);
		expect(h['X-Content-Type-Options']).toBe('nosniff');
		expect(h['X-Frame-Options']).toBe('DENY');
		expect(h['Referrer-Policy']).toBe('same-origin');
	});

	it('only sends HSTS over https', () => {
		expect(securityHeaders(false)['Strict-Transport-Security']).toBeUndefined();
		expect(securityHeaders(true)['Strict-Transport-Security']).toMatch(/max-age=31536000/);
	});
});
