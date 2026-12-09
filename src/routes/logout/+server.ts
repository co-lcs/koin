import { redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/auth/audit.js';
import { clearSessionCookie, deleteSession } from '#lib/server/auth/session.js';

export const POST = async ({ locals, cookies }) => {
	const id = locals.session?.id ?? locals.pending?.id;
	if (id) await deleteSession(id);
	if (locals.user) await audit('logout', locals.user.id);
	clearSessionCookie(cookies);
	redirect(303, '/login');
};
