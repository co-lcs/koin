import { fail, redirect } from '@sveltejs/kit';
import { listShareableUsers } from '#lib/server/accounts/service.js';
import { firstIssue, formToObject } from '#lib/server/accounts/validation.js';
import { createCategory } from '#lib/server/categories/service.js';
import { categoryInput } from '#lib/server/categories/validation.js';

export const load = async ({ locals }) => ({ users: await listShareableUsers(locals.user!.id) });

export const actions = {
	create: async ({ request, locals }) => {
		const parsed = categoryInput.safeParse(formToObject(await request.formData(), ['memberIds']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		await createCategory(locals.user!.id, parsed.data);
		redirect(303, '/categories');
	}
};
