import { db } from '../db/index.js';
import { auditLog } from '../db/schema.js';
import { logger } from '../logger.js';

export type AuditEvent =
	| 'login_success'
	| 'login_failed'
	| 'login_locked'
	| 'second_factor_failed'
	| 'second_factor_success'
	| 'backup_code_used'
	| 'logout'
	| 'invite_created'
	| 'invite_accepted'
	| 'reset_link_created'
	| 'password_reset'
	| 'password_changed'
	| 'totp_enrolled'
	| 'backup_codes_regenerated'
	| 'user_disabled'
	| 'user_enabled'
	| 'totp_exemption_changed'
	| 'sessions_revoked'
	| 'passkey_added'
	| 'passkey_removed'
	| 'passkey_login'
	| 'passkey_login_failed';

/** Records a security event. `meta` must never contain secrets, emails or IP addresses. */
export async function audit(
	event: AuditEvent,
	userId: string | null,
	meta?: Record<string, string | number | boolean>
) {
	logger.info({ event, userId, ...meta }, 'audit');
	await db.insert(auditLog).values({ event, userId, meta: meta ?? null });
}
