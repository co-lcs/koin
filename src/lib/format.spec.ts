import { describe, expect, it } from 'vitest';
import { amountParts, formatAmount, formatEuros, formatInput } from './format.js';

describe('formatAmount', () => {
	it('formats with narrow spaces, comma and a no-break space before the euro sign', () => {
		expect(formatAmount(123456)).toBe('1 234,56 €');
		expect(formatAmount(0)).toBe('0,00 €');
		expect(formatAmount(5)).toBe('0,05 €');
		expect(formatAmount(100000000)).toBe('1 000 000,00 €');
	});
	it('uses the true minus sign for negatives', () => {
		expect(formatAmount(-250)).toBe('−2,50 €');
	});
	it('adds a plus sign only when asked', () => {
		expect(formatAmount(120450, { signed: true })).toBe('+1 204,50 €');
		expect(formatAmount(120450)).toBe('1 204,50 €');
		expect(formatAmount(0, { signed: true })).toBe('0,00 €');
	});
	it('rejects non-integer cents', () => {
		expect(() => formatAmount(1.5)).toThrow(RangeError);
	});
});

describe('amountParts', () => {
	it('separates integer part and decimals', () => {
		expect(amountParts(-123456)).toEqual({
			sign: '−',
			int: '1 234',
			dec: ',56 €'
		});
	});
});

describe('formatEuros', () => {
	it('rounds to whole euros', () => {
		expect(formatEuros(59850)).toBe('599 €');
		expect(formatEuros(-2400)).toBe('−24 €');
	});
});

describe('formatInput', () => {
	it('gives plain editable text that parseCents reads back', () => {
		expect(formatInput(123456)).toBe('1234,56');
		expect(formatInput(-250)).toBe('-2,50');
		expect(formatInput(0)).toBe('0,00');
	});
});
