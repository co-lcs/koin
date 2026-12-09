import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { audit } from './audit.js';
import { deleteUserSessions } from './session.js';

export async function listUsers() {
	return db
		.select({
			id: users.id,
			email: users.email,
			displayName: users.displayName,
			role: users.role,
			hasPassword: sql<boolean>`${users.passwordHash} is not null`,
			totpEnabledAt: users.totpEnabledAt,
			totpExempt: users.totpExempt,
			disabledAt: users.disabledAt
		})
		.from(users)
		.orderBy(asc(users.createdAt));
}

async function activeAdminCountExcluding(userId: string): Promise<number> {
	const rows = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.role, 'admin'), isNull(users.disabledAt), ne(users.id, userId)));
	return rows.length;
}

export async function setDisabled(actorId: string, targetId: string, disabled: boolean) {
	if (disabled && actorId === targetId)
		return { ok: false as const, error: 'Vous ne pouvez pas désactiver votre propre compte.' };
	if (disabled) {
		const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
		if (target?.role === 'admin' && (await activeAdminCountExcluding(targetId)) === 0)
			return { ok: false as const, error: 'Il doit rester au moins un administrateur actif.' };
	}
	await db
		.update(users)
		.set({ disabledAt: disabled ? new Date() : null })
		.where(eq(users.id, targetId));
	if (disabled) await deleteUserSessions(targetId);
	await audit(disabled ? 'user_disabled' : 'user_enabled', actorId, { target: targetId });
	return { ok: true as const };
}

export async function setTotpExempt(actorId: string, targetId: string, exempt: boolean) {
	await db.update(users).set({ totpExempt: exempt }).where(eq(users.id, targetId));
	await audit('totp_exemption_changed', actorId, { target: targetId, exempt });
	return { ok: true as const };
}
