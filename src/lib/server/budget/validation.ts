import { z } from 'zod';
import { parseCents } from '#lib/accounts.js';
import { ALLOCATION_METHODS } from '#lib/budget.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois invalide.');
const budget = z.string().min(1).max(1000);
const amount = z.string('Montant invalide.').transform((v, ctx) => {
	const cents = parseCents(v);
	if (cents === null || cents < 0)
		ctx.issues.push({ code: 'custom', message: 'Montant invalide.', input: v });
	return cents ?? 0;
});

export const monthParam = month;
export const allocationInput = z.object({ month, budget, categoryId: z.uuid(), amount });
export const incomeInput = z.object({ month, budget, amount });
export const distributeInput = z.object({
	month,
	budget,
	method: z.enum(ALLOCATION_METHODS, 'Méthode inconnue.')
});
