/** Pure helpers behind the charts page: periods, grouping and the cash-flow (Sankey) graph. */
import { shiftMonth } from './budget.js';

export const PERIOD_OPTIONS = [
	{ value: '3', label: '3 mois' },
	{ value: '6', label: '6 mois' },
	{ value: '12', label: '12 mois' }
] as const;
export const DEFAULT_PERIOD = '6';

export type Period = {
	/** "YYYY-MM" of every month, oldest first, the last one being the current month. */
	months: string[];
	/** First day of the first month, inclusive. */
	from: string;
	/** First day of the month after the last one, exclusive. */
	to: string;
};

/** The `count` months ending with the month of `today` ("YYYY-MM-DD"). */
export function periodEndingAt(today: string, count: number): Period {
	const last = today.slice(0, 7);
	const months = Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1));
	return { months, from: `${months[0]}-01`, to: `${shiftMonth(last, 1)}-01` };
}

/** Reads the `periode` query parameter, falling back to the default for anything unknown. */
export function parsePeriod(value: string | null): number {
	return Number(PERIOD_OPTIONS.find((o) => o.value === value)?.value ?? DEFAULT_PERIOD);
}

export type Slice = { key: string; label: string; amount: number };

/** Key and label of the slice that gathers everything not shown on its own. */
export const OTHER_KEY = '_other';
export const OTHER_LABEL = 'Autres';

/**
 * Keeps the `max` biggest slices and gathers the rest, plus any slice already keyed `_other`, into
 * one "Autres" slice. Slices with the same key are added up, empty ones are dropped.
 */
export function topSlices(items: Slice[], max = 5): Slice[] {
	const byKey = new Map<string, Slice>();
	for (const item of items) {
		if (item.amount <= 0) continue;
		const known = byKey.get(item.key);
		if (known) known.amount += item.amount;
		else byKey.set(item.key, { ...item });
	}
	const other = byKey.get(OTHER_KEY);
	byKey.delete(OTHER_KEY);
	const sorted = [...byKey.values()].sort(
		(a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'fr')
	);
	const shown = sorted.slice(0, max);
	const rest = sorted.slice(max).reduce((sum, s) => sum + s.amount, 0) + (other?.amount ?? 0);
	return rest > 0 ? [...shown, { key: OTHER_KEY, label: OTHER_LABEL, amount: rest }] : shown;
}

export type FlowNode = {
	id: string;
	label: string;
	kind: 'income' | 'hub' | 'expense' | 'savings' | 'rest' | 'deficit';
};
export type FlowLink = { source: number; target: number; value: number };
export type Flow = { nodes: FlowNode[]; links: FlowLink[] };

/**
 * Where the money of the period came from and went: income sources → "Revenus" → spending groups,
 * savings and what is left. A shortfall (spent more than earned) enters as a "Déficit" source so
 * that what flows in always equals what flows out.
 */
export function buildCashflow(input: {
	incomes: Slice[];
	expenses: Slice[];
	savings: number;
}): Flow {
	const incomes = input.incomes.filter((s) => s.amount > 0);
	const expenses = input.expenses.filter((s) => s.amount > 0);
	const saved = Math.max(0, input.savings);
	const earned = incomes.reduce((sum, s) => sum + s.amount, 0);
	const out = expenses.reduce((sum, s) => sum + s.amount, 0) + saved;
	if (earned === 0 && out === 0) return { nodes: [], links: [] };

	const nodes: FlowNode[] = [];
	const links: FlowLink[] = [];
	const add = (node: FlowNode) => nodes.push(node) - 1;
	const hub = add({ id: 'hub', label: 'Revenus', kind: 'hub' });

	for (const s of incomes)
		links.push({
			source: add({ id: `in:${s.key}`, label: s.label, kind: 'income' }),
			target: hub,
			value: s.amount
		});
	if (out > earned)
		links.push({
			source: add({ id: 'deficit', label: 'Déficit', kind: 'deficit' }),
			target: hub,
			value: out - earned
		});
	for (const s of expenses)
		links.push({
			source: hub,
			target: add({ id: `out:${s.key}`, label: s.label, kind: 'expense' }),
			value: s.amount
		});
	if (saved > 0)
		links.push({
			source: hub,
			target: add({ id: 'savings', label: 'Épargne', kind: 'savings' }),
			value: saved
		});
	if (earned > out)
		links.push({
			source: hub,
			target: add({ id: 'rest', label: 'Reste', kind: 'rest' }),
			value: earned - out
		});
	return { nodes, links };
}
