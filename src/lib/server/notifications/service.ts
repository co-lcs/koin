import { createHash } from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { sendNotification, setVapidDetails } from 'web-push';
import {
	MAX_DEVICES,
	MAX_FAILURES,
	isAllowedEndpoint,
	type AlertKind,
	type PushPayload
} from '#lib/push.js';
import { db } from '../db/index.js';
import { notificationLog, notificationSettings, pushSubscriptions } from '../db/schema.js';
import { logger } from '../logger.js';
import {
	extraPushHosts,
	pushEnabled,
	vapidPrivateKey,
	vapidPublicKey,
	vapidSubject
} from './config.js';

const MINUTE = 60_000;

// ------------------------------------------------------------------- devices

/** What the account page may see of a device. The address itself never leaves the server. */
export async function listDevices(userId: string) {
	const rows = await db
		.select({
			id: pushSubscriptions.id,
			endpoint: pushSubscriptions.endpoint,
			label: pushSubscriptions.label,
			createdAt: pushSubscriptions.createdAt,
			lastSuccessAt: pushSubscriptions.lastSuccessAt
		})
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.userId, userId))
		.orderBy(pushSubscriptions.createdAt);
	return rows.map(({ endpoint, ...rest }) => ({ ...rest, hash: hashEndpoint(endpoint) }));
}

/** Lets the browser recognise its own subscription in the list without being sent the address. */
export const hashEndpoint = (endpoint: string) =>
	createHash('sha256').update(endpoint).digest('hex');

export type Subscription = { endpoint: string; p256dh: string; auth: string };

export async function saveSubscription(
	userId: string,
	sub: Subscription,
	label: string
): Promise<{ ok: true } | { ok: false; error: string }> {
	if (!pushEnabled) return { ok: false, error: 'Les notifications ne sont pas activées.' };
	if (!isAllowedEndpoint(sub.endpoint, extraPushHosts))
		return { ok: false, error: 'Service de notification non reconnu.' };
	const outcome = await db.transaction(async (tx) => {
		const mine = await tx
			.select({ endpoint: pushSubscriptions.endpoint })
			.from(pushSubscriptions)
			.where(eq(pushSubscriptions.userId, userId));
		if (mine.length >= MAX_DEVICES && !mine.some((m) => m.endpoint === sub.endpoint)) return false;
		// A browser belongs to whoever subscribed last: after a change of user on the same
		// browser, the previous person's alerts must not keep arriving there.
		await tx
			.insert(pushSubscriptions)
			.values({ userId, ...sub, label, failures: 0 })
			.onConflictDoUpdate({
				target: pushSubscriptions.endpoint,
				set: { userId, p256dh: sub.p256dh, auth: sub.auth, label, failures: 0 }
			});
		return true;
	});
	return outcome ? { ok: true } : { ok: false, error: `Maximum ${MAX_DEVICES} appareils.` };
}

export async function removeDevice(userId: string, id: string): Promise<boolean> {
	const rows = await db
		.delete(pushSubscriptions)
		.where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.userId, userId)))
		.returning({ id: pushSubscriptions.id });
	return rows.length === 1;
}

// ------------------------------------------------------------------ settings

export type Settings = Record<AlertKind, boolean>;

export async function getSettings(userId: string): Promise<Settings> {
	const [row] = await db
		.select()
		.from(notificationSettings)
		.where(eq(notificationSettings.userId, userId))
		.limit(1);
	return {
		envelopeOver: row?.envelopeOver ?? true,
		partnerActivity: row?.partnerActivity ?? true,
		recurrenceCreated: row?.recurrenceCreated ?? true
	};
}

export async function saveSettings(userId: string, settings: Settings) {
	await db
		.insert(notificationSettings)
		.values({ userId, ...settings })
		.onConflictDoUpdate({ target: notificationSettings.userId, set: settings });
}

// ------------------------------------------------------------------- sending

let configured = false;
function configure() {
	if (configured) return;
	setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
	configured = true;
}

/** Sends to every device of the user; returns how many accepted it. Never throws. */
async function deliver(userId: string, payload: PushPayload): Promise<number> {
	if (!pushEnabled) return 0;
	const subs = await db
		.select()
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.userId, userId));
	if (!subs.length) return 0;
	configure();
	const body = JSON.stringify(payload);
	let sent = 0;
	await Promise.all(
		subs.map(async (s) => {
			try {
				await sendNotification(
					{ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
					body,
					{ TTL: 12 * 60 * 60, timeout: 10_000, urgency: 'normal' }
				);
				sent++;
				await db
					.update(pushSubscriptions)
					.set({ lastSuccessAt: new Date(), failures: 0 })
					.where(eq(pushSubscriptions.id, s.id));
			} catch (e) {
				// Neither the address nor the content is logged: the first is a sending right.
				const status = (e as { statusCode?: number }).statusCode ?? 0;
				logger.warn({ subscriptionId: s.id, status }, 'push failed');
				if (status === 404 || status === 410 || s.failures + 1 >= MAX_FAILURES)
					await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
				else
					await db
						.update(pushSubscriptions)
						.set({ failures: sql`${pushSubscriptions.failures} + 1` })
						.where(eq(pushSubscriptions.id, s.id));
			}
		})
	);
	return sent;
}

async function hasDevices(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: pushSubscriptions.id })
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.userId, userId))
		.limit(1);
	return Boolean(row);
}

/**
 * Sends an alert when the user has devices and this kind on. With `onceKey`, an alert already
 * sent for that key is not sent again (for example one per envelope and month).
 */
export async function notify(
	userId: string,
	kind: AlertKind,
	payload: PushPayload,
	onceKey?: string
): Promise<void> {
	if (!pushEnabled || !(await hasDevices(userId))) return;
	if (!(await getSettings(userId))[kind]) return;
	if (onceKey) {
		const first = await db
			.insert(notificationLog)
			.values({ userId, kind, key: onceKey })
			.onConflictDoNothing()
			.returning({ key: notificationLog.key });
		if (first.length === 0) return;
	}
	await deliver(userId, payload);
}

const lastTest = new Map<string, number>();

/** A test notification, at most one a minute per person. */
export async function sendTest(
	userId: string
): Promise<{ ok: true; sent: number } | { ok: false; error: string }> {
	const last = lastTest.get(userId) ?? 0;
	if (Date.now() - last < MINUTE) return { ok: false, error: 'Réessaie dans une minute.' };
	lastTest.set(userId, Date.now());
	const sent = await deliver(userId, {
		title: 'Notification de test',
		body: 'Les notifications fonctionnent sur cet appareil.',
		url: '/account',
		tag: 'test'
	});
	return sent
		? { ok: true, sent }
		: { ok: false, error: 'Aucun appareil n’a reçu la notification.' };
}

export async function purgeOldAlerts() {
	await db
		.delete(notificationLog)
		.where(lt(notificationLog.createdAt, new Date(Date.now() - 90 * 24 * 60 * MINUTE)));
}
