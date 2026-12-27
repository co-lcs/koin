import type { OutboxStore, QueuedItem } from './sync.js';

/** The queue of operations entered offline, kept in IndexedDB so it survives closing the app. */
const DB_NAME = 'koin-offline';
const STORE = 'outbox';

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const request = work(db.transaction(STORE, mode).objectStore(STORE));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	} finally {
		db.close();
	}
}

export const idbOutbox: OutboxStore = {
	list: () => run('readonly', (s) => s.getAll() as IDBRequest<QueuedItem[]>),
	put: async (item) => void (await run('readwrite', (s) => s.put(item))),
	remove: async (id) => void (await run('readwrite', (s) => s.delete(id)))
};

/** Whether this browser can keep a queue at all (some private modes cannot). */
export const outboxAvailable = () => typeof indexedDB !== 'undefined';
