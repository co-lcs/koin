import { fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/auth/audit.js';
import { clientIp } from '#lib/server/auth/client-ip.js';
import { attemptLogin } from '#lib/server/auth/service.js';
import { createSession, deleteSession, setSessionCookie } from '#lib/server/auth/session.js';

export const actions = {
	default: async (event) => {
		const data = await event.request.formData();
		const email = String(data.get('email') ?? '');
		const password = String(data.get('password') ?? '');

		const result = await attemptLogin(email, password, clientIp(event));
		if (!result.ok) {
			if (result.locked) {
				const minutes = Math.max(1, Math.ceil(result.retryAfterMs / 60_000));
				return fail(429, { email, error: `Trop de tentatives. Réessayez dans ${minutes} min.` });
			}
			return fail(400, { email, error: 'Adresse email ou mot de passe incorrect.' });
		}

		if (event.locals.pending) await deleteSession(event.locals.pending.id);
		const secondFactor = result.user.totpEnabledAt !== null;
		const { token, expiresAt } = await createSession(result.user.id, {
			pending: secondFactor,
			userAgent: event.request.headers.get('user-agent')
		});
		setSessionCookie(event.cookies, token, expiresAt);
		if (secondFactor) redirect(303, '/login/totp');
		await audit('login_success', result.user.id);
		redirect(303, '/');
	}
};
