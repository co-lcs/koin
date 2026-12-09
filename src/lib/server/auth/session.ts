import type { Cookies } from '@sveltejs/kit';
import { and, eq, lt, ne } from 'drizzle-orm';
import { db } from '../db/index.js';
import { sessions, users, type Theme } from '../db/schema.js';
import { SESSION_COOKIE, secureCookies } from './config.js';
import { generateToken, hashToken } from './tokens.js';

const DAY = 24 * 60 * 60 * 1000;
export const ACTIVE_IDLE_MS = 30 * DAY;
export const PENDING_MS = 10 * 60 * 1000;
/** Avoid a write on every request: the idle window is only extended this often. */
const REFRESH_AFTER_MS = 60 * 60 * 1000;

export type SessionUser = {
	id: string;
	email: string;
	displayName: string;
	role: 'admin' | 'member';
	totpEnabled: boolean;
	totpExempt: boolean;
	theme: Theme | null;
};

export type LoadedSession = { id: string; pending: boolean; user: SessionUser };

export async function createSession(
	userId: string,
	opts: { pending: boolean; userAgent?: string | null }
) {
	const token = generateToken();
	const now = Date.now();
	const ttl = opts.pending ? PENDING_MS : ACTIVE_IDLE_MS;
	const expiresAt = new Date(now + ttl);
	await db.insert(sessions).values({
		id: hashToken(token),
		userId,
		pending: opts.pending,
		userAgent: opts.userAgent?.slice(0, 200) ?? null,
		expiresAt
	});
	return { token, expiresAt };
}

export async function loadSession(token: string): Promise<LoadedSession | null> {
	const id = hashToken(token);
	const [row] = await db
		.select({
			id: sessions.id,
			pending: sessions.pending,
			lastSeenAt: sessions.lastSeenAt,
			expiresAt: sessions.expiresAt,
			user: users
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.id, id))
		.limit(1);
	if (!row) return null;
	if (row.expiresAt.getTime() <= Date.now() || row.user.disabledAt) {
		await db.delete(sessions).where(eq(sessions.id, id));
		return null;
	}
	if (!row.pending && Date.now() - row.lastSeenAt.getTime() > REFRESH_AFTER_MS) {
		await db
			.update(sessions)
			.set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + ACTIVE_IDLE_MS) })
			.where(eq(sessions.id, id));
	}
	const u = row.user;
	return {
		id,
		pending: row.pending,
		user: {
			id: u.id,
			email: u.email,
			displayName: u.displayName,
			role: u.role,
			totpEnabled: u.totpEnabledAt !== null,
			totpExempt: u.totpExempt,
			theme: u.theme
		}
	};
}

export async function deleteSession(id: string) {
	await db.delete(sessions).where(eq(sessions.id, id));
}

/** Deletes every session of a user, optionally keeping one (the current device). */
export async function deleteUserSessions(userId: string, exceptId?: string) {
	await db
		.delete(sessions)
		.where(
			exceptId
				? and(eq(sessions.userId, userId), ne(sessions.id, exceptId))
				: eq(sessions.userId, userId)
		);
}

export async function listUserSessions(userId: string) {
	return db
		.select({
			id: sessions.id,
			userAgent: sessions.userAgent,
			createdAt: sessions.createdAt,
			lastSeenAt: sessions.lastSeenAt
		})
		.from(sessions)
		.where(and(eq(sessions.userId, userId), eq(sessions.pending, false)));
}

export async function purgeExpiredSessions() {
	await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

export function setSessionCookie(cookies: Cookies, token: string, expires: Date) {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: secureCookies,
		expires
	});
}

export function clearSessionCookie(cookies: Cookies) {
	cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies });
}
