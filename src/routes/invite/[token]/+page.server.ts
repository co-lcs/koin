import { fail, redirect } from '@sveltejs/kit';
import { consumeToken, peekToken } from '#lib/server/auth/service.js';
import { createSession, setSessionCookie } from '#lib/server/auth/session.js';

export const load = async ({ params }) => {
	const user = await peekToken(params.token, 'invite');
	return user ? { valid: true, name: user.displayName, email: user.email } : { valid: false };
};

export const actions = {
	default: async ({ request, params, cookies }) => {
		const data = await request.formData();
		const password = String(data.get('password') ?? '');
		if (password !== String(data.get('confirm') ?? ''))
			return fail(400, { error: 'Les deux mots de passe ne correspondent pas.' });

		const result = await consumeToken(params.token, 'invite', password);
		if (!result.ok) return fail(400, { error: result.error });

		const { token, expiresAt } = await createSession(result.user.id, {
			pending: false,
			userAgent: request.headers.get('user-agent')
		});
		setSessionCookie(cookies, token, expiresAt);
		// The route guard sends the user to the second-factor setup when it is required.
		redirect(303, '/');
	}
};
