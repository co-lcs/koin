import { ORIGIN, PUSH_EXTRA_HOSTS, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY } from '$app/env/private';

/** Notifications are off, and hidden, until both keys are set. */
export const pushEnabled = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
export const vapidPublicKey = VAPID_PUBLIC_KEY;
export const vapidPrivateKey = VAPID_PRIVATE_KEY;
/**
 * The contact given to the push services: the public address of the app, never a person. They
 * require https, so a plain-http development origin gets a placeholder.
 */
export const vapidSubject = ORIGIN.startsWith('https:') ? ORIGIN : 'https://localhost';
export const extraPushHosts = PUSH_EXTRA_HOSTS.split(',')
	.map((h) => h.trim())
	.filter(Boolean);
