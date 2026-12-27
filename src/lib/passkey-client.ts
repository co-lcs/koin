import {
	browserSupportsWebAuthn,
	startAuthentication,
	startRegistration
} from '@simplewebauthn/browser';

export const passkeysSupported = () => browserSupportsWebAuthn();

async function post(url: string, body?: unknown) {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body ?? {})
	});
	const json = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(json.error ?? 'Une erreur est survenue.');
	return json;
}

/** The user closed the browser's prompt: not an error worth showing. */
const cancelled = (e: unknown) => e instanceof Error && e.name === 'NotAllowedError';

/** Creates a passkey for the signed-in user. Resolves to an error message, or null on success. */
export async function addPasskey(name: string): Promise<string | null> {
	try {
		const { options, challengeId } = await post('/account/passkeys/options');
		const response = await startRegistration({ optionsJSON: options });
		await post('/account/passkeys/verify', { challengeId, name, response });
		return null;
	} catch (e) {
		if (cancelled(e)) return 'Création annulée.';
		if (e instanceof Error && e.name === 'InvalidStateError')
			return 'Cet appareil a déjà une passkey pour ce compte.';
		return e instanceof Error ? e.message : 'Une erreur est survenue.';
	}
}

/** Signs in with a passkey. Resolves to an error message, or null once the session exists. */
export async function signInWithPasskey(): Promise<string | null> {
	try {
		const { options, challengeId } = await post('/login/passkey/options');
		const response = await startAuthentication({ optionsJSON: options });
		await post('/login/passkey/verify', { challengeId, response });
		return null;
	} catch (e) {
		if (cancelled(e)) return 'Connexion annulée.';
		return e instanceof Error ? e.message : 'Une erreur est survenue.';
	}
}
