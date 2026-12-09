import { listAccounts } from '#lib/server/accounts/service.js';

export const load = async ({ locals }) => {
	const all = await listAccounts(locals.user!.id, { archived: true });
	return { active: all.filter((a) => !a.archived), archived: all.filter((a) => a.archived) };
};
