/**
 * Sending what was entered offline. Pure logic: the storage and the network are passed in, so the
 * algorithm is tested without a browser (see `outbox.ts` and `send.ts` for the real ones).
 */

/** An operation waiting to be sent: the fields of the add form, in order, duplicates included. */
export type QueuedItem = {
	/** The operation's UUID: sending it twice creates it once (ADR 0007). */
	id: string;
	/** Who entered it: the queue outlives a sign-out, and must never be sent as someone else. */
	userId: string;
	fields: [string, string][];
	createdAt: number;
	state: 'pending' | 'rejected';
	/** Why the server refused it, for `rejected` items. */
	error?: string;
};

export interface OutboxStore {
	list(): Promise<QueuedItem[]>;
	put(item: QueuedItem): Promise<void>;
	remove(id: string): Promise<void>;
}

export type SendResult =
	| { kind: 'sent' }
	/** The server understood and refused: retrying would give the same answer. */
	| { kind: 'rejected'; message: string }
	/** The session is over: keep everything and ask to sign in again. */
	| { kind: 'login' }
	/** No usable answer (offline, server down): keep everything and try later. */
	| { kind: 'network' };

export type DrainReport = {
	sent: number;
	rejected: number;
	/** Why the pass stopped before the end, if it did. */
	stoppedBy: 'network' | 'login' | null;
};

/** The queue as one user sees it: other people's items on the same device stay untouched and unseen. */
export function forUser(store: OutboxStore, userId: string): OutboxStore {
	return {
		list: async () => (await store.list()).filter((i) => i.userId === userId),
		put: (item) => store.put(item),
		remove: (id) => store.remove(id)
	};
}

/** Pending items in the order they were entered. */
export const pendingInOrder = (items: QueuedItem[]) =>
	items.filter((i) => i.state === 'pending').sort((a, b) => a.createdAt - b.createdAt);

/** One pass over the queue, one item at a time, oldest first. */
export async function drainOutbox(
	store: OutboxStore,
	send: (item: QueuedItem) => Promise<SendResult>
): Promise<DrainReport> {
	const report: DrainReport = { sent: 0, rejected: 0, stoppedBy: null };
	for (const item of pendingInOrder(await store.list())) {
		const result = await send(item);
		if (result.kind === 'sent') {
			await store.remove(item.id);
			report.sent++;
		} else if (result.kind === 'rejected') {
			await store.put({ ...item, state: 'rejected', error: result.message });
			report.rejected++;
		} else {
			// Later items may depend on this one (same account, same day): keep the order.
			report.stoppedBy = result.kind;
			break;
		}
	}
	return report;
}

/**
 * Wraps a drain so that two triggers (network back, tab shown…) never send at the same time. A
 * trigger arriving during a pass asks for one more pass afterwards, so nothing is missed.
 */
export function singleFlight<T>(run: () => Promise<T>): () => Promise<T> {
	let running: Promise<T> | null = null;
	let again = false;
	const loop = async (): Promise<T> => {
		let last = await run();
		while (again) {
			again = false;
			last = await run();
		}
		return last;
	};
	return () => {
		if (running) {
			again = true;
			return running;
		}
		running = loop().finally(() => (running = null));
		return running;
	};
}

/** The result of a form action, as SvelteKit's `deserialize` returns it. */
export type ActionOutcome =
	| { type: 'success' }
	| { type: 'redirect'; location: string }
	| { type: 'failure'; data?: { error?: unknown } }
	| { type: 'error' };

/** Turns what the server answered into what the queue does next. */
export function classifyOutcome(outcome: ActionOutcome): SendResult {
	switch (outcome.type) {
		case 'success':
			return { kind: 'sent' };
		case 'redirect':
			// The guard sends a signed-out visitor to the login page.
			return outcome.location.startsWith('/login') ? { kind: 'login' } : { kind: 'sent' };
		case 'failure': {
			const error = outcome.data?.error;
			return {
				kind: 'rejected',
				message: typeof error === 'string' ? error : 'Opération refusée.'
			};
		}
		default:
			// A server error is not the operation's fault: keep it and try again.
			return { kind: 'network' };
	}
}
