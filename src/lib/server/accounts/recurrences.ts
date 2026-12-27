import { and, asc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { todayParis } from '#lib/dates.js';
import { nextFrom, occurrence, type RecurrenceUnit } from '#lib/recurrence.js';
import { listCategories, canAssign } from '../categories/service.js';
import { db } from '../db/index.js';
import { emitTransactionSaved } from '../events.js';
import { accountMembers, accounts, recurrences, transactions, users } from '../db/schema.js';
import { logger } from '../logger.js';
import {
	canUse,
	listAccounts,
	NO_CATEGORY,
	NOT_ALLOWED,
	resolveCategory,
	type SaveResult
} from './service.js';
import { writeShares } from './shares.js';
import type { ScheduleInput, TransactionInput } from './validation.js';

type Row = typeof recurrences.$inferSelect;
type Schedule = ScheduleInput & { repeat: RecurrenceUnit };
type Executor = Pick<typeof db, 'select'>;

const NOT_FOUND = 'Récurrence introuvable.';
export const NOT_EDITABLE = 'Seul un membre des deux comptes peut modifier ce virement récurrent.';

const touched = (r: { accountId: string; toAccountId: string | null }) =>
	r.toAccountId ? [r.accountId, r.toAccountId] : [r.accountId];

/**
 * Suspended when one of its accounts is archived, or when no active user belongs to all of them
 * (nobody could stop it). Due dates then pass without creating anything.
 */
async function isSuspended(tx: Executor, row: Row): Promise<boolean> {
	const ids = touched(row);
	const open = await tx
		.select({ id: accounts.id })
		.from(accounts)
		.where(and(inArray(accounts.id, ids), isNull(accounts.archivedAt)));
	if (open.length < ids.length) return true;
	const someone = await tx
		.select({ id: users.id })
		.from(users)
		.innerJoin(accountMembers, eq(accountMembers.userId, users.id))
		.where(and(isNull(users.disabledAt), inArray(accountMembers.accountId, ids)))
		.groupBy(users.id)
		.having(sql`count(*) = ${ids.length}`)
		.limit(1);
	return someone.length === 0;
}

const isDue = (r: Pick<Row, 'nextOn' | 'endOn'>, today: string) =>
	r.nextOn <= today && (!r.endOn || r.nextOn <= r.endOn);

/** The row lock and the single database transaction make each occurrence created exactly once. */
async function generateOne(id: string, today: string): Promise<void> {
	const made: string[] = [];
	await db.transaction(async (tx) => {
		const [row] = await tx.select().from(recurrences).where(eq(recurrences.id, id)).for('update');
		if (!row || !isDue(row, today)) return;
		const suspended = await isSuspended(tx, row);
		let { nextIndex, nextOn } = row;
		while (isDue({ nextOn, endOn: row.endOn }, today)) {
			if (!suspended) {
				const [created] = await tx
					.insert(transactions)
					.values({
						accountId: row.accountId,
						toAccountId: row.toAccountId,
						kind: row.kind,
						categoryId: row.categoryId,
						amount: row.amount,
						occurredOn: nextOn,
						note: row.note,
						tags: row.tags,
						createdBy: row.createdBy
					})
					.returning({ id: transactions.id });
				made.push(created.id);
				await writeShares(tx, {
					id: created.id,
					accountId: row.accountId,
					kind: row.kind,
					amount: row.amount,
					solo: row.solo
				});
			}
			nextOn = occurrence(row, ++nextIndex);
		}
		await tx.update(recurrences).set({ nextIndex, nextOn }).where(eq(recurrences.id, id));
	});
	// Announced once stored. A catch-up after downtime can create many: one alert each is enough.
	for (const created of made)
		emitTransactionSaved({ id: created, origin: 'recurrence', created: true });
}

/** Creates every operation that has become due, including those missed while the app was down. */
export async function generateDue(today = todayParis()): Promise<void> {
	// Only the id and the error code are logged: database errors quote amounts and notes.
	const report = (e: unknown, recurrenceId?: string) =>
		logger.error(
			{ recurrenceId, dbCode: (e as { cause?: { code?: string } }).cause?.code },
			'recurrence generation failed'
		);
	try {
		const due = await db
			.select({ id: recurrences.id })
			.from(recurrences)
			.where(
				and(
					lte(recurrences.nextOn, today),
					or(isNull(recurrences.endOn), lte(recurrences.nextOn, recurrences.endOn))
				)
			);
		for (const { id } of due) await generateOne(id, today).catch((e) => report(e, id));
	} catch (e) {
		report(e);
	}
}

/**
 * Schedules the repetition of `input`. The operation dated today or earlier is recorded by the
 * caller, so the schedule starts after it, and never before today. Idempotent on `input.id`.
 */
export async function createRecurrence(
	userId: string,
	input: TransactionInput,
	schedule: Schedule,
	today = todayParis()
): Promise<SaveResult> {
	if (!(await canUse(userId, touched(input)))) return { ok: false, error: NOT_ALLOWED };
	const { categoryId } = input;
	if (categoryId === 'keep' || (categoryId && !(await canAssign(userId, categoryId, input.kind))))
		return { ok: false, error: NO_CATEGORY };

	const base = { startOn: input.occurredOn, unit: schedule.repeat, every: schedule.every };
	const next = nextFrom(base, input.occurredOn > today ? 0 : 1, today);
	const id = input.id ?? crypto.randomUUID();
	await db
		.insert(recurrences)
		.values({
			...base,
			id,
			accountId: input.accountId,
			toAccountId: input.toAccountId,
			kind: input.kind,
			categoryId,
			amount: input.amount,
			note: input.note,
			tags: input.tags,
			solo: input.solo,
			nextIndex: next.index,
			nextOn: next.date,
			endOn: schedule.endOn ?? null,
			createdBy: userId
		})
		.onConflictDoNothing({ target: recurrences.id });
	return { ok: true, id };
}

const memberAccountIds = async (tx: Executor, userId: string) =>
	new Set(
		(
			await tx
				.select({ id: accountMembers.accountId })
				.from(accountMembers)
				.where(eq(accountMembers.userId, userId))
		).map((m) => m.id)
	);

/** Same rules as transactions: seen from either side, changed only by a member of both. */
function rights(row: Row, mine: Set<string>) {
	const ids = touched(row);
	return { visible: ids.some((i) => mine.has(i)), editable: ids.every((i) => mine.has(i)) };
}

export type RecurrenceView = Row & {
	editable: boolean;
	suspended: boolean;
	finished: boolean;
	accountName: string;
	toAccountName: string | null;
	/** Null when there is none, or when it is private to another member. */
	categoryLabel: string | null;
};

export async function listRecurrences(userId: string): Promise<RecurrenceView[]> {
	const mine = await memberAccountIds(db, userId);
	if (mine.size === 0) return [];
	const rows = await db
		.select()
		.from(recurrences)
		.where(
			or(inArray(recurrences.accountId, [...mine]), inArray(recurrences.toAccountId, [...mine]))
		)
		.orderBy(asc(recurrences.nextOn), asc(recurrences.createdAt));
	const names = new Map(
		(await listAccounts(userId, { archived: true })).map((a) => [a.id, a.name])
	);
	const labels = new Map(
		(await listCategories(userId, { archived: true })).map((c) => [c.id, c.label])
	);
	const name = (id: string) => names.get(id) ?? 'Autre compte';
	return Promise.all(
		rows.map(async (r) => ({
			...r,
			editable: rights(r, mine).editable,
			suspended: await isSuspended(db, r),
			finished: !!r.endOn && r.nextOn > r.endOn,
			accountName: name(r.accountId),
			toAccountName: r.toAccountId ? name(r.toAccountId) : null,
			categoryLabel: r.categoryId ? (labels.get(r.categoryId) ?? null) : null
		}))
	);
}

export async function getRecurrence(userId: string, id: string): Promise<RecurrenceView | null> {
	return (await listRecurrences(userId)).find((r) => r.id === id) ?? null;
}

/**
 * `input.occurredOn` is the next due date. Changing it or the frequency restarts the count from it.
 * Past operations are untouched, and nothing is ever created before today.
 */
export async function updateRecurrence(
	userId: string,
	id: string,
	input: TransactionInput,
	schedule: Schedule,
	today = todayParis()
): Promise<SaveResult> {
	// Whatever is already due is created with the old values first.
	await generateDue(today);
	const current = await getRecurrence(userId, id);
	if (!current) return { ok: false, error: NOT_FOUND };
	if (!current.editable) return { ok: false, error: NOT_EDITABLE };
	if (!(await canUse(userId, touched(input)))) return { ok: false, error: NOT_ALLOWED };
	const categoryId = await resolveCategory(userId, input, current);
	if (categoryId === undefined) return { ok: false, error: NO_CATEGORY };

	const rescheduled =
		input.occurredOn !== current.nextOn ||
		schedule.repeat !== current.unit ||
		schedule.every !== current.every;
	if (rescheduled && input.occurredOn < today)
		return { ok: false, error: 'La prochaine échéance ne peut pas être dans le passé.' };
	const base = {
		startOn: rescheduled ? input.occurredOn : current.startOn,
		unit: schedule.repeat,
		every: schedule.every
	};
	const next = nextFrom(base, rescheduled ? 0 : current.nextIndex, today);

	const updated = await db
		.update(recurrences)
		.set({
			...base,
			accountId: input.accountId,
			toAccountId: input.toAccountId,
			kind: input.kind,
			categoryId,
			amount: input.amount,
			note: input.note,
			tags: input.tags,
			nextIndex: next.index,
			nextOn: next.date,
			endOn: schedule.endOn ?? null
		})
		// Refused if a due date was generated meanwhile: saving would create it a second time.
		.where(and(eq(recurrences.id, id), eq(recurrences.nextIndex, current.nextIndex)))
		.returning({ id: recurrences.id });
	if (updated.length === 0)
		return { ok: false, error: 'La récurrence vient de changer, réessaie.' };
	await generateDue(today);
	return { ok: true, id };
}

/** A suspended recurrence may be removed by anyone who sees it, since nobody may be able to edit. */
export async function deleteRecurrence(userId: string, id: string): Promise<SaveResult> {
	const current = await getRecurrence(userId, id);
	if (!current) return { ok: false, error: NOT_FOUND };
	if (!current.editable && !current.suspended) return { ok: false, error: NOT_EDITABLE };
	await db.delete(recurrences).where(eq(recurrences.id, id));
	return { ok: true, id };
}
