import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.js';
import { accountMembers, transactions, users } from '../db/schema.js';
import { isSplit } from './shares.js';

/**
 * What a notification needs to know about a stored operation. For the notifications code only:
 * it reads without a user, so it must decide itself who may be told what (see ADR 0017).
 */
export type TransactionFacts = {
	id: string;
	kind: string;
	amount: number;
	occurredOn: string;
	note: string;
	categoryId: string | null;
	createdBy: string;
	creatorName: string;
	counterpartyId: string | null;
	split: boolean;
	/** Active members of the account. */
	memberIds: string[];
};

export async function transactionFacts(id: string): Promise<TransactionFacts | null> {
	const [row] = await db
		.select({
			id: transactions.id,
			kind: transactions.kind,
			amount: transactions.amount,
			occurredOn: transactions.occurredOn,
			note: transactions.note,
			categoryId: transactions.categoryId,
			createdBy: transactions.createdBy,
			creatorName: users.displayName,
			counterpartyId: transactions.counterpartyId,
			accountId: transactions.accountId
		})
		.from(transactions)
		.innerJoin(users, eq(users.id, transactions.createdBy))
		.where(eq(transactions.id, id))
		.limit(1);
	if (!row) return null;
	const members = await db
		.select({ id: accountMembers.userId })
		.from(accountMembers)
		.innerJoin(users, eq(users.id, accountMembers.userId))
		.where(and(eq(accountMembers.accountId, row.accountId), isNull(users.disabledAt)));
	return {
		id: row.id,
		kind: row.kind,
		amount: row.amount,
		occurredOn: row.occurredOn,
		note: row.note ?? '',
		categoryId: row.categoryId,
		createdBy: row.createdBy,
		creatorName: row.creatorName,
		counterpartyId: row.counterpartyId,
		split: await isSplit(row.id),
		memberIds: members.map((m) => m.id)
	};
}
