import { describe, expect, it } from 'vitest';
import { envelopeState, overMonths, proposal, shiftMonth, type EnvelopeAmounts } from './budget.js';

const envelope = (id: string, extra: Partial<EnvelopeAmounts> = {}): EnvelopeAmounts => ({
	id,
	kind: 'expense',
	allocated: 0,
	spent: 0,
	previousOver: 0,
	...extra
});

describe('proposal', () => {
	const list = [
		envelope('food', { allocated: 40000, previousOver: 3000 }),
		envelope('fun', { allocated: 20000, previousOver: 8000 }),
		envelope('new'),
		envelope('save', { kind: 'savings', allocated: 10000 })
	];
	const total = (p: { add: number }[]) => p.reduce((sum, x) => sum + x.add, 0);

	it('covers the biggest overspending first, within what is left', () => {
		expect(proposal('overspent', list, 10000)).toEqual([
			{ id: 'fun', add: 8000 },
			{ id: 'food', add: 2000 }
		]);
		expect(total(proposal('overspent', list, 50000))).toBe(11000);
	});
	it('splits pro rata in steps of 5 €, to the cent, over planned expense envelopes only', () => {
		const p = proposal('prorata', list, 10001);
		expect(p).toEqual([
			{ id: 'food', add: 7001 },
			{ id: 'fun', add: 3000 }
		]);
	});
	it('puts everything in savings, and proposes nothing when there is nowhere or nothing', () => {
		expect(proposal('savings', list, 700)).toEqual([{ id: 'save', add: 700 }]);
		expect(proposal('savings', [envelope('a')], 700)).toEqual([]);
		expect(proposal('prorata', [envelope('a')], 700)).toEqual([]);
		expect(proposal('prorata', list, -100)).toEqual([]);
	});
});

describe('envelopeState and months', () => {
	it('tells under, spent and over apart', () => {
		expect(envelopeState(100, 40)).toBe('ok');
		expect(envelopeState(100, 100)).toBe('done');
		expect(envelopeState(0, 0)).toBe('ok');
		expect(envelopeState(100, 101)).toBe('over');
		expect(envelopeState(100, 101, 'savings')).toBe('done');
	});
	it('moves across years', () => {
		expect(shiftMonth('2026-12', 1)).toBe('2027-01');
		expect(shiftMonth('2027-01', -1)).toBe('2026-12');
	});
});

describe('overMonths', () => {
	it('counts closed months over plan, ignoring the one in progress and unplanned ones', () => {
		const rows = [
			{ planned: 100, spent: 150 },
			{ planned: 100, spent: 100 },
			{ planned: 0, spent: 80 },
			{ planned: 100, spent: 101 },
			{ planned: 100, spent: 999 }
		];
		expect(overMonths(rows)).toBe(2);
	});
});
