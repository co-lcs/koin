export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

/**
 * Turns typed text into tags: split on commas, lowercase, without "#" or extra spaces, no
 * duplicates. "Vacances" and "#vacances " are the same tag.
 */
export function parseTags(values: readonly string[]): string[] {
	const tags = values
		.flatMap((v) => v.split(','))
		.map((v) =>
			v
				.normalize('NFC')
				.replace(/\s+/g, ' ')
				.replace(/^[\s#]+/, '')
				.trim()
				.toLocaleLowerCase('fr')
		)
		.filter(Boolean);
	return [...new Set(tags)];
}
