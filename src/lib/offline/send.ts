import { deserialize } from '$app/forms';
import { resolve } from '$app/paths';
import { classifyOutcome, type ActionOutcome, type QueuedItem, type SendResult } from './sync.js';

/**
 * Sends a queued operation through the same form action as the add page, so that validation,
 * recurrences and the idempotence on the operation's id are the server's, not a copy of them.
 */
export async function sendQueued(item: QueuedItem): Promise<SendResult> {
	const body = new FormData();
	for (const [name, value] of item.fields) body.append(name, value);
	try {
		const response = await fetch(resolve('/ajouter'), {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
			// A signed-out visitor is redirected to the login page: do not follow it to its HTML.
			redirect: 'manual'
		});
		if (response.type === 'opaqueredirect') return { kind: 'login' };
		// A refusal comes with its own HTTP status (400) and a JSON body: read the body whatever the
		// status, and treat only what is not a form action result (proxy page, empty body) as no answer.
		return classifyOutcome(deserialize(await response.text()) as ActionOutcome);
	} catch {
		// Offline, tunnel down, or an answer that is not a form action result.
		return { kind: 'network' };
	}
}
