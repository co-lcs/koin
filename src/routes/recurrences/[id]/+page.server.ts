import { error, fail, redirect } from '@sveltejs/kit';
import { formatInput } from '#lib/format.js';
import {
	deleteRecurrence,
	getRecurrence,
	NOT_EDITABLE,
	updateRecurrence
} from '#lib/server/accounts/recurrences.js';
import { listAccounts, listTags } from '#lib/server/accounts/service.js';
import {
	firstIssue,
	formToObject,
	scheduleInput,
	transactionInput
} from '#lib/server/accounts/validation.js';
import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals, params }) => {
	const userId = locals.user!.id;
	const r = await getRecurrence(userId, params.id);
	if (!r) error(404, 'Récurrence introuvable');
	if (!r.editable) {
		// The account the user does not belong to is not sent.
		return {
			readOnly: {
				amount: r.amount,
				from: r.accountName,
				to: r.toAccountName,
				unit: r.unit,
				every: r.every,
				suspended: r.suspended,
				reason: NOT_EDITABLE
			}
		};
	}
	const accounts = await listAccounts(userId);
	const categories = await listCategories(userId, { archived: true });
	// A category private to another member is never sent to the page, not even its id.
	const categoryId = r.categoryId
		? categories.some((c) => c.id === r.categoryId)
			? r.categoryId
			: 'keep'
		: '';
	return {
		readOnly: null,
		suspended: r.suspended,
		accounts: accounts.map((a) => ({ id: a.id, name: a.name })),
		categories: categories
			.filter((c) => !c.archived || c.id === r.categoryId)
			.map((c) => ({ id: c.id, kind: c.kind, label: c.label })),
		tagSuggestions: await listTags(userId),
		recurrence: {
			kind: r.kind,
			accountId: r.accountId,
			toAccountId: r.toAccountId,
			categoryId,
			amountText: formatInput(r.amount),
			note: r.note ?? '',
			tags: r.tags,
			unit: r.unit,
			every: r.every,
			nextOn: r.nextOn,
			endOn: r.endOn ?? ''
		}
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const fields = formToObject(await request.formData(), ['tags']);
		const parsed = transactionInput.safeParse(fields);
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const schedule = scheduleInput.safeParse(fields);
		if (!schedule.success) return fail(400, { error: firstIssue(schedule.error) });
		const { repeat } = schedule.data;
		if (!repeat) return fail(400, { error: 'Choisis une fréquence.' });
		const result = await updateRecurrence(locals.user!.id, params.id, parsed.data, {
			...schedule.data,
			repeat
		});
		if (!result.ok) return fail(result.error === NOT_EDITABLE ? 403 : 400, { error: result.error });
		redirect(303, '/recurrences');
	},

	delete: async ({ locals, params }) => {
		const result = await deleteRecurrence(locals.user!.id, params.id);
		if (!result.ok) return fail(result.error === NOT_EDITABLE ? 403 : 404, { error: result.error });
		redirect(303, '/recurrences');
	}
};
