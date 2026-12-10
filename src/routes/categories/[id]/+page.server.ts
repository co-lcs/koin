import { error, fail, redirect } from '@sveltejs/kit';
import { listShareableUsers } from '#lib/server/accounts/service.js';
import { firstIssue, formToObject } from '#lib/server/accounts/validation.js';
import {
	createSubcategory,
	getCategory,
	listCategories,
	setCategoryArchived,
	updateCategory
} from '#lib/server/categories/service.js';
import { categoryUpdate, subcategoryInput } from '#lib/server/categories/validation.js';

export const load = async ({ locals, params }) => {
	const userId = locals.user!.id;
	const category = await getCategory(userId, params.id);
	if (!category) error(404, 'Catégorie introuvable');
	const all = await listCategories(userId);
	return {
		category,
		children: all.filter((c) => c.parentId === category.id),
		users: category.isOwner && !category.parentId ? await listShareableUsers(userId) : []
	};
};

export const actions = {
	update: async ({ request, locals, params }) => {
		const parsed = categoryUpdate.safeParse(formToObject(await request.formData(), ['memberIds']));
		if (!parsed.success) return fail(400, { error: firstIssue(parsed.error) });
		if (!(await updateCategory(locals.user!.id, params.id, parsed.data)))
			return fail(403, { error: 'Seul le propriétaire peut modifier cette catégorie.' });
		redirect(303, '/categories');
	},

	add: async ({ request, locals, params }) => {
		const parsed = subcategoryInput.safeParse(formToObject(await request.formData()));
		if (!parsed.success) return fail(400, { addError: firstIssue(parsed.error) });
		if (!(await createSubcategory(locals.user!.id, params.id, parsed.data.name)))
			return fail(403, { addError: 'Impossible d’ajouter une sous-catégorie ici.' });
	},

	archive: async ({ request, locals, params }) => {
		const archived = String((await request.formData()).get('archived')) === '1';
		if (!(await setCategoryArchived(locals.user!.id, params.id, archived)))
			return fail(403, { error: 'Seul le propriétaire peut archiver cette catégorie.' });
		redirect(303, '/categories');
	}
};
