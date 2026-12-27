import { deviceLabel } from './push.js';

/** Browser side of the notifications. Nothing here runs until the person asks. */

export const pushSupported = () =>
	typeof navigator !== 'undefined' &&
	'serviceWorker' in navigator &&
	'PushManager' in window &&
	'Notification' in window;

/** On iPhone and iPad, notifications only exist for an app added to the home screen. */
export function needsInstall(): boolean {
	const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
	const standalone =
		matchMedia('(display-mode: standalone)').matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true;
	return ios && !standalone;
}

const toBytes = (b64url: string) =>
	Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function registration() {
	return navigator.serviceWorker.ready;
}

/** SHA-256 hex of this browser's subscription address, to find it in the server's list. */
export async function thisDeviceHash(): Promise<string | null> {
	const sub = await (await registration()).pushManager.getSubscription();
	if (!sub) return null;
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Asks for the permission, subscribes, and tells the server. Resolves to an error message or null. */
export async function enablePush(publicKey: string): Promise<string | null> {
	try {
		if ((await Notification.requestPermission()) !== 'granted')
			return 'Autorise les notifications dans le navigateur pour continuer.';
		const reg = await registration();
		const sub =
			(await reg.pushManager.getSubscription()) ??
			(await reg.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: toBytes(publicKey)
			}));
		const res = await fetch('/account/notifications/subscribe', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ subscription: sub.toJSON(), label: deviceLabel(navigator.userAgent) })
		});
		if (!res.ok) {
			await sub.unsubscribe().catch(() => {});
			return (await res.json().catch(() => ({}))).error ?? 'Activation impossible.';
		}
		return null;
	} catch {
		return 'Activation impossible sur ce navigateur.';
	}
}

/** Drops this browser's subscription (the server row is removed from the list). */
export async function dropLocalSubscription(): Promise<void> {
	const sub = await (await registration()).pushManager.getSubscription();
	await sub?.unsubscribe().catch(() => {});
}
