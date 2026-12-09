import { describe, expect, it } from 'vitest';
import { accountIcon, effectOn, parseCents } from './accounts.js';

describe('parseCents', () => {
	it.each([
		['12', 1200],
		['12,5', 1250],
		['12.50', 1250],
		['1 234,56', 123456],
		['0,05', 5],
		['−3,40', -340],
		['-3.4', -340],
		['12 €', 1200]
	])('parses %s', (input, expected) => expect(parseCents(input)).toBe(expected));

	it.each(['', 'abc', '1,234', '1,2,3', '12,', ',5', '1e5', '99999999999'])('rejects %j', (input) =>
		expect(parseCents(input)).toBeNull()
	);
});

describe('effectOn', () => {
	const base = { amount: 1000, accountId: 'a', toAccountId: null };
	it('signs by kind', () => {
		expect(effectOn({ ...base, kind: 'expense' }, 'a')).toBe(-1000);
		expect(effectOn({ ...base, kind: 'income' }, 'a')).toBe(1000);
	});
	it('moves money between the two accounts of a transfer', () => {
		const t = { ...base, kind: 'transfer' as const, toAccountId: 'b' };
		expect(effectOn(t, 'a')).toBe(-1000);
		expect(effectOn(t, 'b')).toBe(1000);
		expect(effectOn(t, 'c')).toBe(0);
	});
});

describe('accountIcon', () => {
	it('shows the shared icon for shared accounts', () => {
		expect(accountIcon('checking', true)).toBe('i-joint');
		expect(accountIcon('savings', false)).toBe('i-book');
	});
});
