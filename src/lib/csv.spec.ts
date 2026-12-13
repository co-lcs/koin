import { describe, expect, it } from 'vitest';
import { centsToCsv, csvText, toCsv } from './csv.js';

describe('csv', () => {
	it('writes amounts with a decimal comma', () => {
		expect(centsToCsv(1250)).toBe('12,50');
		expect(centsToCsv(-5)).toBe('-0,05');
		expect(centsToCsv(0)).toBe('0,00');
	});
	it('quotes separators, quotes and line breaks', () => {
		expect(csvText('a;b')).toBe('"a;b"');
		expect(csvText('dit "oui"')).toBe('"dit ""oui"""');
		expect(csvText('a\nb')).toBe('"a\nb"');
		expect(csvText('simple')).toBe('simple');
	});
	it('defuses formulas', () => {
		expect(csvText('=SUM(A1)')).toBe("'=SUM(A1)");
		expect(csvText('@cmd')).toBe("'@cmd");
		expect(csvText('-1+1')).toBe("'-1+1");
	});
	it('starts with a byte order mark and ends lines with CRLF', () => {
		expect(toCsv(['a', 'b'], [['x', { raw: '-1,00' }]])).toBe(
			String.fromCharCode(0xfeff) + 'a;b\r\nx;-1,00\r\n'
		);
	});
});
