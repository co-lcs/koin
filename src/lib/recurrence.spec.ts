import { describe, expect, it } from 'vitest';
import { frequencyLabel, nextFrom, occurrence } from './recurrence.js';

describe('occurrence', () => {
	const monthly = { startOn: '2027-01-31', unit: 'month', every: 1 } as const;
	it('clamps to the end of short months, then returns to the original day', () => {
		expect([0, 1, 2, 3].map((n) => occurrence(monthly, n))).toEqual([
			'2027-01-31',
			'2027-02-28',
			'2027-03-31',
			'2027-04-30'
		]);
	});
	it('handles several weeks, months across years and leap days', () => {
		expect(occurrence({ startOn: '2026-12-28', unit: 'week', every: 2 }, 1)).toBe('2027-01-11');
		expect(occurrence({ startOn: '2026-11-15', unit: 'month', every: 3 }, 1)).toBe('2027-02-15');
		const leap = { startOn: '2028-02-29', unit: 'year', every: 1 } as const;
		expect(occurrence(leap, 1)).toBe('2029-02-28');
		expect(occurrence(leap, 4)).toBe('2032-02-29');
	});
	it('skips to the first occurrence that is not in the past', () => {
		expect(nextFrom(monthly, 1, '2027-03-31')).toEqual({ index: 2, date: '2027-03-31' });
		expect(nextFrom(monthly, 1, '2027-04-01')).toEqual({ index: 3, date: '2027-04-30' });
	});
	it('names the frequency', () => {
		expect(frequencyLabel('month', 1)).toBe('Chaque mois');
		expect(frequencyLabel('week', 2)).toBe('Toutes les 2 semaines');
		expect(frequencyLabel('year', 2)).toBe('Tous les 2 ans');
	});
});
