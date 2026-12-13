import { error, fail, redirect } from '@sveltejs/kit';
import {
	getAccount,
	listShareableUsers,
	setArchived,
	updateAccount
} from '#lib/server/accounts/service.js';
import {
	accountInput,
	firstIssue,
	formToObject,
	settlementInput
} from '#lib/server/accounts/validation.js';
import { createSettlement, deleteSettlement, sharedAccount } from '#lib/server/sharing/service.js';
import { todayParis } from '#lib/dates.js';

export const load = async ({ locals, params }) => {
	const account = await getAccount(locals.user!.id, params.id);
	if (!account) error(404, 'Compte introuvable');
	const users = account.isOwner ? await listShareableUsers(locals.user!.id) : [];
	return {
		account,
		users,
		sharing: await sharedAccount(locals.user!.id, params.id),
		today: todayParis()
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const parsed = accountInput.safeParse(formToObject(await request.formData(), ['memberIds']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		if (!(await updateAccount(locals.user!.id, params.id, parsed.data)))
			return fail(403, { error: 'Seul le propriétaire peut modifier ce compte.' });
		redirect(303, '/comptes');
	},

	archive: async ({ request, locals, params }) => {
		const archived = String((await request.formData()).get('archived')) === '1';
		if (!(await setArchived(locals.user!.id, params.id, archived)))
			return fail(403, { error: 'Seul le propriétaire peut archiver ce compte.' });
		redirect(303, '/comptes');
	},

	settle: async ({ request, locals, params }) => {
		const parsed = settlementInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { settleError: firstIssue(parsed.error) });
		const result = await createSettlement(locals.user!.id, params.id, parsed.data);
		if (!result.ok) return fail(400, { settleError: result.error });
		return { settled: true };
	},

	unsettle: async ({ request, locals, params }) => {
		const id = String((await request.formData()).get('id') ?? '');
		if (!(await deleteSettlement(locals.user!.id, params.id, id)))
			return fail(404, { settleError: 'Remboursement introuvable.' });
		return { settled: true };
	}
};
