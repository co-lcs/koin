const NBSP = ' ';
const NNBSP = ' ';
const MINUS = '−';

export type AmountParts = {
	/** '−', '+' or ''. */
	sign: string;
	/** Integer part with narrow no-break spaces between thousands, e.g. "1 234". */
	int: string;
	/** Decimal separator, cents and currency, e.g. ",56 €". */
	dec: string;
};

/**
 * Splits an amount in integer cents into display parts (the cents are styled separately).
 * Negative values use U+2212, never a hyphen. `signed` adds "+" to positive values.
 */
export function amountParts(cents: number, opts: { signed?: boolean } = {}): AmountParts {
	if (!Number.isSafeInteger(cents))
		throw new RangeError('Amount must be an integer number of cents');
	const abs = Math.abs(cents);
	const euros = Math.floor(abs / 100);
	const rest = abs % 100;
	const int = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
	const sign = cents < 0 ? MINUS : opts.signed && cents > 0 ? '+' : '';
	return { sign, int, dec: `,${String(rest).padStart(2, '0')}${NBSP}€` };
}

/** Plain-text form, for labels read by assistive technology: "−1 234,56 €". */
export function formatAmount(cents: number, opts: { signed?: boolean } = {}): string {
	const { sign, int, dec } = amountParts(cents, opts);
	return `${sign}${int}${dec}`;
}

/** Whole euros without cents, for short summaries: "1 234 €". */
export function formatEuros(cents: number): string {
	const { sign, int } = amountParts(Math.round(cents / 100) * 100);
	return `${sign}${int}${NBSP}€`;
}

/** Editable text for an amount field: "-1234,5" style without spaces or currency ("12,50"). */
export function formatInput(cents: number): string {
	const { sign, int, dec } = amountParts(cents);
	return `${sign === MINUS ? '-' : ''}${int.replace(/\u202f/g, '')}${dec.replace(/\u00a0€$/, '')}`;
}
