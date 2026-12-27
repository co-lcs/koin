import { describe, expect, it } from 'vitest';
import { equalPercents, netDebts, splitAmount, validPercents } from './shares.js';

describe('equalPercents', () => {
	it('sums to 100', () => {
		expect(equalPercents(['a', 'b']).map((w) => w.percent)).toEqual([50, 50]);
		expect(equalPercents(['a', 'b', 'c']).map((w) => w.percent)).toEqual([34, 33, 33]);
	});
});

describe('validPercents', () => {
	it('requires whole percents summing to 100', () => {
		expect(validPercents([60, 40])).toBe(true);
		expect(validPercents([60, 30])).toBe(false);
		expect(validPercents([50.5, 49.5])).toBe(false);
		expect(validPercents([110, -10])).toBe(false);
		expect(validPercents([])).toBe(false);
	});
});

describe('splitAmount', () => {
	const w = (...p: number[]) => p.map((percent, i) => ({ userId: `u${i}`, percent }));
	const total = (r: { amount: number }[]) => r.reduce((a, b) => a + b.amount, 0);

	it('splits evenly', () => {
		expect(splitAmount(1000, w(50, 50)).map((r) => r.amount)).toEqual([500, 500]);
	});
	it('keeps every cent: the odd cent goes to the first on a tie', () => {
		expect(splitAmount(1001, w(50, 50)).map((r) => r.amount)).toEqual([501, 500]);
		expect(total(splitAmount(1, w(34, 33, 33)))).toBe(1);
	});
	it('follows uneven percentages', () => {
		expect(splitAmount(1000, w(60, 40)).map((r) => r.amount)).toEqual([600, 400]);
		expect(splitAmount(999, w(70, 30)).map((r) => r.amount)).toEqual([699, 300]);
	});
	it('never loses cents', () => {
		for (const amount of [1, 7, 99, 1234, 99999])
			expect(total(splitAmount(amount, w(33, 33, 34)))).toBe(amount);
	});
	it('gives nothing to a member at 0 %', () => {
		expect(splitAmount(500, w(100, 0)).map((r) => r.amount)).toEqual([500, 0]);
	});
});

describe('netDebts', () => {
	it('is empty without anything shared', () => {
		expect(netDebts('me', [], [])).toEqual([]);
	});
	it('counts what others owe me and what I owe them', () => {
		const shares = [
			{ payerId: 'me', debtorId: 'b', amount: 500 },
			{ payerId: 'b', debtorId: 'me', amount: 200 },
			{ payerId: 'me', debtorId: 'c', amount: 100 }
		];
		expect(netDebts('me', shares, [])).toEqual([
			{ userId: 'b', amount: 300 },
			{ userId: 'c', amount: 100 }
		]);
	});
	it('ignores the payer’s own share and other people’s expenses', () => {
		const shares = [
			{ payerId: 'me', debtorId: 'me', amount: 500 },
			{ payerId: 'b', debtorId: 'c', amount: 900 }
		];
		expect(netDebts('me', shares, [])).toEqual([]);
	});
	it('reduces the debt with a settlement, in both directions', () => {
		const shares = [{ payerId: 'a', debtorId: 'me', amount: 1000 }];
		expect(netDebts('me', shares, [{ fromId: 'me', toId: 'a', amount: 400 }])).toEqual([
			{ userId: 'a', amount: -600 }
		]);
		const owed = [{ payerId: 'me', debtorId: 'b', amount: 1000 }];
		expect(netDebts('me', owed, [{ fromId: 'b', toId: 'me', amount: 1000 }])).toEqual([]);
	});
	it('can flip sign when over-reimbursed', () => {
		const owed = [{ payerId: 'me', debtorId: 'b', amount: 100 }];
		expect(netDebts('me', owed, [{ fromId: 'b', toId: 'me', amount: 150 }])).toEqual([
			{ userId: 'b', amount: -50 }
		]);
	});
});
