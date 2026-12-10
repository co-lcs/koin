export const CATEGORY_KIND_OPTIONS = [
	{ value: 'expense', label: 'Dépense' },
	{ value: 'income', label: 'Revenu' },
	{ value: 'savings', label: 'Épargne' }
] as const;

export type CategoryKindValue = (typeof CATEGORY_KIND_OPTIONS)[number]['value'];

/** The kind of category an operation can carry: a transfer only fills a savings envelope. */
export function categoryKindFor(transactionKind: string): CategoryKindValue {
	return transactionKind === 'transfer' ? 'savings' : (transactionKind as CategoryKindValue);
}

/** "Courses" for a top-level category, "Courses › Marché" for a subcategory. */
export function categoryLabel(name: string, parentName: string | null): string {
	return parentName ? `${parentName} › ${name}` : name;
}
