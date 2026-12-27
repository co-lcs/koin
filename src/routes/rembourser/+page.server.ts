import { fail, redirect } from '@sveltejs/kit';
import { todayParis } from '#lib/dates.js';
import { formatInput } from '#lib/format.js';
import { createSettlement, listAccounts } from '#lib/server/accounts/service.js';
import { listDebts } from '#lib/server/accounts/shares.js';
import { firstIssue, formToObject, settlementInput } from '#lib/server/accounts/validation.js';

export const load = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const owed = (await listDebts(userId)).filter((d) => d.amount < 0);
	const wanted = url.searchParams.get('a');
	const chosen = owed.find((d) => d.userId === wanted) ?? owed[0] ?? null;
	return {
		people: owed.map((d) => ({ id: d.userId, name: d.displayName, owed: -d.amount })),
		defaultPersonId: chosen?.userId ?? '',
		defaultAmount: chosen ? formatInput(-chosen.amount) : '',
		accounts: (await listAccounts(userId)).map((a) => ({ id: a.id, name: a.name })),
		today: todayParis()
	};
};

export const actions = {
	default: async ({ request, locals }) => {
		const parsed = settlementInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await createSettlement(locals.user!.id, parsed.data);
		if (!result.ok) return fail(400, { error: result.error });
		redirect(303, `/?compte=${parsed.data.accountId}`);
	}
};
