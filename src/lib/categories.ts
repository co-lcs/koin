export const CATEGORY_KIND_OPTIONS = [
	{ value: 'expense', label: 'Dépense' },
	{ value: 'income', label: 'Revenu' }
] as const;

/** "Courses" for a top-level category, "Courses › Marché" for a subcategory. */
export function categoryLabel(name: string, parentName: string | null): string {
	return parentName ? `${parentName} › ${name}` : name;
}
