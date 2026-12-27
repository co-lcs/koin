import { sql } from 'drizzle-orm';
import { OTHER_KEY, OTHER_LABEL, type Slice } from '#lib/reports.js';
import { db } from '../db/index.js';

/**
 * Totals for the charts page. Like `spending.ts`, nothing here returns a transaction: only sums,
 * and a category the user cannot see is never named, it falls into "Autres".
 */

const NO_CATEGORY_KEY = '_none';

/** The user's account ids, as a SQL subquery. */
const mineAccounts = (userId: string) =>
	sql`(select account_id from account_members where user_id = ${userId})`;

/**
 * Net worth at the end of each month ("YYYY-MM"): initial balances plus everything dated up to
 * that day, on the user's accounts that are not archived. Same arithmetic as the balance of an
 * account, so transfers between two of the user's accounts cancel out.
 */
export async function netWorthSeries(
	userId: string,
	months: string[]
): Promise<{ month: string; total: number }[]> {
	if (months.length === 0) return [];
	const list = sql.join(
		months.map((m) => sql`(${m}::text)`),
		sql`, `
	);
	const rows = await db.execute<{ month: string; total: string }>(sql`
		with mine as (
			select a.id, a.initial_balance from accounts a
			where a.archived_at is null and a.id in ${mineAccounts(userId)}
		), months as (
			select m.month, ((m.month || '-01')::date + interval '1 month' - interval '1 day')::date as eom
			from (values ${list}) as m(month)
		)
		select months.month,
			(
				coalesce((select sum(mine.initial_balance) from mine), 0)
				+ coalesce((select sum(case when t.kind = 'income' then t.amount else -t.amount end)
					from transactions t
					where t.account_id in (select mine.id from mine) and t.occurred_on <= months.eom), 0)
				+ coalesce((select sum(t.amount) from transactions t
					where t.to_account_id in (select mine.id from mine) and t.occurred_on <= months.eom), 0)
			)::text as total
		from months
		order by months.month`);
	return rows.map((r) => ({ month: r.month, total: Number(r.total) }));
}

/**
 * Amount of each top-level category of the kind asked, over [from, to). Expenses count for the
 * user's own part (see `transaction_shares`): an expense without a split is the author's alone.
 * Incomes count for their author. A category the user is not a member of is gathered in "Autres".
 */
async function byCategory(
	userId: string,
	kind: 'expense' | 'income',
	from: string,
	to: string
): Promise<Slice[]> {
	const part =
		kind === 'expense'
			? sql`case
					when exists (select 1 from transaction_shares s where s.transaction_id = t.id)
						then coalesce((select s.amount from transaction_shares s
							where s.transaction_id = t.id and s.user_id = ${userId}), 0)
					when t.created_by = ${userId} then t.amount
					else 0 end`
			: sql`case when t.created_by = ${userId} then t.amount else 0 end`;
	const none = kind === 'expense' ? 'Sans catégorie' : 'Autres revenus';
	const rows = await db.execute<{ key: string; label: string; total: string }>(sql`
		select
			case when root.id is null then ${NO_CATEGORY_KEY}
				when root.id in (select category_id from category_members where user_id = ${userId})
					then root.id::text
				else ${OTHER_KEY} end as key,
			case when root.id is null then ${none}
				when root.id in (select category_id from category_members where user_id = ${userId})
					then root.name
				else ${OTHER_LABEL} end as label,
			sum(${part})::text as total
		from transactions t
		left join categories c on c.id = t.category_id
		left join categories root on root.id = coalesce(c.parent_id, c.id)
		where t.kind = ${kind}
			and t.occurred_on >= ${from}::date and t.occurred_on < ${to}::date
			and t.account_id in ${mineAccounts(userId)}
		group by 1, 2`);
	return rows
		.map((r) => ({ key: r.key, label: r.label, amount: Number(r.total) }))
		.filter((s) => s.amount > 0);
}

export const spendingByCategory = (userId: string, from: string, to: string) =>
	byCategory(userId, 'expense', from, to);

/** What went into savings: transfers the user made with a savings category. */
async function savedTotal(userId: string, from: string, to: string): Promise<number> {
	const [row] = await db.execute<{ total: string }>(sql`
		select coalesce(sum(t.amount), 0)::text as total
		from transactions t
		join categories c on c.id = t.category_id
		where t.kind = 'transfer' and c.kind = 'savings' and t.created_by = ${userId}
			and t.occurred_on >= ${from}::date and t.occurred_on < ${to}::date
			and t.account_id in ${mineAccounts(userId)}`);
	return Number(row.total);
}

/** Raw material of the cash-flow diagram, before grouping the small slices. */
export async function cashflowTotals(userId: string, from: string, to: string) {
	const [incomes, expenses, savings] = await Promise.all([
		byCategory(userId, 'income', from, to),
		byCategory(userId, 'expense', from, to),
		savedTotal(userId, from, to)
	]);
	return { incomes, expenses, savings };
}
