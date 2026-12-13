import { describe, expect, it } from 'vitest';
import { computeShares, netBalances, parsePercent, suggestSettlements } from './sharing.js';

const sum = (s: { amount: number }[] | null) => s!.reduce((n, x) => n + x.amount, 0);

describe('computeShares', () => {
	it('splits equally and gives the spare cents to the first people', () => {
		const s = computeShares(1000, 'equal', [
			{ userId: 'a', value: 0 },
			{ userId: 'b', value: 0 },
			{ userId: 'c', value: 0 }
		]);
		expect(s!.map((x) => x.amount)).toEqual([334, 333, 333]);
	});
	it('applies percentages and keeps the total exact', () => {
		const s = computeShares(1001, 'percent', [
			{ userId: 'a', value: 6000 },
			{ userId: 'b', value: 4000 }
		]);
		expect(sum(s)).toBe(1001);
		expect(s!.map((x) => x.amount)).toEqual([601, 400]);
	});
	it('rejects percentages that do not make 100', () => {
		expect(
			computeShares(1000, 'percent', [
				{ userId: 'a', value: 5000 },
				{ userId: 'b', value: 4000 }
			])
		).toBeNull();
	});
	it('accepts amounts only when they add up', () => {
		const e = [
			{ userId: 'a', value: 700 },
			{ userId: 'b', value: 300 }
		];
		expect(computeShares(1000, 'amounts', e)).not.toBeNull();
		expect(computeShares(900, 'amounts', e)).toBeNull();
	});
	it('rejects nobody and duplicates', () => {
		expect(computeShares(100, 'equal', [])).toBeNull();
		expect(
			computeShares(100, 'equal', [
				{ userId: 'a', value: 0 },
				{ userId: 'a', value: 0 }
			])
		).toBeNull();
	});
	it('lets the payer owe nothing', () => {
		const s = computeShares(500, 'equal', [{ userId: 'b', value: 0 }]);
		expect(s).toEqual([{ userId: 'b', amount: 500 }]);
	});
});

describe('parsePercent', () => {
	it('reads comma and dot decimals', () => {
		expect(parsePercent('33,5')).toBe(3350);
		expect(parsePercent('50 %')).toBe(5000);
		expect(parsePercent('100')).toBe(10000);
	});
	it('rejects the rest', () => {
		expect(parsePercent('101')).toBeNull();
		expect(parsePercent('-5')).toBeNull();
		expect(parsePercent('abc')).toBeNull();
	});
});

describe('balances', () => {
	it('is zero once the debt is paid back', () => {
		// A paid 100 for A and B; B then pays A 50.
		const net = netBalances(
			[{ userId: 'a', amount: 100 }],
			[
				{ userId: 'a', amount: 50 },
				{ userId: 'b', amount: 50 }
			],
			[{ from: 'b', to: 'a', amount: 50 }]
		);
		expect([...net.values()].every((n) => n === 0)).toBe(true);
	});
	it('suggests the fewest payments', () => {
		const net = new Map([
			['a', 300],
			['b', -100],
			['c', -200]
		]);
		expect(suggestSettlements(net)).toEqual([
			{ from: 'c', to: 'a', amount: 200 },
			{ from: 'b', to: 'a', amount: 100 }
		]);
	});
	it('suggests nothing when everyone is even', () => {
		expect(suggestSettlements(new Map([['a', 0]]))).toEqual([]);
	});
});
