import { fail, redirect } from '@sveltejs/kit';
import { createAccount, listShareableUsers } from '#lib/server/accounts/service.js';
import { accountFormToObject, accountInput, firstIssue } from '#lib/server/accounts/validation.js';

export const load = async ({ locals }) => ({ users: await listShareableUsers(locals.user!.id) });

export const actions = {
	create: async ({ request, locals }) => {
		const parsed = accountInput.safeParse(accountFormToObject(await request.formData()));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		const result = await createAccount(locals.user!.id, parsed.data);
		if (!result.ok) return fail(400, { error: result.error });
		redirect(303, '/comptes');
	}
};
