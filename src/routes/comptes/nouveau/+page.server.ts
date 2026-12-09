import { fail, redirect } from '@sveltejs/kit';
import { createAccount, listShareableUsers } from '#lib/server/accounts/service.js';
import { accountInput, firstIssue, formToObject } from '#lib/server/accounts/validation.js';

export const load = async ({ locals }) => ({ users: await listShareableUsers(locals.user!.id) });

export const actions = {
	create: async ({ request, locals }) => {
		const parsed = accountInput.safeParse(formToObject(await request.formData(), ['memberIds']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		await createAccount(locals.user!.id, parsed.data);
		redirect(303, '/comptes');
	}
};
