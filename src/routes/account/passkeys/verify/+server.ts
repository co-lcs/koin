import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { finishRegistration } from '#lib/server/auth/passkeys.js';
import { fromOurOrigin } from '#lib/server/auth/same-origin.js';

const body = z.object({
	challengeId: z.string().max(64),
	name: z.string().max(200),
	response: z.object({ id: z.string().max(1024) }).passthrough()
});

export const POST = async ({ request, locals }) => {
	if (!fromOurOrigin(request)) error(403, 'Origine refusée');
	const parsed = body.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'Requête invalide.' }, { status: 400 });
	// The user comes from the session, never from the request.
	const result = await finishRegistration(
		locals.user!.id,
		parsed.data.challengeId,
		parsed.data.response as never,
		parsed.data.name
	);
	if (!result.ok) return json({ error: result.error }, { status: 400 });
	return json({ ok: true });
};
