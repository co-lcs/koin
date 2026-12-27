import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { emitTransactionSaved } from '../events.js';
import { accountMembers, accounts, transactions, users } from '../db/schema.js';
import { canAssign, listCategories } from '../categories/service.js';
import { validPercents } from '#lib/shares.js';
import { isCoMember, writeShares } from './shares.js';
import type { AccountInput, SettlementInput, TransactionInput } from './validation.js';

/**
 * Every function takes the authenticated user's id and only ever touches accounts they are a member
 * of. Never add a query on these tables without going through `memberOf`.
 */
// Columns are qualified by hand: Drizzle omits the table name in single-table selects, which would
// make `id` mean the inner table's column inside the subqueries below.
const ACCOUNT_ID = sql.raw('"accounts"."id"');
const INITIAL = sql.raw('"accounts"."initial_balance"');

const memberOf = (userId: string) =>
	sql`${ACCOUNT_ID} in (select account_id from account_members where user_id = ${userId})`;

/** Balance in cents: initial balance + income - expenses - outgoing transfers + incoming transfers. */
const balance = sql<number>`(${INITIAL}
	+ coalesce((select sum(case when t.kind = 'income' then t.amount else -t.amount end)
		from transactions t where t.account_id = ${ACCOUNT_ID}), 0)
	+ coalesce((select sum(t.amount) from transactions t where t.to_account_id = ${ACCOUNT_ID}), 0))::bigint`.mapWith(
	Number
);

export type AccountView = {
	id: string;
	name: string;
	type: string;
	initialBalance: number;
	balance: number;
	isOwner: boolean;
	archived: boolean;
	shared: boolean;
	/** `percent`: share of shared expenses, null when equal shares apply. */
	members: { id: string; displayName: string; percent: number | null }[];
};

export async function listAccounts(
	userId: string,
	opts: { archived?: boolean } = {}
): Promise<AccountView[]> {
	const rows = await db
		.select({
			id: accounts.id,
			name: accounts.name,
			type: accounts.type,
			ownerId: accounts.ownerId,
			initialBalance: accounts.initialBalance,
			archivedAt: accounts.archivedAt,
			balance
		})
		.from(accounts)
		.where(and(memberOf(userId), opts.archived ? sql`true` : isNull(accounts.archivedAt)))
		.orderBy(asc(accounts.position), asc(accounts.createdAt));
	if (rows.length === 0) return [];

	const members = await db
		.select({
			accountId: accountMembers.accountId,
			id: users.id,
			displayName: users.displayName,
			percent: accountMembers.sharePercent
		})
		.from(accountMembers)
		.innerJoin(users, eq(users.id, accountMembers.userId))
		.where(
			inArray(
				accountMembers.accountId,
				rows.map((r) => r.id)
			)
		)
		.orderBy(asc(users.displayName));

	return rows.map((r) => {
		const list = members
			.filter((m) => m.accountId === r.id)
			.map(({ id, displayName, percent }) => ({ id, displayName, percent }));
		return {
			id: r.id,
			name: r.name,
			type: r.type,
			initialBalance: r.initialBalance,
			balance: r.balance,
			isOwner: r.ownerId === userId,
			archived: r.archivedAt !== null,
			shared: list.length > 1,
			members: list
		};
	});
}

export async function getAccount(userId: string, id: string): Promise<AccountView | null> {
	const all = await listAccounts(userId, { archived: true });
	return all.find((a) => a.id === id) ?? null;
}

/** Users that can be added to a shared account (everyone active except the caller). */
export async function listShareableUsers(userId: string) {
	return db
		.select({ id: users.id, displayName: users.displayName })
		.from(users)
		.where(and(isNull(users.disabledAt), sql`${users.id} <> ${userId}`))
		.orderBy(asc(users.displayName));
}

async function validMemberIds(userId: string, ids: string[]): Promise<string[]> {
	const wanted = [...new Set(ids)].filter((id) => id !== userId);
	if (wanted.length === 0) return [];
	const found = await db
		.select({ id: users.id })
		.from(users)
		.where(and(inArray(users.id, wanted), isNull(users.disabledAt)));
	return found.map((u) => u.id);
}

/**
 * Percentage of each member, or null for equal shares. Undefined when the percentages given do not
 * cover exactly the members.
 */
