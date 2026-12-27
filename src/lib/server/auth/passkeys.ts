import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse
} from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { and, asc, eq, gt, lt, sql } from 'drizzle-orm';
import { CHALLENGE_TTL_MS, MAX_PASSKEYS, cleanPasskeyName, rpIdFromOrigin } from '../../passkey.js';
import { db } from '../db/index.js';
import { passkeys, users, webauthnChallenges } from '../db/schema.js';
import { audit } from './audit.js';
import { origin } from './config.js';
import { FailureLimiter } from './rate-limit.js';

const MIN = 60_000;
const rpID = rpIdFromOrigin(origin);
const rpName = 'Koin';

// Asking for a challenge costs a row: count every request, and refuse floods from one address.
const challengeLimiter = new FailureLimiter({
	maxFailures: 30,
	windowMs: 15 * MIN,
	lockMs: [5 * MIN, 15 * MIN],
	levelResetMs: 24 * 60 * MIN
});
const loginLimiter = new FailureLimiter({
	maxFailures: 10,
	windowMs: 15 * MIN,
	lockMs: [MIN, 5 * MIN, 15 * MIN, 60 * MIN],
	levelResetMs: 24 * 60 * MIN
});

const bytes = (b64url: string) => Uint8Array.from(Buffer.from(b64url, 'base64url'));
const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64url');

async function storeChallenge(purpose: 'register' | 'login', challenge: string, userId?: string) {
	const [row] = await db
		.insert(webauthnChallenges)
		.values({
			purpose,
			challenge,
			userId: userId ?? null,
			expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS)
		})
		.returning({ id: webauthnChallenges.id });
	return row.id;
}

/** Reads and destroys the challenge in one statement: it works once, for the right purpose and user. */
async function takeChallenge(id: string, purpose: 'register' | 'login', userId?: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const [row] = await db
		.delete(webauthnChallenges)
		.where(
			and(
				eq(webauthnChallenges.id, id),
				eq(webauthnChallenges.purpose, purpose),
				gt(webauthnChallenges.expiresAt, new Date()),
				userId ? eq(webauthnChallenges.userId, userId) : sql`${webauthnChallenges.userId} is null`
			)
		)
		.returning({ challenge: webauthnChallenges.challenge });
	return row?.challenge ?? null;
}

export async function purgeExpiredChallenges() {
	await db.delete(webauthnChallenges).where(lt(webauthnChallenges.expiresAt, new Date()));
}

// -------------------------------------------------------- account: list, add, rename, remove

/** What the account page may know: never the key or the credential id. */
export async function listPasskeys(userId: string) {
	return db
		.select({
			id: passkeys.id,
			name: passkeys.name,
			createdAt: passkeys.createdAt,
			lastUsedAt: passkeys.lastUsedAt
		})
		.from(passkeys)
		.where(eq(passkeys.userId, userId))
		.orderBy(asc(passkeys.createdAt));
}

export async function beginRegistration(user: { id: string; email: string; displayName: string }) {
	const gate = challengeLimiter.check(`reg|${user.id}`);
	if (!gate.allowed) return null;
	challengeLimiter.fail(`reg|${user.id}`);
	const existing = await db
		.select({ credentialId: passkeys.credentialId, transports: passkeys.transports })
		.from(passkeys)
		.where(eq(passkeys.userId, user.id));
	if (existing.length >= MAX_PASSKEYS) return { full: true as const };

	const options = await generateRegistrationOptions({
		rpName,
		rpID,
		userName: user.email,
		userDisplayName: user.displayName,
		userID: new TextEncoder().encode(user.id),
		attestationType: 'none',
		excludeCredentials: existing.map((p) => ({
			id: p.credentialId,
			transports: p.transports ?? undefined
		})),
		// A resident key is what lets the sign-in page work without typing an email.
		authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
	});
	const challengeId = await storeChallenge('register', options.challenge, user.id);
	return { full: false as const, options, challengeId };
}

