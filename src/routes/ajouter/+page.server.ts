import { fail, redirect } from '@sveltejs/kit';
import { todayParis } from '#lib/dates.js';
import { createRecurrence, generateDue } from '#lib/server/accounts/recurrences.js';
import { createTransaction, listAccounts, listTags } from '#lib/server/accounts/service.js';
import {
	firstIssue,
	formToObject,
	parseSplit,
	scheduleInput,
	transactionInput
} from '#lib/server/accounts/validation.js';
import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals, url }) => {
	const accounts = await listAccounts(locals.user!.id);
	const wanted = url.searchParams.get('compte');
	return {
		accounts: accounts.map((a) => ({
			id: a.id,
			name: a.name,
			memberIds: a.members.map((m) => m.id),
			members: a.members.map((m) => ({ id: m.id, name: m.displayName }))
		})),
		categories: (await listCategories(locals.user!.id)).map((c) => ({
			id: c.id,
			kind: c.kind,
			label: c.label,
			memberIds: c.memberIds
		})),
		defaultAccountId: accounts.find((a) => a.id === wanted)?.id ?? accounts[0]?.id ?? '',
		tagSuggestions: await listTags(locals.user!.id),
		me: locals.user!.id,
		today: todayParis()
	};
};

export const actions = {
	default: async ({ request, locals }) => {
		const fields = formToObject(await request.formData(), ['tags', 'with']);
		const parsed = transactionInput.safeParse(fields);
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const split = parseSplit(fields, parsed.data.amount);
		if ('error' in split) return fail(400, { error: split.error });
		const schedule = scheduleInput.safeParse(fields);
		if (!schedule.success) return fail(400, { error: firstIssue(schedule.error) });
		const userId = locals.user!.id;
		const { repeat } = schedule.data;

		// A repeated operation dated in the future is only scheduled: nothing has happened yet.
		const later = !!repeat && parsed.data.occurredOn > todayParis();
		if (!later) {
			const result = await createTransaction(userId, parsed.data, split.split);
			if (!result.ok) return fail(400, { error: result.error });
		}
		if (repeat) {
			const result = await createRecurrence(userId, parsed.data, { ...schedule.data, repeat });
			if (!result.ok) return fail(400, { error: result.error });
			await generateDue();
		}
		redirect(303, later ? '/recurrences' : `/?compte=${parsed.data.accountId}`);
	}
};
