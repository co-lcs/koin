import { currentMonth, getBudget } from '../budget/service.js';
import { envelopeAudience } from '../categories/service.js';
import { transactionFacts } from '../accounts/notify-facts.js';
import { onTransactionSaved, type TransactionEvent } from '../events.js';
import {
	envelopeOverMessage,
	recurrenceMessage,
	settlementMessage,
	sharedExpenseMessage
} from '#lib/push.js';
import { pushEnabled } from './config.js';
import { notify } from './service.js';

/**
 * Who is told what. A notification only mentions what its recipient may see:
 * - a shared expense and a repayment go to members of the account / the person repaid, and name
 *   only the author, the amount and the note (never the category or the account);
 * - an envelope alert goes to the members of that envelope.
 */
async function handle(event: TransactionEvent) {
	if (!pushEnabled) return;
	const f = await transactionFacts(event.id);
	if (!f) return;

	if (event.origin === 'recurrence') {
		await notify(f.createdBy, 'recurrenceCreated', recurrenceMessage(f.note, f.amount, f.kind));
	}
	if (event.origin === 'settlement' && f.counterpartyId) {
		await notify(f.counterpartyId, 'partnerActivity', settlementMessage(f.creatorName, f.amount));
	}
	if (event.origin === 'manual' && event.created && f.kind === 'expense' && f.split) {
		for (const id of f.memberIds)
			if (id !== f.createdBy)
				await notify(id, 'partnerActivity', sharedExpenseMessage(f.creatorName, f.amount, f.note));
	}
	if (f.kind === 'expense' && f.categoryId && f.occurredOn.slice(0, 7) === currentMonth())
		await checkEnvelope(f.categoryId);
}

/** One alert per envelope, person and month, the first time the envelope goes over its plan. */
async function checkEnvelope(categoryId: string) {
	const audience = await envelopeAudience(categoryId);
	if (!audience) return;
	const month = currentMonth();
	const key = [...audience.memberIds].sort().join(',');
	for (const userId of audience.memberIds) {
		const view = await getBudget(userId, month, audience.memberIds.length === 1 ? userId : key);
		const envelope = view.envelopes.find((e) => e.id === audience.rootId);
		// An envelope with nothing planned is not "over": there is no plan to exceed.
		if (
			envelope &&
			envelope.kind === 'expense' &&
			envelope.allocated > 0 &&
			envelope.spent > envelope.allocated
		)
			await notify(
				userId,
				'envelopeOver',
				envelopeOverMessage(envelope.name, envelope.spent, envelope.allocated),
				`${audience.rootId}:${month}`
			);
	}
}

export const registerNotifications = () => onTransactionSaved(handle);
