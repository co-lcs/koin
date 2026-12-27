import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { authTokens, backupCodes, users } from '../db/schema.js';
import { audit } from './audit.js';
import { generateBackupCodes, hashBackupCode } from './backup-codes.js';
import { encryptionKey } from './config.js';
import { decrypt, encrypt } from './crypto.js';
import { hashPassword, validatePassword, verifyDummy, verifyPassword } from './password.js';
import { FailureLimiter } from './rate-limit.js';
import { removeAllPasskeys } from './passkeys.js';
import { deleteUserSessions } from './session.js';
import { generateToken, hashToken } from './tokens.js';
import { generateSecret, verifyTotp } from './totp.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
export const INVITE_TTL_MS = 48 * HOUR;
export const RESET_TTL_MS = 24 * HOUR;

// Failed password attempts: per (ip, email), per ip, and per email across all ips.
const pairLimiter = new FailureLimiter({
	maxFailures: 5,
	windowMs: 15 * MIN,
	lockMs: [MIN, 5 * MIN, 15 * MIN, HOUR],
	levelResetMs: 24 * HOUR
});
const ipLimiter = new FailureLimiter({
	maxFailures: 20,
	windowMs: 15 * MIN,
	lockMs: [5 * MIN, 15 * MIN, HOUR],
	levelResetMs: 24 * HOUR
});
const accountLimiter = new FailureLimiter({
	maxFailures: 30,
	windowMs: 15 * MIN,
	lockMs: [15 * MIN, HOUR],
	levelResetMs: 24 * HOUR
});
const secondFactorLimiter = new FailureLimiter({
	maxFailures: 5,
	windowMs: 15 * MIN,
	lockMs: [MIN, 5 * MIN, 15 * MIN, HOUR],
	levelResetMs: 24 * HOUR
});

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------- login

export type LoginResult =
	| { ok: true; user: typeof users.$inferSelect }
	| { ok: false; locked: boolean; retryAfterMs: number };

export async function attemptLogin(
	rawEmail: string,
	password: string,
	ip: string
): Promise<LoginResult> {
	const email = normalizeEmail(rawEmail);
	const keys = { pair: `${ip}|${email}`, ip, account: email };
	const checks = [
		pairLimiter.check(keys.pair),
		ipLimiter.check(keys.ip),
		accountLimiter.check(keys.account)
	];
	const blocked = checks.filter((c) => !c.allowed);
	if (blocked.length) {
		await audit('login_locked', null);
		return {
			ok: false,
			locked: true,
			retryAfterMs: Math.max(...blocked.map((c) => c.retryAfterMs))
		};
	}

	const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
	let valid = false;
	if (user?.passwordHash && !user.disabledAt) {
		valid = await verifyPassword(user.passwordHash, password);
	} else {
		await verifyDummy(password);
	}
	if (!valid) {
		pairLimiter.fail(keys.pair);
		ipLimiter.fail(keys.ip);
		accountLimiter.fail(keys.account);
		await audit('login_failed', user?.id ?? null);
		return { ok: false, locked: false, retryAfterMs: 0 };
	}
	pairLimiter.success(keys.pair);
	return { ok: true, user };
}

