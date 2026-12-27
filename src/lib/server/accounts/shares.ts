import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { equalPercents, netDebts, splitAmount, type Weight } from '#lib/shares.js';
import { db } from '../db/index.js';
import { accountMembers, transactionShares, users } from '../db/schema.js';

/**
 * Shared expenses. Like `spending.ts`, nothing here returns a transaction: only totals per person
 * leave this module, since they include expenses on accounts the user may not see.
 */

type Tx = Pick<typeof db, 'select' | 'insert' | 'delete'>;

/** Percentages of an account: those stored, or equal shares when none was chosen. */
export async function accountWeights(tx: Pick<typeof db, 'select'>, accountId: string) {
	const rows = await tx
		.select({ userId: accountMembers.userId, percent: accountMembers.sharePercent })
		.from(accountMembers)
		.where(eq(accountMembers.accountId, accountId))
		.orderBy(asc(accountMembers.userId));
	if (rows.length < 2) return [];
	if (rows.every((r) => r.percent !== null))
		return rows.map((r): Weight => ({ userId: r.userId, percent: r.percent! }));
	return equalPercents(rows.map((r) => r.userId));
}

/**
 * Freezes who bears what for an expense, replacing any earlier split. Only an expense on an
 * account with several members is split, and not when it is marked personal (`solo`).
 */
export async function writeShares(
	tx: Tx,
	t: { id: string; accountId: string; kind: string; amount: number; solo: boolean }
): Promise<void> {
	await tx.delete(transactionShares).where(eq(transactionShares.transactionId, t.id));
	if (t.kind !== 'expense' || t.solo) return;
	const weights = await accountWeights(tx, t.accountId);
	if (weights.length === 0) return;
	await tx
		.insert(transactionShares)
		.values(splitAmount(t.amount, weights).map((s) => ({ transactionId: t.id, ...s })));
}

/** Whether the expense was split between the members (false: personal, or nobody to split with). */
export async function isSplit(transactionId: string): Promise<boolean> {
	const rows = await db
		.select({ n: sql<number>`count(*)`.mapWith(Number) })
		.from(transactionShares)
		.where(eq(transactionShares.transactionId, transactionId));
	return rows[0].n > 0;
}

export type Debt = { userId: string; displayName: string; amount: number };

/**
 * Position of the user with each member they share expenses with: positive = they owe the user,
 * negative = the user owes them. Counts every account the user is a member of.
 */
export async function listDebts(userId: string): Promise<Debt[]> {
	const shareRows = await db.execute<{ payer: string; debtor: string; total: string }>(sql`
		select t.created_by as payer, s.user_id as debtor, sum(s.amount) as total
		from transaction_shares s
		join transactions t on t.id = s.transaction_id
		where s.user_id <> t.created_by and (t.created_by = ${userId} or s.user_id = ${userId})
		group by 1, 2`);
	const settlementRows = await db.execute<{ from_id: string; to_id: string; total: string }>(sql`
		select created_by as from_id, counterparty_id as to_id, sum(amount) as total
		from transactions
		where kind = 'settlement' and (created_by = ${userId} or counterparty_id = ${userId})
		group by 1, 2`);
	const net = netDebts(
		userId,
		shareRows.map((r) => ({ payerId: r.payer, debtorId: r.debtor, amount: Number(r.total) })),
		settlementRows.map((r) => ({ fromId: r.from_id, toId: r.to_id, amount: Number(r.total) }))
	);
	if (net.length === 0) return [];
	const names = await db
		.select({ id: users.id, displayName: users.displayName })
		.from(users)
		.where(
			inArray(
				users.id,
				net.map((n) => n.userId)
			)
		);
	const byId = new Map(names.map((n) => [n.id, n.displayName]));
	return net.map((n) => ({ ...n, displayName: byId.get(n.userId) ?? 'Membre' }));
}

/** Members of an account the user belongs to, with their display name, for the split of a form. */
export async function listCoMembers(
	userId: string
): Promise<{ id: string; displayName: string }[]> {
	return db
		.selectDistinct({ id: users.id, displayName: users.displayName })
		.from(accountMembers)
		.innerJoin(users, eq(users.id, accountMembers.userId))
		.where(
			and(
				sql`${accountMembers.accountId} in (select account_id from account_members where user_id = ${userId})`,
				sql`${users.id} <> ${userId}`
			)
		)
		.orderBy(asc(users.displayName));
}

/** Only someone the user shares an account with can be paid back. */
export async function isCoMember(userId: string, otherId: string): Promise<boolean> {
	return (await listCoMembers(userId)).some((m) => m.id === otherId);
}
