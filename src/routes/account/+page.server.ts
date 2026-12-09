import { fail } from '@sveltejs/kit';
import {
	changePassword,
	countUnusedBackupCodes,
	replaceBackupCodes,
	verifySecondFactor
} from '#lib/server/auth/service.js';
import { audit } from '#lib/server/auth/audit.js';
import { deleteUserSessions, listUserSessions } from '#lib/server/auth/session.js';

export const load = async ({ locals }) => {
	const user = locals.user!;
	const sessions = await listUserSessions(user.id);
	return {
		sessions: sessions.map((s) => ({
			current: s.id === locals.session!.id,
			userAgent: s.userAgent ?? 'Appareil inconnu',
			lastSeenAt: s.lastSeenAt.toISOString()
		})),
		backupCodesLeft: user.totpEnabled ? await countUnusedBackupCodes(user.id) : null
	};
};

export const actions = {
	password: async ({ request, locals }) => {
		const data = await request.formData();
		const next = String(data.get('next') ?? '');
		if (next !== String(data.get('confirm') ?? ''))
			return fail(400, {
				section: 'password',
				error: 'Les deux mots de passe ne correspondent pas.'
			});
		const result = await changePassword(
			locals.user!,
			String(data.get('current') ?? ''),
			next,
			locals.session!.id
		);
		if (!result.ok) return fail(400, { section: 'password', error: result.error });
		return {
			section: 'password',
			done: 'Mot de passe modifié. Les autres sessions ont été fermées.'
		};
	},

	logoutOthers: async ({ locals }) => {
		await deleteUserSessions(locals.user!.id, locals.session!.id);
		await audit('sessions_revoked', locals.user!.id);
		return { section: 'sessions', done: 'Les autres sessions ont été fermées.' };
	},

	regenerate: async ({ request, locals }) => {
		const user = locals.user!;
		const check = await verifySecondFactor(
			user.id,
			String(await request.formData().then((d) => d.get('code') ?? ''))
		);
		if (!check.ok)
			return fail(400, { section: 'codes', error: 'Code incorrect ou trop de tentatives.' });
		const codes = await replaceBackupCodes(user.id);
		await audit('backup_codes_regenerated', user.id);
		return { section: 'codes', codes };
	}
};
