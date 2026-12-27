import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { fromOurOrigin } from '#lib/server/auth/same-origin.js';
import { saveSubscription } from '#lib/server/notifications/service.js';

const body = z.object({
	subscription: z.object({
		endpoint: z.string().max(2048),
		keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) })
	}),
	label: z.string().max(60)
});

export const POST = async ({ request, locals }) => {
	if (!fromOurOrigin(request)) error(403, 'Origine refusée');
	const parsed = body.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'Requête invalide.' }, { status: 400 });
	const { subscription, label } = parsed.data;
	const result = await saveSubscription(
		locals.user!.id,
		{ endpoint: subscription.endpoint, ...subscription.keys },
		label.trim() || 'Appareil'
	);
	if (!result.ok) return json({ error: result.error }, { status: 400 });
	return json({ ok: true });
};
