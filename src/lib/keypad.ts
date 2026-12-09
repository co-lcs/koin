export const MAX_INT_DIGITS = 9;

/** Applies a key of the numeric pad ("0"-"9", ",", "back") to the amount being typed. */
export function pressKey(value: string, key: string): string {
	if (key === 'back') return value.slice(0, -1);
	const [int, dec] = value.split(',');
	if (key === ',') return value.includes(',') ? value : `${value || '0'},`;
	if (!/^\d$/.test(key)) return value;
	if (dec !== undefined) return dec.length >= 2 ? value : value + key;
	if (int === '0' || int === '') return key === '0' && int === '0' ? value : key;
	return int.length >= MAX_INT_DIGITS ? value : value + key;
}
