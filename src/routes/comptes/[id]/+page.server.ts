import { error, fail, redirect } from '@sveltejs/kit';
import { listDebts } from '#lib/server/accounts/shares.js';
import {
	getAccount,
	listShareableUsers,
	NOT_OWNER,
	setArchived,
	updateAccount
} from '#lib/server/accounts/service.js';
import { accountFormToObject, accountInput, firstIssue } from '#lib/server/accounts/validation.js';

export const load = async ({ locals, params }) => {
	const account = await getAccount(locals.user!.id, params.id);
	if (!account) error(404, 'Compte introuvable');
	const users = account.isOwner ? await listShareableUsers(locals.user!.id) : [];
	return {
		account,
		users,
		debts: account.shared ? await listDebts(locals.user!.id) : []
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const parsed = accountInput.safeParse(accountFormToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await updateAccount(locals.user!.id, params.id, parsed.data);
		if (!result.ok) return fail(result.error === NOT_OWNER ? 403 : 400, { error: result.error });
		redirect(303, '/comptes');
	},

	archive: async ({ request, locals, params }) => {
		const archived = String((await request.formData()).get('archived')) === '1';
		if (!(await setArchived(locals.user!.id, params.id, archived)))
			return fail(403, { error: 'Seul le propriétaire peut archiver ce compte.' });
		redirect(303, '/comptes');
	}
};
