import { error, json } from '@sveltejs/kit';
import { clientIp } from '#lib/server/auth/client-ip.js';
import { beginLogin } from '#lib/server/auth/passkeys.js';
import { fromOurOrigin } from '#lib/server/auth/same-origin.js';

export const POST = async (event) => {
	if (!fromOurOrigin(event.request)) error(403, 'Origine refusée');
	const begun = await beginLogin(clientIp(event));
	if (!begun)
		return json({ error: 'Trop de demandes. Réessayez dans quelques minutes.' }, { status: 429 });
	return json(begun);
};
