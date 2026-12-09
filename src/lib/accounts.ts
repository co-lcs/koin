export const ACCOUNT_TYPE_OPTIONS = [
	{ value: 'checking', label: 'Compte courant', icon: 'i-card' },
	{ value: 'savings', label: 'Livret', icon: 'i-book' },
	{ value: 'cash', label: 'Espèces', icon: 'i-cash' },
	{ value: 'card', label: 'Carte', icon: 'i-card2' },
	{ value: 'investment', label: 'Investissement', icon: 'i-trend' }
] as const;

export type AccountTypeValue = (typeof ACCOUNT_TYPE_OPTIONS)[number]['value'];

export const KIND_OPTIONS = [
	{ value: 'expense', label: 'Dépense' },
	{ value: 'income', label: 'Revenu' },
	{ value: 'transfer', label: 'Virement' }
] as const;

export type KindValue = (typeof KIND_OPTIONS)[number]['value'];

export function accountIcon(type: string, shared: boolean): string {
	if (shared) return 'i-joint';
	return ACCOUNT_TYPE_OPTIONS.find((o) => o.value === type)?.icon ?? 'i-card';
}

export function accountTypeLabel(type: string): string {
	return ACCOUNT_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

/**
 * Parses what a person types ("12", "12,5", "1 234,56", "−3.40") into integer cents.
 * Returns null when the text is not an amount with at most two decimals.
 */
export function parseCents(input: string): number | null {
	const text = input.replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-');
	const m = /^(-)?(\d{1,10})(?:[.,](\d{1,2}))?$/.exec(text);
	if (!m) return null;
	const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0') || 0);
	return m[1] ? -cents : cents;
}

type Movement = { kind: KindValue; amount: number; accountId: string; toAccountId: string | null };

/** Effect of a transaction on the balance of `accountId`, in signed cents (0 if unrelated). */
export function effectOn(t: Movement, accountId: string): number {
	if (t.accountId === accountId) return t.kind === 'income' ? t.amount : -t.amount;
	if (t.toAccountId === accountId) return t.amount;
	return 0;
}
