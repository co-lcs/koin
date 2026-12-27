import { describe, expect, it } from 'vitest';
import { buildCashflow, OTHER_KEY, parsePeriod, periodEndingAt, topSlices } from './reports.js';

const s = (key: string, amount: number, label = key) => ({ key, label, amount });

describe('periodEndingAt', () => {
	it('ends with the current month and is bounded by whole months', () => {
		const p = periodEndingAt('2026-12-27', 3);
		expect(p.months).toEqual(['2026-10', '2026-11', '2026-12']);
		expect(p.from).toBe('2026-10-01');
		expect(p.to).toBe('2027-01-01');
	});
	it('crosses a year boundary', () => {
		expect(periodEndingAt('2026-02-10', 4).months).toEqual([
			'2025-11',
			'2025-12',
			'2026-01',
			'2026-02'
		]);
	});
});

describe('parsePeriod', () => {
	it('accepts the known choices and falls back otherwise', () => {
		expect(parsePeriod('12')).toBe(12);
		expect(parsePeriod('7')).toBe(6);
		expect(parsePeriod(null)).toBe(6);
	});
});

describe('topSlices', () => {
	it('keeps the biggest and gathers the rest in "Autres"', () => {
		const out = topSlices([s('a', 10), s('b', 50), s('c', 30), s('d', 5), s('e', 1)], 2);
		expect(out.map((x) => [x.key, x.amount])).toEqual([
			['b', 50],
			['c', 30],
			[OTHER_KEY, 16]
		]);
	});
	it('adds up the same key, merges private categories and drops empty slices', () => {
		const out = topSlices([s('a', 10), s('a', 5), s(OTHER_KEY, 7), s('z', 0)], 5);
		expect(out.map((x) => [x.key, x.amount])).toEqual([
			['a', 15],
			[OTHER_KEY, 7]
		]);
	});
	it('has no "Autres" when everything fits', () => {
		expect(topSlices([s('a', 1), s('b', 2)], 5).map((x) => x.key)).toEqual(['b', 'a']);
	});
});

describe('buildCashflow', () => {
	const flow = (input: Parameters<typeof buildCashflow>[0]) => {
		const g = buildCashflow(input);
		const into = (i: number) =>
			g.links.filter((l) => l.target === i).reduce((a, l) => a + l.value, 0);
		const from = (i: number) =>
			g.links.filter((l) => l.source === i).reduce((a, l) => a + l.value, 0);
		return { g, into, from };
	};

	it('is empty without any activity', () => {
		expect(buildCashflow({ incomes: [], expenses: [], savings: 0 })).toEqual({
			nodes: [],
			links: []
		});
	});
	it('shows what is left when earning more than spending', () => {
		const { g, into, from } = flow({
			incomes: [s('salary', 2000)],
			expenses: [s('rent', 800), s('food', 300)],
			savings: 200
		});
		expect(g.nodes.map((n) => n.kind)).toEqual([
			'hub',
			'income',
			'expense',
			'expense',
			'savings',
			'rest'
		]);
		expect(into(0)).toBe(2000);
		expect(from(0)).toBe(2000);
		expect(g.links.find((l) => g.nodes[l.target].kind === 'rest')?.value).toBe(700);
	});
	it('shows a deficit as a source when spending more than earning', () => {
		const { g, into, from } = flow({
			incomes: [s('salary', 1000)],
			expenses: [s('rent', 1200)],
			savings: 0
		});
		expect(g.nodes.some((n) => n.kind === 'deficit')).toBe(true);
		expect(g.nodes.some((n) => n.kind === 'rest')).toBe(false);
		expect(into(0)).toBe(1200);
		expect(from(0)).toBe(1200);
	});
	it('balances exactly, with no rest and no deficit', () => {
		const { g } = flow({ incomes: [s('i', 500)], expenses: [s('e', 500)], savings: 0 });
		expect(g.nodes.map((n) => n.kind)).toEqual(['hub', 'income', 'expense']);
	});
	it('works with spending and no income at all', () => {
		const { into, from } = flow({ incomes: [], expenses: [s('e', 300)], savings: 50 });
		expect(into(0)).toBe(350);
		expect(from(0)).toBe(350);
	});
	it('ignores negative savings', () => {
		const { g } = flow({ incomes: [s('i', 100)], expenses: [], savings: -5 });
		expect(g.nodes.map((n) => n.kind)).toEqual(['hub', 'income', 'rest']);
	});
});
