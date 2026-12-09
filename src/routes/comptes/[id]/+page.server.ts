import { error, fail, redirect } from '@sveltejs/kit';
import {
	getAccount,
	listShareableUsers,
	setArchived,
	updateAccount
} from '#lib/server/accounts/service.js';
import { accountInput, firstIssue, formToObject } from '#lib/server/accounts/validation.js';

export const load = async ({ locals, params }) => {
	const account = await getAccount(locals.user!.id, params.id);
	if (!account) error(404, 'Compte introuvable');
	const users = account.isOwner ? await listShareableUsers(locals.user!.id) : [];
	return { account, users };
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
	}
};