function resolvePercents(
	memberIds: string[],
	shares: AccountInput['shares']
): Map<string, number> | null | undefined {
	if (!shares || Object.keys(shares).length === 0 || memberIds.length < 2) return null;
	const keys = Object.keys(shares);
	if (keys.length !== memberIds.length || !memberIds.every((id) => id in shares)) return undefined;
	return validPercents(Object.values(shares)) ? new Map(Object.entries(shares)) : undefined;
}

export const BAD_SHARES = 'Indique la part de chaque membre, pour 100 % au total.';

export async function createAccount(userId: string, input: AccountInput): Promise<SaveResult> {
	const members = await validMemberIds(userId, input.memberIds);
	const percents = resolvePercents([userId, ...members], input.shares);
	if (percents === undefined) return { ok: false, error: BAD_SHARES };
	return db.transaction(async (tx) => {
		const [{ next }] = await tx
			.select({ next: sql<number>`coalesce(max(${accounts.position}), -1) + 1`.mapWith(Number) })
			.from(accounts)
			.where(memberOf(userId));
		const [row] = await tx
			.insert(accounts)
			.values({
				ownerId: userId,
				name: input.name,
				type: input.type,
				initialBalance: input.initialBalance,
				position: next
			})
			.returning({ id: accounts.id });
		await tx.insert(accountMembers).values(
			[userId, ...members].map((uid) => ({
				accountId: row.id,
				userId: uid,
				sharePercent: percents?.get(uid) ?? null
			}))
		);
		return { ok: true as const, id: row.id };
	});
}

export const NOT_OWNER = 'Seul le propriétaire peut modifier ce compte.';

/** Owner only. */
export async function updateAccount(
	userId: string,
	id: string,
	input: AccountInput
): Promise<SaveResult> {
	const members = await validMemberIds(userId, input.memberIds);
	const percents = resolvePercents([userId, ...members], input.shares);
	if (percents === undefined) return { ok: false, error: BAD_SHARES };
	return db.transaction(async (tx) => {
		const updated = await tx
			.update(accounts)
			.set({ name: input.name, type: input.type, initialBalance: input.initialBalance })
			.where(and(eq(accounts.id, id), eq(accounts.ownerId, userId)))
			.returning({ id: accounts.id });
		if (updated.length === 0) return { ok: false as const, error: NOT_OWNER };
		await tx.delete(accountMembers).where(eq(accountMembers.accountId, id));
		await tx.insert(accountMembers).values(
			[userId, ...members].map((uid) => ({
				accountId: id,
				userId: uid,
				sharePercent: percents?.get(uid) ?? null
			}))
		);
		return { ok: true as const, id };
	});
}

export async function setArchived(userId: string, id: string, archived: boolean): Promise<boolean> {
	const rows = await db
		.update(accounts)
		.set({ archivedAt: archived ? new Date() : null })
		.where(and(eq(accounts.id, id), eq(accounts.ownerId, userId)))
		.returning({ id: accounts.id });
	return rows.length > 0;
}

/** Tags already used on accounts the user belongs to, most frequent first. */
export async function listTags(userId: string): Promise<string[]> {
	const rows = await db.execute<{ tag: string }>(sql`
		select tag from transactions t, unnest(t.tags) as tag
		where t.account_id in (select account_id from account_members where user_id = ${userId})
		group by tag
		order by count(*) desc, tag
		limit 100`);
	return rows.map((r) => r.tag);
}

export type TransactionView = {
	id: string;
	kind: 'expense' | 'income' | 'transfer' | 'settlement';
	amount: number;
	/** Signed cents seen from the account the list is about. */
	signed: number;
	occurredOn: string;
	note: string | null;
	tags: string[];
	accountId: string;
	toAccountId: string | null;
	otherAccountName: string | null;
	/** Settlement only: who was paid back. */
	counterpartyName: string | null;
	/** Null when there is none, or when it is private to another member. */
	categoryLabel: string | null;
	authorName: string;
};

