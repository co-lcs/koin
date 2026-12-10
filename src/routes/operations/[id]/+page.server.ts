import { error, fail, redirect } from '@sveltejs/kit';
import { formatInput } from '#lib/format.js';
import {
	deleteTransaction,
	getTransaction,
	listAccounts,
	updateTransaction
} from '#lib/server/accounts/service.js';
import { firstIssue, formToObject, transactionInput } from '#lib/server/accounts/validation.js';
import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals, params }) => {
	const userId = locals.user!.id;
	const t = await getTransaction(userId, params.id);
	if (!t) error(404, 'Opération introuvable');
	const accounts = await listAccounts(userId);
	const all = await listCategories(userId, { archived: true });
	const current = all.find((c) => c.id === t.categoryId);
	// A category private to another member is never sent to the page, not even its id.
	const categoryId = t.categoryId ? (current ? current.id : 'keep') : '';
	return {
		categories: all
			.filter((c) => !c.archived || c.id === t.categoryId)
			.map((c) => ({ id: c.id, kind: c.kind, label: c.label })),
		transaction: {
			categoryId,
			id: t.id,
			kind: t.kind,
			accountId: t.accountId,
			toAccountId: t.toAccountId,
			occurredOn: t.occurredOn,
			note: t.note ?? '',
			amountText: formatInput(t.amount)
		},
		accounts: accounts.map((a) => ({ id: a.id, name: a.name }))
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const parsed = transactionInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await updateTransaction(locals.user!.id, params.id, parsed.data);
		if (!result.ok) return fail(400, { error: result.error });
		redirect(303, `/?compte=${parsed.data.accountId}`);
	},

	delete: async ({ locals, params }) => {
		if (!(await deleteTransaction(locals.user!.id, params.id)))
			return fail(404, { error: 'Opération introuvable.' });
		redirect(303, '/');
	}
};
