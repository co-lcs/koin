import { fail, redirect } from '@sveltejs/kit';
import { firstIssue, formToObject } from '#lib/server/accounts/validation.js';
import {
	currentMonth,
	distribute,
	getBudget,
	setAllocation,
	setIncome
} from '#lib/server/budget/service.js';
import {
	allocationInput,
	distributeInput,
	incomeInput,
	monthParam
} from '#lib/server/budget/validation.js';

export const load = async ({ locals, url }) => {
	const wanted = monthParam.safeParse(url.searchParams.get('mois'));
	const month = wanted.success ? wanted.data : currentMonth();
	return getBudget(locals.user!.id, month, url.searchParams.get('budget'));
};

const back = (month: string, budget: string) =>
	`/enveloppes?mois=${month}&budget=${encodeURIComponent(budget)}`;
const REFUSED = 'Ce mois ou cette enveloppe ne peut pas être modifié.';

export const actions = {
	allocate: async ({ request, locals }) => {
		const parsed = allocationInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const { categoryId, month, budget, amount } = parsed.data;
		if (!(await setAllocation(locals.user!.id, categoryId, month, amount)))
			return fail(403, { error: REFUSED });
		redirect(303, back(month, budget));
	},

	income: async ({ request, locals }) => {
		const parsed = incomeInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const { month, budget, amount } = parsed.data;
		if (!(await setIncome(locals.user!.id, budget, month, amount)))
			return fail(403, { error: REFUSED });
		redirect(303, back(month, budget));
	},

	distribute: async ({ request, locals }) => {
		const parsed = distributeInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const { month, budget, method } = parsed.data;
		if (!(await distribute(locals.user!.id, budget, month, method)))
			return fail(403, { error: REFUSED });
		redirect(303, back(month, budget));
	}
};
