import { error, json } from '@sveltejs/kit';
import { beginRegistration } from '#lib/server/auth/passkeys.js';
import { fromOurOrigin } from '#lib/server/auth/same-origin.js';

export const POST = async ({ request, locals }) => {
	if (!fromOurOrigin(request)) error(403, 'Origine refusée');
	const begun = await beginRegistration(locals.user!);
	if (!begun) return json({ error: 'Trop de demandes. Réessayez plus tard.' }, { status: 429 });
	if (begun.full) return json({ error: 'Nombre maximal de passkeys atteint.' }, { status: 400 });
	return json(begun);
};
