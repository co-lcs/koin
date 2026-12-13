/** Pure helpers for expenses split between the members of an account. Amounts are integer cents. */

export type SplitMode = 'equal' | 'percent' | 'amounts';
export const SPLIT_MODES: readonly SplitMode[] = ['equal', 'percent', 'amounts'];

export type Share = { userId: string; amount: number };

/**
 * What each person owes. `entries` lists the participants; `value` is a percentage in hundredths
 * (3350 = 33,50 %) for `percent`, cents for `amounts`, and ignored for `equal`. Returns null when
 * the entries cannot produce a split that adds up exactly.
 */
export function computeShares(
	amount: number,
	mode: SplitMode,
	entries: { userId: string; value: number }[]
): Share[] | null {
	if (entries.length === 0 || new Set(entries.map((e) => e.userId)).size !== entries.length)
		return null;
	if (mode === 'amounts') {
		const sum = entries.reduce((n, e) => n + e.value, 0);
		return sum === amount && entries.every((e) => e.value >= 0)
			? entries.map((e) => ({ userId: e.userId, amount: e.value }))
			: null;
	}
	const weights =
		mode === 'equal' ? entries.map(() => 1) : entries.map((e) => (e.value >= 0 ? e.value : NaN));
	const total = weights.reduce((n, w) => n + w, 0);
	if (!Number.isFinite(total) || total <= 0) return null;
	if (mode === 'percent' && total !== 10000) return null;
	return apportion(amount, weights).map((a, i) => ({ userId: entries[i].userId, amount: a }));
}

/** Largest-remainder split: the parts add up to `amount` and follow the weights as closely as cents allow. */
function apportion(amount: number, weights: number[]): number[] {
	const total = weights.reduce((n, w) => n + w, 0);
	const parts = weights.map((w) => Math.floor((amount * w) / total));
	let left = amount - parts.reduce((n, p) => n + p, 0);
	const order = weights
		.map((w, i) => ({ i, rest: (amount * w) % total }))
		.sort((a, b) => b.rest - a.rest || a.i - b.i);
	for (const { i } of order) {
		if (left <= 0) break;
		parts[i] += 1;
		left -= 1;
	}
	return parts;
}

/** « 33,5 » → 3350. Null when it is not a percentage between 0 and 100. */
export function parsePercent(text: string): number | null {
	const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(text.trim().replace(/\s*%$/, ''));
	if (!m) return null;
	const v = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
	return v <= 10000 ? v : null;
}

export type Debt = { from: string; to: string; amount: number };

/**
 * Net position of each member: positive = is owed money. Built from what each one paid, what
 * they owe, and the settlements already made (`from` paid `to`).
 */
export function netBalances(
	paid: { userId: string; amount: number }[],
	owed: { userId: string; amount: number }[],
	settled: { from: string; to: string; amount: number }[]
): Map<string, number> {
	const net = new Map<string, number>();
	const add = (id: string, n: number) => net.set(id, (net.get(id) ?? 0) + n);
	for (const p of paid) add(p.userId, p.amount);
	for (const o of owed) add(o.userId, -o.amount);
	for (const s of settled) {
		add(s.from, s.amount);
		add(s.to, -s.amount);
	}
	return net;
}

/** Fewest payments that bring everyone to zero: the biggest debtor pays the biggest creditor. */
export function suggestSettlements(net: Map<string, number>): Debt[] {
	const debtors = [...net].filter(([, n]) => n < 0).map(([id, n]) => ({ id, n: -n }));
	const creditors = [...net].filter(([, n]) => n > 0).map(([id, n]) => ({ id, n }));
	const byAmount = (a: { n: number; id: string }, b: { n: number; id: string }) =>
		b.n - a.n || a.id.localeCompare(b.id);
	debtors.sort(byAmount);
	creditors.sort(byAmount);
	const out: Debt[] = [];
	while (debtors.length && creditors.length) {
		const d = debtors[0];
		const c = creditors[0];
		const amount = Math.min(d.n, c.n);
		out.push({ from: d.id, to: c.id, amount });
		d.n -= amount;
		c.n -= amount;
		if (d.n === 0) debtors.shift();
		if (c.n === 0) creditors.shift();
		debtors.sort(byAmount);
		creditors.sort(byAmount);
	}
	return out;
}
