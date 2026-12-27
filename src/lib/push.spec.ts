import { describe, expect, it } from 'vitest';
import {
	deviceLabel,
	envelopeOverMessage,
	isAllowedEndpoint,
	parsePayload,
	recurrenceMessage,
	safeUrl,
	settlementMessage,
	sharedExpenseMessage
} from './push.js';

describe('isAllowedEndpoint', () => {
	it('accepts the push services of the browsers', () => {
		for (const url of [
			'https://fcm.googleapis.com/fcm/send/abc',
			'https://updates.push.services.mozilla.com/wpush/v2/abc',
			'https://web.push.apple.com/abc',
			'https://wns2-par02p.notify.windows.com/w/?token=abc'
		])
			expect(isAllowedEndpoint(url), url).toBe(true);
	});
	it('refuses anything else: the server must not call addresses chosen by a user', () => {
		for (const url of [
			'http://fcm.googleapis.com/x',
			'https://169.254.169.254/latest',
			'https://localhost/x',
			'https://fcm.googleapis.com.evil.example/x',
			'https://fcm.googleapis.com:8443/x',
			'https://user:pw@fcm.googleapis.com/x',
			'ftp://fcm.googleapis.com/x',
			'not a url',
			''
		])
			expect(isAllowedEndpoint(url), url).toBe(false);
	});
	it('allows configured extra hosts over https only (tests)', () => {
		expect(isAllowedEndpoint('https://localhost:4555/push', ['localhost'])).toBe(true);
		expect(isAllowedEndpoint('http://localhost:4555/push', ['localhost'])).toBe(false);
		expect(isAllowedEndpoint('http://other:4555/push', ['localhost'])).toBe(false);
	});
});

describe('safeUrl', () => {
	it('keeps paths of the application only', () => {
		expect(safeUrl('/enveloppes')).toBe('/enveloppes');
		for (const bad of ['https://evil.example', '//evil.example', '/\\evil', 'enveloppes', 42, null])
			expect(safeUrl(bad)).toBe('/');
	});
});

describe('parsePayload', () => {
	it('reads a well-formed payload', () => {
		expect(parsePayload(JSON.stringify({ title: 'T', body: 'B', url: '/x', tag: 'g' }))).toEqual({
			title: 'T',
			body: 'B',
			url: '/x',
			tag: 'g'
		});
	});
	it('falls back to a harmless notification on anything else', () => {
		for (const text of ['', 'plain text', '[]', 'null', '{"url":"https://evil.example"}']) {
			const p = parsePayload(text);
			expect(p.title).toBe('Koin');
			expect(p.url).toBe('/');
		}
	});
	it('limits lengths', () => {
		expect(parsePayload(JSON.stringify({ title: 'x'.repeat(500) })).title).toHaveLength(80);
	});
});

describe('messages', () => {
	it('say what happened, in French, with amounts', () => {
		const nbsp = (s: string) => s.replace(/\s/g, ' ');
		expect(nbsp(envelopeOverMessage('Courses', 41200, 40000).body)).toBe(
			'« Courses » : 412,00 € dépensés sur 400,00 € prévus.'
		);
		expect(nbsp(sharedExpenseMessage('Léa', 8400, 'Marché').body)).toBe(
			'Léa a ajouté une dépense de 84,00 € : Marché.'
		);
		expect(nbsp(sharedExpenseMessage('Léa', 8400, '  ').body)).toBe(
			'Léa a ajouté une dépense de 84,00 €.'
		);
		expect(nbsp(settlementMessage('Marc', 4000).body)).toBe('Marc t’a remboursé 40,00 €.');
		expect(nbsp(recurrenceMessage('Loyer', 65000, 'expense').body)).toBe('Loyer : −650,00 €.');
		expect(nbsp(recurrenceMessage('', 150000, 'income').body)).toBe(
			'Opération récurrente : 1 500,00 €.'
		);
	});
	it('open the page where the person can act', () => {
		expect(envelopeOverMessage('x', 1, 1).url).toBe('/enveloppes');
		expect(settlementMessage('x', 1).url).toBe('/rembourser');
	});
});

describe('deviceLabel', () => {
	it('names the browser and the system', () => {
		expect(
			deviceLabel('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')
		).toBe('Chrome · Linux');
		expect(
			deviceLabel(
				'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Safari/604.1'
			)
		).toBe('Safari · iPhone');
		expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64) Gecko/20100101 Firefox/121.0')).toBe(
			'Firefox · Windows'
		);
		expect(deviceLabel('')).toBe('Navigateur');
	});
});
