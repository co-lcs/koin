import { logger } from './logger.js';

/**
 * What happened to an operation, announced after it is stored. The accounts code emits, the
 * notifications code listens: neither imports the other, and a failing listener never affects the
 * operation that was just saved.
 */
export type TransactionEvent = {
	id: string;
	origin: 'manual' | 'recurrence' | 'settlement';
	/** False for an edit. */
	created: boolean;
};

type Listener = (event: TransactionEvent) => Promise<void> | void;
const listeners: Listener[] = [];

export const onTransactionSaved = (listener: Listener) => void listeners.push(listener);

export function emitTransactionSaved(event: TransactionEvent): void {
	for (const listener of listeners)
		// Only the id is logged: errors from the database quote amounts and notes.
		Promise.resolve()
			.then(() => listener(event))
			.catch((e) =>
				logger.error({ transactionId: event.id, name: (e as Error)?.name }, 'listener failed')
			);
}