/** Checks a TOTP or backup code. Rate limited per user; a TOTP step is accepted only once. */
export async function verifySecondFactor(
	userId: string,
	input: string
): Promise<{ ok: true } | { ok: false; locked: boolean; retryAfterMs: number }> {
	const gate = secondFactorLimiter.check(userId);
	if (!gate.allowed) return { ok: false, locked: true, retryAfterMs: gate.retryAfterMs };

	const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
	const code = input.replace(/\s/g, '');
	let ok = false;

	if (user?.totpSecretEnc && user.totpEnabledAt && /^\d{6}$/.test(code)) {
		const step = verifyTotp(
			decrypt(user.totpSecretEnc, encryptionKey),
			code,
			Date.now(),
			user.totpLastStep
		);
		if (step !== null) {
			// Atomic: two concurrent requests with the same code cannot both pass.
			const updated = await db
				.update(users)
				.set({ totpLastStep: step })
				.where(
					and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step)))
				)
				.returning({ id: users.id });
			ok = updated.length === 1;
		}
	} else if (user && /^[A-Za-z2-7-]{16,20}$/.test(input.trim())) {
		const used = await db
			.update(backupCodes)
			.set({ usedAt: new Date() })
			.where(
				and(
					eq(backupCodes.userId, userId),
					eq(backupCodes.codeHash, hashBackupCode(input)),
					isNull(backupCodes.usedAt)
				)
			)
			.returning({ id: backupCodes.id });
		ok = used.length === 1;
		if (ok) await audit('backup_code_used', userId);
	}

	if (!ok) {
		secondFactorLimiter.fail(userId);
		await audit('second_factor_failed', userId);
		return { ok: false, locked: false, retryAfterMs: 0 };
	}
	secondFactorLimiter.success(userId);
	await audit('second_factor_success', userId);
	return { ok: true };
}

export async function countUnusedBackupCodes(userId: string): Promise<number> {
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(backupCodes)
		.where(and(eq(backupCodes.userId, userId), isNull(backupCodes.usedAt)));
	return row.n;
}

// ------------------------------------------------- invitations and resets

export type NewInvitation = {
	email: string;
	name: string;
	role: 'admin' | 'member';
	totpExempt: boolean;
	createdBy: string | null;
};

export async function createInvitation(
	input: NewInvitation
): Promise<{ ok: true; token: string; userId: string } | { ok: false; error: string }> {
	const email = normalizeEmail(input.email);
	if (!EMAIL_PATTERN.test(email)) return { ok: false, error: 'Adresse email invalide.' };
	const name = input.name.trim();
	if (name.length < 1 || name.length > 80)
		return { ok: false, error: 'Nom invalide (1 à 80 caractères).' };

	const token = generateToken();
	try {
		const userId = await db.transaction(async (tx) => {
			const [user] = await tx
				.insert(users)
				.values({ email, displayName: name, role: input.role, totpExempt: input.totpExempt })
				.returning({ id: users.id });
			await tx.insert(authTokens).values({
				id: hashToken(token),
				userId: user.id,
				kind: 'invite',
				expiresAt: new Date(Date.now() + INVITE_TTL_MS),
				createdBy: input.createdBy
			});
			return user.id;
		});
		await audit('invite_created', input.createdBy, { target: userId });
		return { ok: true, token, userId };
	} catch (e) {
		if (
			(e as { code?: string }).code === '23505' ||
			(e as { cause?: { code?: string } }).cause?.code === '23505'
		)
			return { ok: false, error: 'Un compte existe déjà avec cette adresse.' };
		throw e;
	}
}

export async function createResetToken(userId: string, createdBy: string): Promise<string> {
	const token = generateToken();
	await db.insert(authTokens).values({
		id: hashToken(token),
		userId,
		kind: 'reset',
		expiresAt: new Date(Date.now() + RESET_TTL_MS),
		createdBy
	});
	await audit('reset_link_created', createdBy, { target: userId });
	return token;
}

/** Read-only check used to render the invite/reset pages. */
export async function peekToken(token: string, kind: 'invite' | 'reset') {
	const [row] = await db
		.select({ user: users })
		.from(authTokens)
		.innerJoin(users, eq(users.id, authTokens.userId))
		.where(
			and(
				eq(authTokens.id, hashToken(token)),
				eq(authTokens.kind, kind),
				isNull(authTokens.usedAt),
				gt(authTokens.expiresAt, new Date())
			)
		)
		.limit(1);
	if (!row || row.user.disabledAt) return null;
	// An invitation is only valid until a password has been set.
	if (kind === 'invite' && row.user.passwordHash) return null;
	return row.user;
}

