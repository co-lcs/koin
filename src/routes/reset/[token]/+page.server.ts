import { fail, redirect } from '@sveltejs/kit';
import { consumeToken, peekToken } from '#lib/server/auth/service.js';

export const load = async ({ params }) => {
	const user = await peekToken(params.token, 'reset');
	return user ? { valid: true, name: user.displayName } : { valid: false };
};

export const actions = {
	default: async ({ request, params }) => {
		const data = await request.formData();
		const password = String(data.get('password') ?? '');
		if (password !== String(data.get('confirm') ?? ''))
			return fail(400, { error: 'Les deux mots de passe ne correspondent pas.' });

		const result = await consumeToken(params.token, 'reset', password);
		if (!result.ok) return fail(400, { error: result.error });
		redirect(303, '/login');
	}
};
