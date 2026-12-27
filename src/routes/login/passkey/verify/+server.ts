import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { audit } from '#lib/server/auth/audit.js';
import { clientIp } from '#lib/server/auth/client-ip.js';
import { finishLogin } from '#lib/server/auth/passkeys.js';
import { fromOurOrigin } from '#lib/server/auth/same-origin.js';
import { createSession, deleteSession, setSessionCookie } from '#lib/server/auth/session.js';

const body = z.object({
	challengeId: z.string().max(64),
	// The library checks the content; here only the shape it relies on.
	response: z.object({ id: z.string().max(1024) }).passthrough()
});

export const POST = async (event) => {
	if (!fromOurOrigin(event.request)) error(403, 'Origine refusée');
	const parsed = body.safeParse(await event.request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'Requête invalide.' }, { status: 400 });

	const result = await finishLogin(
		clientIp(event),
		parsed.data.challengeId,
		parsed.data.response as never
	);
	if (!result.ok) {
		if (result.locked) {
			const minutes = Math.max(1, Math.ceil(result.retryAfterMs / 60_000));
			return json({ error: `Trop de tentatives. Réessayez dans ${minutes} min.` }, { status: 429 });
		}
		return json({ error: 'Connexion par passkey impossible.' }, { status: 400 });
	}

	// The device already proved presence and identity: this is a complete session, no second step.
	if (event.locals.pending) await deleteSession(event.locals.pending.id);
	const { token, expiresAt } = await createSession(result.userId, {
		pending: false,
		userAgent: event.request.headers.get('user-agent')
	});
	setSessionCookie(event.cookies, token, expiresAt);
	await audit('login_success', result.userId, { method: 'passkey' });
	return json({ ok: true });
};
