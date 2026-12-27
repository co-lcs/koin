/**
 * CSV written for a French spreadsheet: `;` separator, comma decimals, CRLF line ends and a UTF-8
 * byte-order mark so that accents open correctly.
 */

/** A value written as is, without the formula guard: only for what the code itself formats. */
export type RawCell = { raw: string };
export type Cell = string | RawCell | null;

export const BOM = '\uFEFF';
const CRLF = '\r\n';

export const raw = (value: string): RawCell => ({ raw: value });

/** Integer cents as a plain number a spreadsheet reads back: -1250 → "-12,50". */
export function csvAmount(cents: number): string {
	const sign = cents < 0 ? '-' : '';
	const abs = Math.abs(cents);
	return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * A spreadsheet runs any cell that starts with one of these as a formula. Notes and tags are typed
 * by users, so such a cell is made harmless with a leading apostrophe.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

function quote(text: string): string {
	return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function csvCell(cell: Cell): string {
	if (cell === null) return '';
	if (typeof cell !== 'string') return quote(cell.raw);
	return quote(FORMULA_START.test(cell) ? `'${cell}` : cell);
}

export function toCsv(header: string[], rows: Cell[][]): string {
	const lines = [header, ...rows].map((row) => row.map(csvCell).join(';'));
	return BOM + lines.join(CRLF) + CRLF;
}
