/** Pure helpers shared by the server and the account page (tested in passkey.spec.ts). */

export const MAX_PASSKEYS = 10;
export const CHALLENGE_TTL_MS = 5 * 60_000;

/** The relying party id is the host name of the public origin: passkeys are bound to it. */
export function rpIdFromOrigin(origin: string): string {
	return new URL(origin).hostname;
}

/** A name the user can recognise a device by; never empty, never long. */
export function cleanPasskeyName(raw: string, fallback = 'Appareil'): string {
	const name = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
	return name || fallback;
}

/** True once a challenge can no longer be used. */
export const challengeExpired = (expiresAt: Date, now = Date.now()) => expiresAt.getTime() <= now;
