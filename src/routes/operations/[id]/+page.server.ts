import { error, fail, redirect } from '@sveltejs/kit';
import { isSplit } from '#lib/server/accounts/shares.js';
import { formatInput } from '#lib/format.js';
import {
	deleteTransaction,
	getTransaction,
	SETTLEMENT_FIXED,
	listAccounts,
	listTags,
	NOT_EDITABLE,
	updateTransaction
} from '#lib/server/accounts/service.js';
import { firstIssue, formToObject, transactionInput } from '#lib/server/accounts/validation.js';
import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals, params }) => {
	const userId = locals.user!.id;
	const t = await getTransaction(userId, params.id);
	if (!t) error(404, 'Opération introuvable');
	const accounts = await listAccounts(userId, { archived: true });
	if (t.kind === 'settlement') {
		// Read-only, but its author may delete it.
		return {
			readOnly: {
				kind: 'settlement' as const,
				amount: t.amount,
				occurredOn: t.occurredOn,
				note: t.note,
				from: accounts.find((a) => a.id === t.accountId)?.name ?? 'Autre compte',
				to: t.counterpartyName ?? 'Membre',
				reason: SETTLEMENT_FIXED,
				deletable: t.editable
			}
		};
	}
	if (!t.editable) {
		// Only a transfer can be read-only. The account the user does not belong to is not sent.
		const name = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? 'Autre compte';
		return {
			readOnly: {
				kind: 'transfer' as const,
				amount: t.amount,
				occurredOn: t.occurredOn,
				note: t.note,
				from: name(t.accountId),
				to: name(t.toAccountId),
				reason: NOT_EDITABLE,
				deletable: false
			}
		};
	}
	const all = await listCategories(userId, { archived: true });
	const current = all.find((c) => c.id === t.categoryId);
	// A category private to another member is never sent to the page, not even its id.
	const categoryId = t.categoryId ? (current ? current.id : 'keep') : '';
	return {
		readOnly: null,
		tagSuggestions: await listTags(userId),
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
			tags: t.tags,
			split: t.kind === 'expense' && !(await isSplit(t.id)) ? 'solo' : 'shared',
			amountText: formatInput(t.amount)
		},
		accounts: accounts
			.filter((a) => !a.archived)
			.map((a) => ({ id: a.id, name: a.name, memberCount: a.members.length }))
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const parsed = transactionInput.safeParse(formToObject(await request.formData(), ['tags']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await updateTransaction(locals.user!.id, params.id, parsed.data);
		if (!result.ok) return fail(result.error === NOT_EDITABLE ? 403 : 400, { error: result.error });
		redirect(303, `/?compte=${parsed.data.accountId}`);
	},

	delete: async ({ locals, params }) => {
		const result = await deleteTransaction(locals.user!.id, params.id);
		if (!result.ok) return fail(result.error === NOT_EDITABLE ? 403 : 404, { error: result.error });
		redirect(303, '/');
	}
};
