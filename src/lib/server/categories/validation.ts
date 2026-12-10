import { z } from 'zod';
import { CATEGORY_KINDS } from '../db/schema.js';

const name = z
	.string('Donne un nom à la catégorie.')
	.trim()
	.min(1, 'Donne un nom à la catégorie.')
	.max(40, 'Nom trop long (40 max).');

/** Other members than the owner (who is always a member). */
const memberIds = z.array(z.uuid()).max(20);

export const categoryInput = z.object({
	name,
	kind: z.enum(CATEGORY_KINDS, 'Type de catégorie inconnu.'),
	memberIds
});
export type CategoryInput = z.infer<typeof categoryInput>;

export const categoryUpdate = z.object({ name, memberIds });
export type CategoryUpdate = z.infer<typeof categoryUpdate>;

export const subcategoryInput = z.object({ name });
