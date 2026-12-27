import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '#lib/server/db/index.js';
import { THEMES, users } from '#lib/server/db/schema.js';
import {
	changePassword,
	countUnusedBackupCodes,
	replaceBackupCodes,
	verifySecondFactor
} from '#lib/server/auth/service.js';
import { listPasskeys, removePasskey, renamePasskey } from '#lib/server/auth/passkeys.js';
import { audit } from '#lib/server/auth/audit.js';
import { deleteUserSessions, listUserSessions } from '#lib/server/auth/session.js';

export const load = async ({ locals }) => {
	const user = locals.user!;
	const sessions = await listUserSessions(user.id);
	return {
		// Read from the database: `locals` was loaded before a theme action ran (see CLAUDE.md).
		theme: await db
			.select({ theme: users.theme })
			.from(users)
			.where(eq(users.id, user.id))
			.then((r) => r[0]?.theme ?? null),
		sessions: sessions.map((s) => ({
			current: s.id === locals.session!.id,
			userAgent: s.userAgent ?? 'Appareil inconnu',
			lastSeenAt: s.lastSeenAt.toISOString()
		})),
		passkeys: (await listPasskeys(user.id)).map((p) => ({
			id: p.id,
			name: p.name,
			createdAt: p.createdAt.toISOString(),
			lastUsedAt: p.lastUsedAt?.toISOString() ?? null
		})),
		backupCodesLeft: user.totpEnabled ? await countUnusedBackupCodes(user.id) : null
	};
};

const themeSchema = z.union([z.enum(THEMES), z.literal('')]);

export const actions = {
	theme: async ({ request, locals }) => {
		const parsed = themeSchema.safeParse(String((await request.formData()).get('theme') ?? ''));
		if (!parsed.success) return fail(400, { section: 'theme', error: 'Thème inconnu.' });
		await db
			.update(users)
			.set({ theme: parsed.data || null })
			.where(eq(users.id, locals.user!.id));
		return { section: 'theme', done: 'Thème enregistré.' };
	},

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

	renamePasskey: async ({ request, locals }) => {
		const data = await request.formData();
		const id = z.uuid().safeParse(String(data.get('id') ?? ''));
		const ok =
			id.success && (await renamePasskey(locals.user!.id, id.data, String(data.get('name') ?? '')));
		if (!ok) return fail(400, { section: 'passkeys', error: 'Passkey introuvable.' });
		return { section: 'passkeys', done: 'Passkey renommée.' };
	},

	removePasskey: async ({ request, locals }) => {
		const id = z.uuid().safeParse(String((await request.formData()).get('id') ?? ''));
		const ok = id.success && (await removePasskey(locals.user!.id, id.data));
		if (!ok) return fail(400, { section: 'passkeys', error: 'Passkey introuvable.' });
		return { section: 'passkeys', done: 'Passkey supprimée.' };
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
