/** Pure budget logic, shared by the server (applies) and the page (previews). Amounts in cents. */

export type EnvelopeAmounts = {
	id: string;
	kind: 'expense' | 'savings';
	allocated: number;
	spent: number;
	/** How much last month went over what was planned for it. */
	previousOver: number;
};

export const ALLOCATION_METHODS = ['overspent', 'prorata', 'savings'] as const;
export type AllocationMethod = (typeof ALLOCATION_METHODS)[number];

export const METHOD_LABELS: Record<AllocationMethod, string> = {
	overspent: 'Combler les dépassements du mois dernier',
	prorata: 'Au prorata des enveloppes de dépense',
	savings: 'Tout dans l’épargne'
};

const STEP = 500;

/** What to add to each envelope to hand out `left`. Never hands out more than `left`. */
export function proposal(
	method: AllocationMethod,
	envelopes: readonly EnvelopeAmounts[],
	left: number
): { id: string; add: number }[] {
	if (left <= 0) return [];

	if (method === 'overspent') {
		let rest = left;
		return [...envelopes]
			.sort((a, b) => b.previousOver - a.previousOver)
			.map((e) => {
				const add = Math.min(Math.max(e.previousOver, 0), rest);
				rest -= add;
				return { id: e.id, add };
			})
			.filter((p) => p.add > 0);
	}

	const biggestFirst = (kind: EnvelopeAmounts['kind']) =>
		envelopes.filter((e) => e.kind === kind).sort((a, b) => b.allocated - a.allocated);

	if (method === 'savings') {
		const [target] = biggestFirst('savings');
		return target ? [{ id: target.id, add: left }] : [];
	}

	const targets = biggestFirst('expense').filter((e) => e.allocated > 0);
	const total = targets.reduce((sum, e) => sum + e.allocated, 0);
	const shares = targets.map((e) => ({
		id: e.id,
		add: Math.floor((left * e.allocated) / total / STEP) * STEP
	}));
	// What rounding left over goes to the biggest envelope.
	if (shares.length > 0) shares[0].add += left - shares.reduce((sum, p) => sum + p.add, 0);
	return shares.filter((p) => p.add > 0);
}

/** Putting more than planned into savings is not overspending: it is simply done. */
export function envelopeState(
	allocated: number,
	spent: number,
	kind: EnvelopeAmounts['kind'] = 'expense'
): 'ok' | 'done' | 'over' {
	if (spent > allocated) return kind === 'savings' ? 'done' : 'over';
	return spent === allocated && spent > 0 ? 'done' : 'ok';
}

/** Months are "YYYY-MM" strings, which compare in order. */
export function shiftMonth(month: string, by: number): string {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthLabel(month: string): string {
	const label = new Intl.DateTimeFormat('fr-FR', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(`${month}-01T00:00:00Z`));
	return label[0].toUpperCase() + label.slice(1);
}

/** Months over which an envelope is judged, and how many overruns make it a habit. */
export const OFTEN_OVER_MIN = 4;

/**
 * Whether an envelope overran its plan often: in at least `OFTEN_OVER_MIN` of the closed months
 * (the last row is the month in progress and does not count). A month without a plan is not an
 * overrun.
 */
export function overMonths(rows: readonly { planned: number; spent: number }[]): number {
	return rows.slice(0, -1).filter((r) => r.planned > 0 && r.spent > r.planned).length;
}
