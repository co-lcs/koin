import { fail, redirect } from '@sveltejs/kit';
import { todayParis } from '#lib/dates.js';
import { createTransaction, listAccounts, listTags } from '#lib/server/accounts/service.js';
import { firstIssue, formToObject, transactionInput } from '#lib/server/accounts/validation.js';
import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals, url }) => {
	const accounts = await listAccounts(locals.user!.id);
	const wanted = url.searchParams.get('compte');
	return {
		accounts: accounts.map((a) => ({
			id: a.id,
			name: a.name,
			memberIds: a.members.map((m) => m.id)
		})),
		categories: (await listCategories(locals.user!.id)).map((c) => ({
			id: c.id,
			kind: c.kind,
			label: c.label,
			memberIds: c.memberIds
		})),
		defaultAccountId: accounts.find((a) => a.id === wanted)?.id ?? accounts[0]?.id ?? '',
		tagSuggestions: await listTags(locals.user!.id),
		today: todayParis()
	};
};

export const actions = {
	default: async ({ request, locals }) => {
		const parsed = transactionInput.safeParse(formToObject(await request.formData(), ['tags']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await createTransaction(locals.user!.id, parsed.data);
		if (!result.ok) return fail(400, { error: result.error });
		redirect(303, `/?compte=${parsed.data.accountId}`);
	}
};
