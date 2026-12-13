import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { netBalances, suggestSettlements, type Debt } from '#lib/sharing.js';
import { db } from '../db/index.js';
import {
	accountMembers,
	accounts,
	settlements,
	transactionShares,
	transactions,
	users
} from '../db/schema.js';
import type { SettlementInput, SplitInput } from '../accounts/validation.js';

/**
 * Splitting only concerns accounts with several members. As elsewhere, every function takes the
 * authenticated user and answers "not found" for an account they do not belong to.
 */

type Tx = Pick<typeof db, 'select' | 'insert' | 'delete'>;

export async function memberIds(accountId: string, executor: Tx = db): Promise<string[]> {
	const rows = await executor
		.select({ id: accountMembers.userId })
		.from(accountMembers)
		.where(eq(accountMembers.accountId, accountId));
	return rows.map((r) => r.id);
}

export const BAD_SPLIT = 'Répartition invalide : les personnes doivent être membres du compte.';

/**
 * The split to store: null when the operation is not split (not an expense, or an account with a
 * single member), 'invalid' when someone in it is not a member of the account.
 */
export async function normaliseSplit(
	accountId: string,
	kind: string,
	split: SplitInput | null
): Promise<SplitInput | null | 'invalid'> {
	if (!split || kind !== 'expense') return null;
	const members = await memberIds(accountId);
	if (members.length < 2) return null;
	const allowed = new Set(members);
	if (!allowed.has(split.paidBy) || split.shares.some((s) => !allowed.has(s.userId)))
		return 'invalid';
	return split;
}

/** Replaces the stored split of a transaction (or removes it when `split` is null). */
export async function writeSplit(
	tx: Tx,
	transactionId: string,
	split: SplitInput | null
): Promise<void> {
	await tx.delete(transactionShares).where(eq(transactionShares.transactionId, transactionId));
	if (!split) return;
	await tx
		.insert(transactionShares)
		.values(split.shares.map((s) => ({ transactionId, userId: s.userId, amount: s.amount })));
}

/** The split of a transaction the caller has already been allowed to see. */
export async function getSplit(transactionId: string) {
	const [t] = await db
		.select({ paidBy: transactions.paidBy })
		.from(transactions)
		.where(eq(transactions.id, transactionId));
	const shares = await db
		.select({ userId: transactionShares.userId, amount: transactionShares.amount })
		.from(transactionShares)
		.where(eq(transactionShares.transactionId, transactionId));
	return { paidBy: t?.paidBy ?? null, shares };
}

export type SharedAccount = {
	members: { id: string; displayName: string; net: number }[];
	suggestions: (Debt & { fromName: string; toName: string })[];
	history: {
		id: string;
		fromName: string;
		toName: string;
		amount: number;
		occurredOn: string;
	}[];
};

/** Who owes what on an account with several members; null for any other account. */
export async function sharedAccount(
	userId: string,
	accountId: string
): Promise<SharedAccount | null> {
	const [allowed] = await db
		.select({ id: accounts.id })
		.from(accounts)
		.where(
			and(
				eq(accounts.id, accountId),
				sql`${accounts.id} in (select account_id from account_members where user_id = ${userId})`
			)
		);
	if (!allowed) return null;
	const members = await db
		.select({ id: users.id, displayName: users.displayName })
		.from(accountMembers)
		.innerJoin(users, eq(users.id, accountMembers.userId))
		.where(eq(accountMembers.accountId, accountId));
	if (members.length < 2) return null;

	const paid = await db
		.select({
			userId: transactions.paidBy,
			amount: sql<number>`sum(${transactions.amount})`.mapWith(Number)
		})
		.from(transactions)
		.where(
			and(
				eq(transactions.accountId, accountId),
				sql`${transactions.paidBy} is not null`,
				sql`exists (select 1 from transaction_shares s where s.transaction_id = ${transactions.id})`
			)
		)
		.groupBy(transactions.paidBy);
	const owed = await db
		.select({
			userId: transactionShares.userId,
			amount: sql<number>`sum(${transactionShares.amount})`.mapWith(Number)
		})
		.from(transactionShares)
		.innerJoin(transactions, eq(transactions.id, transactionShares.transactionId))
		.where(eq(transactions.accountId, accountId))
		.groupBy(transactionShares.userId);
	const done = await db
		.select()
		.from(settlements)
		.where(eq(settlements.accountId, accountId))
		.orderBy(desc(settlements.occurredOn), desc(settlements.createdAt));

	// People who left the account still appear while they are owed or owe something.
	const net = netBalances(
		paid.map((p) => ({ userId: p.userId!, amount: p.amount })),
		owed,
		done.map((s) => ({ from: s.fromUserId, to: s.toUserId, amount: s.amount }))
	);
	const ids = new Set([...members.map((m) => m.id), ...net.keys()]);
	const names = new Map(
		(
			await db
				.select({ id: users.id, displayName: users.displayName })
				.from(users)
				.where(inArray(users.id, [...ids]))
		).map((u) => [u.id, u.displayName])
	);
	const name = (id: string) => names.get(id) ?? 'Ancien membre';
	return {
		members: [...ids].map((id) => ({ id, displayName: name(id), net: net.get(id) ?? 0 })),
		suggestions: suggestSettlements(net).map((d) => ({
			...d,
			fromName: name(d.from),
			toName: name(d.to)
		})),
		history: done.map((s) => ({
			id: s.id,
			fromName: name(s.fromUserId),
			toName: name(s.toUserId),
			amount: s.amount,
			occurredOn: s.occurredOn
		}))
	};
}

export type SettleResult = { ok: true } | { ok: false; error: string };

export async function createSettlement(
	userId: string,
	accountId: string,
	input: SettlementInput
): Promise<SettleResult> {
	const members = await memberIds(accountId);
	if (!members.includes(userId)) return { ok: false, error: 'Compte introuvable.' };
	if (!members.includes(input.fromUserId) || !members.includes(input.toUserId))
		return { ok: false, error: 'Les deux personnes doivent être membres du compte.' };
	await db.insert(settlements).values({ accountId, ...input, createdBy: userId });
	return { ok: true };
}

export async function deleteSettlement(
	userId: string,
	accountId: string,
	id: string
): Promise<boolean> {
	if (!(await memberIds(accountId)).includes(userId)) return false;
	const rows = await db
		.delete(settlements)
		.where(and(eq(settlements.id, id), eq(settlements.accountId, accountId)))
		.returning({ id: settlements.id });
	return rows.length > 0;
}