export async function listTransactions(
	userId: string,
	accountId: string,
	limit = 30
): Promise<TransactionView[] | null> {
	const [allowed] = await db
		.select({ id: accounts.id })
		.from(accounts)
		.where(and(eq(accounts.id, accountId), memberOf(userId)));
	if (!allowed) return null;

	const rows = await db
		.select({
			id: transactions.id,
			kind: transactions.kind,
			amount: transactions.amount,
			occurredOn: transactions.occurredOn,
			note: transactions.note,
			tags: transactions.tags,
			accountId: transactions.accountId,
			toAccountId: transactions.toAccountId,
			categoryId: transactions.categoryId,
			counterpartyId: transactions.counterpartyId,
			authorName: users.displayName
		})
		.from(transactions)
		.innerJoin(users, eq(users.id, transactions.createdBy))
		.where(or(eq(transactions.accountId, accountId), eq(transactions.toAccountId, accountId)))
		.orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
		.limit(limit);

	// Names of the other side of a transfer, only for accounts the user belongs to.
	const mine = new Map((await listAccounts(userId, { archived: true })).map((a) => [a.id, a.name]));
	const visible = new Map(
		(await listCategories(userId, { archived: true })).map((c) => [c.id, c.label])
	);
	const counterpartyIds = [
		...new Set(rows.flatMap((r) => (r.counterpartyId ? [r.counterpartyId] : [])))
	];
	const counterparties = new Map(
		counterpartyIds.length === 0
			? []
			: (
					await db
						.select({ id: users.id, displayName: users.displayName })
						.from(users)
						.where(inArray(users.id, counterpartyIds))
				).map((u) => [u.id, u.displayName])
	);
	return rows.map(({ categoryId, counterpartyId, ...r }) => {
		const incoming = r.toAccountId === accountId;
		const other = incoming ? r.accountId : r.toAccountId;
		return {
			...r,
			signed: incoming || r.kind === 'income' ? r.amount : -r.amount,
			otherAccountName: other ? (mine.get(other) ?? 'Autre compte') : null,
			counterpartyName: counterpartyId ? (counterparties.get(counterpartyId) ?? 'Membre') : null,
			categoryLabel: categoryId ? (visible.get(categoryId) ?? null) : null
		};
	});
}

/**
 * Visible to a member of either side. `editable` requires membership of every account it touches:
 * changing a transfer changes both balances.
 */
export async function getTransaction(userId: string, id: string) {
	const [row] = await db
		.select()
		.from(transactions)
		.where(
			and(
				eq(transactions.id, id),
				sql`(${transactions.accountId} in (select account_id from account_members where user_id = ${userId})
					or ${transactions.toAccountId} in (select account_id from account_members where user_id = ${userId}))`
			)
		);
	if (!row) return null;
	const mine = await db
		.select({ id: accountMembers.accountId })
		.from(accountMembers)
		.where(eq(accountMembers.userId, userId));
	const ids = new Set(mine.map((m) => m.id));
	const editable = ids.has(row.accountId) && (!row.toAccountId || ids.has(row.toAccountId));
	const [other] = row.counterpartyId
		? await db
				.select({ name: users.displayName })
				.from(users)
				.where(eq(users.id, row.counterpartyId))
		: [];
	return { ...row, editable, counterpartyName: other?.name ?? null };
}

/** The user must be a member of every account the transaction touches, and none may be archived. */
export async function canUse(userId: string, accountIds: string[]): Promise<boolean> {
	const ids = [...new Set(accountIds)];
	const rows = await db
		.select({ id: accounts.id })
		.from(accounts)
		.where(and(inArray(accounts.id, ids), isNull(accounts.archivedAt), memberOf(userId)));
	return rows.length === ids.length;
}

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };
export const NOT_ALLOWED = 'Compte introuvable.';
export const SETTLEMENT_FIXED = 'Un remboursement ne se modifie pas : supprime-le et refais-le.';
export const NO_CATEGORY = 'Catégorie introuvable.';
export const NOT_EDITABLE =
	'Seul un membre des deux comptes peut modifier ou supprimer ce virement.';

/** Idempotent when `input.id` is given: sending the same transaction twice creates it once. */
export async function createTransaction(
	userId: string,
	input: TransactionInput
): Promise<SaveResult> {
	const touched = input.toAccountId ? [input.accountId, input.toAccountId] : [input.accountId];
	if (!(await canUse(userId, touched))) return { ok: false, error: NOT_ALLOWED };
	const { categoryId } = input;
	if (categoryId === 'keep' || (categoryId && !(await canAssign(userId, categoryId, input.kind))))
		return { ok: false, error: NO_CATEGORY };

	const values = {
		...(input.id ? { id: input.id } : {}),
		accountId: input.accountId,
		toAccountId: input.toAccountId,
		kind: input.kind,
		categoryId,
		amount: input.amount,
		occurredOn: input.occurredOn,
		note: input.note,
		tags: input.tags,
		createdBy: userId
	};
	const row = await db.transaction(async (tx) => {
		const [inserted] = await tx
			.insert(transactions)
			.values(values)
			.onConflictDoNothing({ target: transactions.id })
			.returning({ id: transactions.id });
		if (inserted) await writeShares(tx, { ...input, id: inserted.id });
		return inserted;
	});
	if (row) {
		emitTransactionSaved({ id: row.id, origin: 'manual', created: true });
		return { ok: true, id: row.id };
	}

	// Same id already stored: a retry by its author succeeds; anyone else learns nothing.
	const existing = input.id ? await getTransaction(userId, input.id) : null;
	if (existing && existing.createdBy === userId) return { ok: true, id: existing.id };
	return { ok: false, error: 'Opération déjà enregistrée.' };
}

