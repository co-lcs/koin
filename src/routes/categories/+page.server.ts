import { listCategories } from '#lib/server/categories/service.js';

export const load = async ({ locals }) => ({
	categories: await listCategories(locals.user!.id, { archived: true })
});
