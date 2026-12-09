import { expect, it } from 'vitest';
import { todayParis } from './dates.js';

it('uses the Paris calendar day, not UTC', () => {
	expect(todayParis(new Date('2026-12-09T23:30:00Z'))).toBe('2026-12-10');
	expect(todayParis(new Date('2026-07-09T22:30:00Z'))).toBe('2026-07-10');
	expect(todayParis(new Date('2026-12-09T10:00:00Z'))).toBe('2026-12-09');
});