export async function finishRegistration(
	userId: string,
	challengeId: string,
	response: RegistrationResponseJSON,
	rawName: string
): Promise<{ ok: true } | { ok: false; error: string }> {
	const challenge = await takeChallenge(challengeId, 'register', userId);
	if (!challenge) return { ok: false, error: 'La demande a expiré, recommencez.' };
	let verified;
	try {
		verified = await verifyRegistrationResponse({
			response,
			expectedChallenge: challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			requireUserVerification: true
		});
	} catch {
		return { ok: false, error: 'La passkey n’a pas pu être vérifiée.' };
	}
	if (!verified.verified) return { ok: false, error: 'La passkey n’a pas pu être vérifiée.' };
	const { credential } = verified.registrationInfo;

	const inserted = await db.transaction(async (tx) => {
		const [{ n }] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(passkeys)
			.where(eq(passkeys.userId, userId));
		if (n >= MAX_PASSKEYS) return false;
		await tx
			.insert(passkeys)
			.values({
				userId,
				credentialId: credential.id,
				publicKey: b64url(credential.publicKey),
				counter: credential.counter,
				transports: credential.transports ?? null,
				name: cleanPasskeyName(rawName)
			})
			.onConflictDoNothing();
		return true;
	});
	if (!inserted)
		return { ok: false, error: `Vous ne pouvez pas dépasser ${MAX_PASSKEYS} passkeys.` };
	await audit('passkey_added', userId);
	return { ok: true };
}

export async function renamePasskey(userId: string, id: string, rawName: string) {
	const rows = await db
		.update(passkeys)
		.set({ name: cleanPasskeyName(rawName) })
		.where(and(eq(passkeys.id, id), eq(passkeys.userId, userId)))
		.returning({ id: passkeys.id });
	return rows.length === 1;
}

export async function removePasskey(userId: string, id: string) {
	const rows = await db
		.delete(passkeys)
		.where(and(eq(passkeys.id, id), eq(passkeys.userId, userId)))
		.returning({ id: passkeys.id });
	if (rows.length === 1) await audit('passkey_removed', userId);
	return rows.length === 1;
}

/** Used when an admin-issued reset link is redeemed: the person may have lost or lent a device. */
export async function removeAllPasskeys(userId: string) {
	const rows = await db
		.delete(passkeys)
		.where(eq(passkeys.userId, userId))
		.returning({ id: passkeys.id });
	if (rows.length) await audit('passkey_removed', userId, { count: rows.length, reason: 'reset' });
}

// ------------------------------------------------------------------------------- sign-in

export async function beginLogin(ip: string) {
	const gate = challengeLimiter.check(`login|${ip}`);
	if (!gate.allowed) return null;
	challengeLimiter.fail(`login|${ip}`);
	const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
	const challengeId = await storeChallenge('login', options.challenge);
	return { options, challengeId };
}

export type PasskeyLogin =
	{ ok: true; userId: string } | { ok: false; locked: boolean; retryAfterMs: number };

export async function finishLogin(
	ip: string,
	challengeId: string,
	response: AuthenticationResponseJSON
): Promise<PasskeyLogin> {
	const gate = loginLimiter.check(ip);
	if (!gate.allowed) return { ok: false, locked: true, retryAfterMs: gate.retryAfterMs };
	const refuse = async (userId: string | null): Promise<PasskeyLogin> => {
		loginLimiter.fail(ip);
		await audit('passkey_login_failed', userId);
		return { ok: false, locked: false, retryAfterMs: 0 };
	};

	const challenge = await takeChallenge(challengeId, 'login');
	if (!challenge || typeof response?.id !== 'string') return refuse(null);

	const [row] = await db
		.select({ passkey: passkeys, disabledAt: users.disabledAt })
		.from(passkeys)
		.innerJoin(users, eq(users.id, passkeys.userId))
		.where(eq(passkeys.credentialId, response.id))
		.limit(1);
	if (!row || row.disabledAt) return refuse(row?.passkey.userId ?? null);
	const { passkey } = row;

	// The authenticator says whose credential it is: it must be the owner of this one.
	const handle = response.response?.userHandle;
	if (handle && Buffer.from(handle, 'base64url').toString() !== passkey.userId)
		return refuse(passkey.userId);

	let verified;
	try {
		verified = await verifyAuthenticationResponse({
			response,
			expectedChallenge: challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			requireUserVerification: true,
			credential: {
				id: passkey.credentialId,
				publicKey: bytes(passkey.publicKey),
				counter: passkey.counter,
				transports: passkey.transports ?? undefined
			}
		});
	} catch {
		// Includes a counter that did not move forward: the credential may have been cloned.
		return refuse(passkey.userId);
	}
	if (!verified.verified) return refuse(passkey.userId);

	await db
		.update(passkeys)
		.set({ counter: verified.authenticationInfo.newCounter, lastUsedAt: new Date() })
		.where(eq(passkeys.id, passkey.id));
	loginLimiter.success(ip);
	await audit('passkey_login', passkey.userId);
	return { ok: true, userId: passkey.userId };
}
