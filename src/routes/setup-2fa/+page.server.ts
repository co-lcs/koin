import { fail } from '@sveltejs/kit';
import QRCode from 'qrcode';
import { beginTotpEnrollment, confirmTotpEnrollment } from '#lib/server/auth/service.js';
import { otpauthUri } from '#lib/server/auth/totp.js';

export const load = async ({ locals }) => {
	const user = locals.user!;
	// After a successful action this load runs again: the page then shows the codes from `form`.
	if (user.totpEnabled || user.totpExempt) return { enrolled: true as const };
	const secret = await beginTotpEnrollment(user.id);
	// Null when enrolment completed during this very request (the action just ran).
	if (!secret) return { enrolled: true as const };
	const qr = await QRCode.toString(otpauthUri(secret, user.email), {
		type: 'svg',
		margin: 1,
		errorCorrectionLevel: 'M'
	});
	return { enrolled: false as const, qr, secret: secret.match(/.{1,4}/g)!.join(' ') };
};

export const actions = {
	default: async ({ request, locals }) => {
		const data = await request.formData();
		const result = await confirmTotpEnrollment(locals.user!.id, String(data.get('code') ?? ''));
		if (!result.ok) return fail(400, { error: result.error });
		return { codes: result.codes };
	}
};
