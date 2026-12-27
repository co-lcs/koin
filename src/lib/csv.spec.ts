import { describe, expect, it } from 'vitest';
import { BOM, csvAmount, csvCell, raw, toCsv } from './csv.js';

describe('csvAmount', () => {
	it('uses a comma and two decimals, with no thousands separator', () => {
		expect(csvAmount(1250)).toBe('12,50');
		expect(csvAmount(5)).toBe('0,05');
		expect(csvAmount(-1250)).toBe('-12,50');
		expect(csvAmount(123456789)).toBe('1234567,89');
		expect(csvAmount(0)).toBe('0,00');
	});
});

describe('csvCell', () => {
	it('leaves plain text alone and writes null as nothing', () => {
		expect(csvCell('Courses')).toBe('Courses');
		expect(csvCell(null)).toBe('');
	});
	it('quotes what contains the separator, a quote or a line break', () => {
		expect(csvCell('a;b')).toBe('"a;b"');
		expect(csvCell('il dit "oui"')).toBe('"il dit ""oui"""');
		expect(csvCell('une\nautre')).toBe('"une\nautre"');
	});
	it('does not quote a comma, which is not the separator', () => {
		expect(csvCell('pain, lait')).toBe('pain, lait');
	});
	it('defuses formulas typed by users', () => {
		expect(csvCell('=1+1')).toBe("'=1+1");
		expect(csvCell('+33 6')).toBe("'+33 6");
		expect(csvCell('-2')).toBe("'-2");
		expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
		expect(csvCell('\t=cmd')).toBe("'\t=cmd");
		expect(csvCell('=HYPERLINK("x";"y")')).toBe(`"'=HYPERLINK(""x"";""y"")"`);
	});
	it('does not touch what the code formats itself', () => {
		expect(csvCell(raw('-12,50'))).toBe('-12,50');
	});
	it('only guards the start of a cell', () => {
		expect(csvCell('a=b')).toBe('a=b');
		expect(csvCell('10-5')).toBe('10-5');
	});
});

describe('toCsv', () => {
	it('starts with a byte-order mark and ends every line with CRLF', () => {
		const out = toCsv(
			['Date', 'Note'],
			[
				['2026-12-01', 'Café'],
				['2026-12-02', null]
			]
		);
		expect(out.startsWith(BOM)).toBe(true);
		expect(out.slice(1)).toBe('Date;Note\r\n2026-12-01;Café\r\n2026-12-02;\r\n');
	});
	it('is just the header when there are no rows', () => {
		expect(toCsv(['A'], [])).toBe(`${BOM}A\r\n`);
	});
});
