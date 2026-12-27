/** Shared expenses: split an amount between members and compute who owes whom. Integer cents only. */

export type Weight = { userId: string; percent: number };

/** Equal whole percentages for `ids`, summing to 100 (the first ones take the remainder). */
export function equalPercents(ids: string[]): Weight[] {
	const base = Math.floor(100 / ids.length);
	const extra = 100 - base * ids.length;
	return ids.map((userId, i) => ({ userId, percent: base + (i < extra ? 1 : 0) }));
}

/** True when the percentages are whole numbers in 0..100 and sum to exactly 100. */
export function validPercents(percents: number[]): boolean {
	return (
		percents.length > 0 &&
		percents.every((p) => Number.isInteger(p) && p >= 0 && p <= 100) &&
		percents.reduce((a, b) => a + b, 0) === 100
	);
}

/**
 * Splits `amount` according to `weights` without losing a cent: everyone gets the rounded-down
 * share, then the leftover cents go to the largest fractional parts (ties: earlier in the list).
 */
export function splitAmount(
	amount: number,
	weights: Weight[]
): { userId: string; amount: number }[] {
	const exact = weights.map((w) => (amount * w.percent) / 100);
	const parts = exact.map((x) => Math.floor(x));
	let left = amount - parts.reduce((a, b) => a + b, 0);
	const order = exact
		.map((x, i) => ({ i, frac: x - Math.floor(x) }))
		.sort((a, b) => b.frac - a.frac || a.i - b.i);
	for (const { i } of order) {
		if (left <= 0) break;
		parts[i] += 1;
		left -= 1;
	}
	return weights.map((w, i) => ({ userId: w.userId, amount: parts[i] }));
}

/** What `debtor` bears of an expense paid by `payer`. */
export type ShareRow = { payerId: string; debtorId: string; amount: number };
/** `fromId` paid `toId` back. */
export type SettlementRow = { fromId: string; toId: string; amount: number };

/**
 * Net position of `me` with each other member, in cents: positive = they owe me, negative = I owe
 * them. Pairs that are even are left out. Sorted by the size of the amount, largest first.
 */
export function netDebts(
	me: string,
	shares: ShareRow[],
	settlements: SettlementRow[]
): { userId: string; amount: number }[] {
	const net = new Map<string, number>();
	const add = (id: string, cents: number) => net.set(id, (net.get(id) ?? 0) + cents);
	for (const s of shares) {
		if (s.payerId === s.debtorId) continue;
		if (s.payerId === me) add(s.debtorId, s.amount);
		else if (s.debtorId === me) add(s.payerId, -s.amount);
	}
	for (const s of settlements) {
		// Paying back moves the payer's position towards zero: what I owe shrinks when I pay,
		// what they owe me shrinks when they pay.
		if (s.fromId === me) add(s.toId, s.amount);
		else if (s.toId === me) add(s.fromId, -s.amount);
	}
	return [...net]
		.filter(([, amount]) => amount !== 0)
		.map(([userId, amount]) => ({ userId, amount }))
		.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.userId.localeCompare(b.userId));
}