/**
 * Category to store when something is edited, or undefined when the requested one is not allowed.
 * An unchanged category stays, even archived or private to another member. It cannot survive a
 * change of kind, since a category is either for expenses or for income.
 */
export async function resolveCategory(
	userId: string,
	input: TransactionInput,
	current: { kind: string; categoryId: string | null }
): Promise<string | null | undefined> {
	const sameKind = input.kind === current.kind;
	const { categoryId } = input;
	if (categoryId === 'keep') return sameKind ? current.categoryId : null;
	if (!categoryId || (sameKind && categoryId === current.categoryId)) return categoryId;
	return (await canAssign(userId, categoryId, input.kind)) ? categoryId : undefined;
}

export async function updateTransaction(
	userId: string,
	id: string,
	input: TransactionInput
): Promise<SaveResult> {
	const current = await getTransaction(userId, id);
	if (!current) return { ok: false, error: 'Opération introuvable.' };
	if (!current.editable) return { ok: false, error: NOT_EDITABLE };
	if (current.kind === 'settlement') return { ok: false, error: SETTLEMENT_FIXED };
	const touched = input.toAccountId ? [input.accountId, input.toAccountId] : [input.accountId];
	if (!(await canUse(userId, touched))) return { ok: false, error: NOT_ALLOWED };

	const categoryId = await resolveCategory(userId, input, current);
	if (categoryId === undefined) return { ok: false, error: NO_CATEGORY };
	await db.transaction(async (tx) => {
		await tx
			.update(transactions)
			.set({
				accountId: input.accountId,
				toAccountId: input.toAccountId,
				kind: input.kind,
				categoryId,
				amount: input.amount,
				occurredOn: input.occurredOn,
				note: input.note,
				tags: input.tags,
				updatedAt: new Date()
			})
			.where(eq(transactions.id, id));
		await writeShares(tx, { ...input, id });
	});
	emitTransactionSaved({ id, origin: 'manual', created: false });
	return { ok: true, id };
}

export async function deleteTransaction(userId: string, id: string): Promise<SaveResult> {
	const current = await getTransaction(userId, id);
	if (!current) return { ok: false, error: 'Opération introuvable.' };
	if (!current.editable) return { ok: false, error: NOT_EDITABLE };
	await db.delete(transactions).where(eq(transactions.id, id));
	return { ok: true, id };
}

export const NOT_A_MEMBER = 'Cette personne ne partage aucun compte avec toi.';

/**
 * Money the user pays back to another member. Recorded on one account of the payer only: the
 * receiver's accounts are never touched (they may not even be visible to the payer).
 */
export async function createSettlement(
	userId: string,
	input: SettlementInput
): Promise<SaveResult> {
	if (input.counterpartyId === userId) return { ok: false, error: NOT_A_MEMBER };
	if (!(await canUse(userId, [input.accountId]))) return { ok: false, error: NOT_ALLOWED };
	if (!(await isCoMember(userId, input.counterpartyId))) return { ok: false, error: NOT_A_MEMBER };
	const [row] = await db
		.insert(transactions)
		.values({
			...(input.id ? { id: input.id } : {}),
			accountId: input.accountId,
			kind: 'settlement',
			counterpartyId: input.counterpartyId,
			amount: input.amount,
			occurredOn: input.occurredOn,
			note: input.note,
			createdBy: userId
		})
		.onConflictDoNothing({ target: transactions.id })
		.returning({ id: transactions.id });
	if (row) {
		emitTransactionSaved({ id: row.id, origin: 'settlement', created: true });
		return { ok: true, id: row.id };
	}
	const existing = input.id ? await getTransaction(userId, input.id) : null;
	if (existing && existing.createdBy === userId) return { ok: true, id: existing.id };
	return { ok: false, error: 'Opération déjà enregistrée.' };
}
