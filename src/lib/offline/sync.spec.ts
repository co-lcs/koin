import { describe, expect, it } from 'vitest';
import {
	classifyOutcome,
	drainOutbox,
	forUser,
	pendingInOrder,
	singleFlight,
	type OutboxStore,
	type QueuedItem,
	type SendResult
} from './sync.js';

const item = (id: string, createdAt: number, extra: Partial<QueuedItem> = {}): QueuedItem => ({
	id,
	userId: 'u1',
	fields: [['amount', '12,50']],
	createdAt,
	state: 'pending',
	...extra
});

function memoryStore(initial: QueuedItem[]): OutboxStore & { items: Map<string, QueuedItem> } {
	const items = new Map(initial.map((i) => [i.id, i]));
	return {
		items,
		list: async () => [...items.values()],
		put: async (i) => void items.set(i.id, i),
		remove: async (id) => void items.delete(id)
	};
}

describe('pendingInOrder', () => {
	it('keeps pending items only, oldest first', () => {
		const list = [item('b', 2), item('a', 1), item('c', 3, { state: 'rejected' })];
		expect(pendingInOrder(list).map((i) => i.id)).toEqual(['a', 'b']);
	});
});

describe('drainOutbox', () => {
	it('sends everything in order and empties the queue', async () => {
		const store = memoryStore([item('b', 2), item('a', 1)]);
		const order: string[] = [];
		const report = await drainOutbox(store, async (i) => (order.push(i.id), { kind: 'sent' }));
		expect(order).toEqual(['a', 'b']);
		expect(report).toEqual({ sent: 2, rejected: 0, stoppedBy: null });
		expect(store.items.size).toBe(0);
	});

	it('stops at the first network failure and keeps the rest, in order', async () => {
		const store = memoryStore([item('a', 1), item('b', 2), item('c', 3)]);
		const results: Record<string, SendResult> = {
			a: { kind: 'sent' },
			b: { kind: 'network' },
			c: { kind: 'sent' }
		};
		const tried: string[] = [];
		const report = await drainOutbox(store, async (i) => (tried.push(i.id), results[i.id]));
		expect(tried).toEqual(['a', 'b']);
		expect(report).toEqual({ sent: 1, rejected: 0, stoppedBy: 'network' });
		expect([...store.items.keys()]).toEqual(['b', 'c']);
	});

	it('marks a refused item and goes on with the others', async () => {
		const store = memoryStore([item('a', 1), item('b', 2)]);
		const report = await drainOutbox(store, async (i) =>
			i.id === 'a' ? { kind: 'rejected', message: 'Montant invalide.' } : { kind: 'sent' }
		);
		expect(report).toEqual({ sent: 1, rejected: 1, stoppedBy: null });
		expect(store.items.get('a')).toMatchObject({ state: 'rejected', error: 'Montant invalide.' });
		expect(store.items.has('b')).toBe(false);
	});

	it('keeps everything when the session is over', async () => {
		const store = memoryStore([item('a', 1), item('b', 2)]);
		const report = await drainOutbox(store, async () => ({ kind: 'login' }));
		expect(report.stoppedBy).toBe('login');
		expect(store.items.size).toBe(2);
		expect([...store.items.values()].every((i) => i.state === 'pending')).toBe(true);
	});

	it('does not send a refused item again', async () => {
		const store = memoryStore([item('a', 1, { state: 'rejected', error: 'x' })]);
		let calls = 0;
		await drainOutbox(store, async () => (calls++, { kind: 'sent' }));
		expect(calls).toBe(0);
		expect(store.items.size).toBe(1);
	});

	it('does nothing on an empty queue', async () => {
		expect(await drainOutbox(memoryStore([]), async () => ({ kind: 'sent' }))).toEqual({
			sent: 0,
			rejected: 0,
			stoppedBy: null
		});
	});
});

describe('forUser', () => {
	it('shows and sends only the items of that user, and leaves the others alone', async () => {
		const store = memoryStore([item('a', 1), item('b', 2, { userId: 'u2' })]);
		const mine = forUser(store, 'u1');
		expect((await mine.list()).map((i) => i.id)).toEqual(['a']);
		const sent: string[] = [];
		await drainOutbox(mine, async (i) => (sent.push(i.id), { kind: 'sent' }));
		expect(sent).toEqual(['a']);
		expect([...store.items.keys()]).toEqual(['b']);
	});
	it('shows nothing to a user with no items', async () => {
		expect(await forUser(memoryStore([item('a', 1)]), 'someone').list()).toEqual([]);
	});
});

describe('singleFlight', () => {
	it('never runs two passes at once, and runs one more pass when asked meanwhile', async () => {
		let active = 0;
		let peak = 0;
		let runs = 0;
		let release: () => void = () => {};
		const gate = () => new Promise<void>((r) => (release = r));
		const drain = singleFlight(async () => {
			runs++;
			active++;
			peak = Math.max(peak, active);
			await gate();
			active--;
			return runs;
		});

		const first = drain();
		const second = drain();
		const third = drain();
		expect(second).toBe(first);
		expect(third).toBe(first);
		release();
		await new Promise((r) => setTimeout(r));
		release();
		await first;
		expect(peak).toBe(1);
		// The triggers that came during the first pass are served by a single extra pass.
		expect(runs).toBe(2);
	});

	it('can run again once finished', async () => {
		let runs = 0;
		const drain = singleFlight(async () => ++runs);
		await drain();
		await drain();
		expect(runs).toBe(2);
	});
});

describe('classifyOutcome', () => {
	it('treats a success or a redirect to a page as sent', () => {
		expect(classifyOutcome({ type: 'success' })).toEqual({ kind: 'sent' });
		expect(classifyOutcome({ type: 'redirect', location: '/?compte=abc' })).toEqual({
			kind: 'sent'
		});
		expect(classifyOutcome({ type: 'redirect', location: '/recurrences' })).toEqual({
			kind: 'sent'
		});
	});
	it('treats a redirect to the login as a lost session', () => {
		expect(classifyOutcome({ type: 'redirect', location: '/login' })).toEqual({ kind: 'login' });
	});
	it('keeps the server’s reason when it refuses', () => {
		expect(classifyOutcome({ type: 'failure', data: { error: 'Compte introuvable.' } })).toEqual({
			kind: 'rejected',
			message: 'Compte introuvable.'
		});
		expect(classifyOutcome({ type: 'failure' })).toEqual({
			kind: 'rejected',
			message: 'Opération refusée.'
		});
	});
	it('retries later on a server error', () => {
		expect(classifyOutcome({ type: 'error' })).toEqual({ kind: 'network' });
	});
});