/** Sets the password and burns the token in one transaction (single use). */
export async function consumeToken(
	token: string,
	kind: 'invite' | 'reset',
	password: string
): Promise<{ ok: true; user: typeof users.$inferSelect } | { ok: false; error: string }> {
	const user = await peekToken(token, kind);
	if (!user) return { ok: false, error: 'Ce lien est invalide ou a expiré.' };
	const problem = validatePassword(password, { email: user.email, name: user.displayName });
	if (problem) return { ok: false, error: problem };
	const passwordHash = await hashPassword(password);

	const done = await db.transaction(async (tx) => {
		const burned = await tx
			.update(authTokens)
			.set({ usedAt: new Date() })
			.where(
				and(
					eq(authTokens.id, hashToken(token)),
					eq(authTokens.kind, kind),
					isNull(authTokens.usedAt),
					gt(authTokens.expiresAt, new Date())
				)
			)
			.returning({ id: authTokens.id });
		if (burned.length !== 1) return false;
		await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
		return true;
	});
	if (!done) return { ok: false, error: 'Ce lien est invalide ou a expiré.' };

	if (kind === 'reset') {
		await deleteUserSessions(user.id);
		await removeAllPasskeys(user.id);
	}
	await audit(kind === 'invite' ? 'invite_accepted' : 'password_reset', user.id);
	return { ok: true, user };
}

export async function changePassword(
	user: { id: string; email: string; displayName: string },
	current: string,
	next: string,
	keepSessionId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
	const [row] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
	if (!row?.passwordHash || !(await verifyPassword(row.passwordHash, current)))
		return { ok: false, error: 'Mot de passe actuel incorrect.' };
	const problem = validatePassword(next, { email: user.email, name: user.displayName });
	if (problem) return { ok: false, error: problem };
	await db
		.update(users)
		.set({ passwordHash: await hashPassword(next) })
		.where(eq(users.id, user.id));
	await deleteUserSessions(user.id, keepSessionId);
	await audit('password_changed', user.id);
	return { ok: true };
}

// ------------------------------------------------------------- TOTP setup

/**
 * Returns the pending secret, creating one if enrolment has not started.
 * Returns null once TOTP is enabled: an active secret must never be replaced here.
 */
export async function beginTotpEnrollment(userId: string): Promise<string | null> {
	const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
	if (!user || user.totpEnabledAt) return null;
	if (user.totpSecretEnc) return decrypt(user.totpSecretEnc, encryptionKey);
	const secret = generateSecret();
	await db
		.update(users)
		.set({ totpSecretEnc: encrypt(secret, encryptionKey) })
		.where(and(eq(users.id, userId), isNull(users.totpEnabledAt)));
	return secret;
}

/** Confirms the first code, enables TOTP and returns the one-time backup codes. */
export async function confirmTotpEnrollment(
	userId: string,
	code: string
): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
	const gate = secondFactorLimiter.check(userId);
	if (!gate.allowed) return { ok: false, error: 'Trop de tentatives. Réessayez plus tard.' };
	const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
	if (!user?.totpSecretEnc || user.totpEnabledAt)
		return { ok: false, error: 'Configuration invalide.' };
	const step = verifyTotp(
		decrypt(user.totpSecretEnc, encryptionKey),
		code.replace(/\s/g, ''),
		Date.now()
	);
	if (step === null) {
		secondFactorLimiter.fail(userId);
		return {
			ok: false,
			error: 'Code incorrect. Vérifiez l’heure de votre téléphone et réessayez.'
		};
	}
	await db
		.update(users)
		.set({ totpEnabledAt: new Date(), totpLastStep: step })
		.where(eq(users.id, userId));
	const codes = await replaceBackupCodes(userId);
	secondFactorLimiter.success(userId);
	await audit('totp_enrolled', userId);
	return { ok: true, codes };
}

export async function replaceBackupCodes(userId: string): Promise<string[]> {
	const codes = generateBackupCodes();
	await db.transaction(async (tx) => {
		await tx.delete(backupCodes).where(eq(backupCodes.userId, userId));
		await tx
			.insert(backupCodes)
			.values(codes.map((c) => ({ userId, codeHash: hashBackupCode(c) })));
	});
	return codes;
}
