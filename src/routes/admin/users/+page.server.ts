import { fail } from '@sveltejs/kit';
import { origin } from '#lib/server/auth/config.js';
import { listUsers, setDisabled, setTotpExempt } from '#lib/server/auth/admin.js';
import { createInvitation, createResetToken } from '#lib/server/auth/service.js';

export const load = async () => ({ users: await listUsers() });

const text = (data: FormData, key: string) => String(data.get(key) ?? '');

export const actions = {
	invite: async ({ request, locals }) => {
		const data = await request.formData();
		const result = await createInvitation({
			email: text(data, 'email'),
			name: text(data, 'name'),
			role: text(data, 'role') === 'admin' ? 'admin' : 'member',
			totpExempt: data.get('exempt') === 'on',
			createdBy: locals.user!.id
		});
		if (!result.ok) return fail(400, { error: result.error });
		return { link: `${origin}/invite/${result.token}`, linkFor: text(data, 'email') };
	},

	reset: async ({ request, locals }) => {
		const data = await request.formData();
		const token = await createResetToken(text(data, 'userId'), locals.user!.id);
		return { link: `${origin}/reset/${token}`, linkFor: text(data, 'email') };
	},

	disable: async ({ request, locals }) => {
		const data = await request.formData();
		const result = await setDisabled(
			locals.user!.id,
			text(data, 'userId'),
			data.get('disabled') === '1'
		);
		return result.ok ? {} : fail(400, { error: result.error });
	},

	exempt: async ({ request, locals }) => {
		const data = await request.formData();
		await setTotpExempt(locals.user!.id, text(data, 'userId'), data.get('exempt') === '1');
		return {};
	}
};
