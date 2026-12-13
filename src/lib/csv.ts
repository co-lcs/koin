/** CSV for French spreadsheets: `;` separator, `,` decimals, CRLF, UTF-8 with a byte order mark. */

/** Cents as « -12,50 » (plain, so a spreadsheet reads it as a number). */
export function centsToCsv(cents: number): string {
	const abs = Math.abs(cents);
	return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * One text cell. Quoted when needed; a value that a spreadsheet would run as a formula
 * (starting with = + - @ or a control character) gets a leading apostrophe.
 */
export function csvText(value: string): string {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Cells are text (escaped) or `{ raw }` for values already safe, such as amounts. */
export type CsvCell = string | { raw: string };

const BOM = String.fromCharCode(0xfeff);

export function toCsv(header: string[], rows: CsvCell[][]): string {
	const line = (cells: CsvCell[]) =>
		cells.map((c) => (typeof c === 'string' ? csvText(c) : c.raw)).join(';');
	return `${BOM}${[header, ...rows].map(line).join('\r\n')}\r\n`;
}
