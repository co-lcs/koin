import { fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/auth/audit.js';
import { verifySecondFactor } from '#lib/server/auth/service.js';
import { createSession, deleteSession, setSessionCookie } from '#lib/server/auth/session.js';

export const actions = {
	default: async ({ request, locals, cookies }) => {
		const pending = locals.pending;
		if (!pending) redirect(303, '/login');
		const data = await request.formData();
		const code = String(data.get('code') ?? '');

		const result = await verifySecondFactor(pending.userId, code);
		if (!result.ok) {
			if (result.locked) {
				const minutes = Math.max(1, Math.ceil(result.retryAfterMs / 60_000));
				return fail(429, { error: `Trop de tentatives. Réessayez dans ${minutes} min.` });
			}
			return fail(400, { error: 'Code incorrect.' });
		}

		// New token on privilege change: the pending one is discarded.
		await deleteSession(pending.id);
		const { token, expiresAt } = await createSession(pending.userId, {
			pending: false,
			userAgent: null
		});
		setSessionCookie(cookies, token, expiresAt);
		await audit('login_success', pending.userId);
		redirect(303, '/');
	}
};
