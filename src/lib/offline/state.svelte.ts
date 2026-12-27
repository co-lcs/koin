import { invalidateAll } from '$app/navigation';
import { idbOutbox, outboxAvailable } from './outbox.js';
import { sendQueued } from './send.js';
import { drainOutbox, forUser, singleFlight, type QueuedItem } from './sync.js';

const RETRY_EVERY_MS = 30_000;

class OutboxState {
	items = $state<QueuedItem[]>([]);
	online = $state(true);
	/** The last pass stopped because the session is over. */
	needsLogin = $state(false);
	pending = $derived(this.items.filter((i) => i.state === 'pending').length);
	rejected = $derived(this.items.filter((i) => i.state === 'rejected'));
	waiting = $derived(
		this.items.filter((i) => i.state === 'pending').sort((a, b) => a.createdAt - b.createdAt)
	);
}

export const outbox = new OutboxState();

/** The signed-in user: the queue is shared by everyone using this browser (see `forUser`). */
let currentUser = '';
const mine = () => forUser(idbOutbox, currentUser);

export async function refresh(): Promise<void> {
	outbox.items = outboxAvailable()
		? await mine()
				.list()
				.catch(() => [])
		: [];
}

/** One pass at a time, in this tab (`singleFlight`) and across tabs (Web Locks when available). */
const pass = singleFlight(async () => {
	if (!navigator.onLine || !outboxAvailable()) return;
	const run = async () => {
		const report = await drainOutbox(mine(), sendQueued);
		outbox.needsLogin = report.stoppedBy === 'login';
		await refresh();
		if (report.sent > 0) await invalidateAll();
	};
	if (navigator.locks) await navigator.locks.request('koin-outbox', run);
	else await run();
});

export const sync = () => pass().catch(() => {});

/** Keeps an operation entered offline. Throws if this browser cannot store it. */
export async function enqueue(id: string, fields: [string, string][]): Promise<void> {
	if (!outboxAvailable()) throw new Error('indexeddb unavailable');
	await idbOutbox.put({ id, userId: currentUser, fields, createdAt: Date.now(), state: 'pending' });
	await refresh();
	if (navigator.onLine) void sync();
}

export async function discard(id: string): Promise<void> {
	await idbOutbox.remove(id);
	await refresh();
}

let started = false;

/** Call once from the root layout: follows the network and sends what the user left waiting. */
export function startOutbox(userId: string): () => void {
	if (started) return () => {};
	started = true;
	currentUser = userId;
	outbox.online = navigator.onLine;
	const up = () => {
		outbox.online = true;
		void sync();
	};
	const down = () => (outbox.online = false);
	const shown = () => document.visibilityState === 'visible' && void sync();
	addEventListener('online', up);
	addEventListener('offline', down);
	document.addEventListener('visibilitychange', shown);
	// Covers a network that comes back without the browser noticing.
	const timer = setInterval(() => outbox.pending > 0 && void sync(), RETRY_EVERY_MS);
	void refresh().then(sync);
	return () => {
		started = false;
		removeEventListener('online', up);
		removeEventListener('offline', down);
		document.removeEventListener('visibilitychange', shown);
		clearInterval(timer);
	};
}
