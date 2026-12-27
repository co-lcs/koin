import { describe, expect, it } from 'vitest';
import { challengeExpired, cleanPasskeyName, rpIdFromOrigin } from './passkey.js';

describe('rpIdFromOrigin', () => {
	it('keeps the host name only', () => {
		expect(rpIdFromOrigin('https://koin.example.org')).toBe('koin.example.org');
		expect(rpIdFromOrigin('http://localhost:4300')).toBe('localhost');
	});
});

describe('cleanPasskeyName', () => {
	it('trims, collapses spaces and limits the length', () => {
		expect(cleanPasskeyName('  iPhone   de  Léa ')).toBe('iPhone de Léa');
		expect(cleanPasskeyName('x'.repeat(100))).toHaveLength(40);
	});
	it('falls back when empty', () => {
		expect(cleanPasskeyName('   ')).toBe('Appareil');
		expect(cleanPasskeyName('', 'Autre')).toBe('Autre');
	});
});

describe('challengeExpired', () => {
	it('expires exactly at the deadline', () => {
		const at = new Date(1_000);
		expect(challengeExpired(at, 999)).toBe(false);
		expect(challengeExpired(at, 1_000)).toBe(true);
	});
});
