import { sql } from 'drizzle-orm';
import { listCategories } from '../categories/service.js';
import { db } from '../db/index.js';

/** Accounts the user belongs to and has not archived; aliased so the columns need no table name. */
const LIVE = (userId: string) => sql`(select a.id from accounts a where a.archived_at is null
	and a.id in (select account_id from account_members where user_id = ${userId}))`;

/**
 * Total balance of the user's accounts at the end of each month ("YYYY-MM", ascending). It matches
 * what the home page adds up, so a transfer between two of their accounts changes nothing.
 */
export async function netWorthSeries(userId: string, months: string[]): Promise<number[]> {
	if (months.length === 0) return [];
	const [initial] = await db.execute<{ total: string | null }>(sql`
		select sum(a.initial_balance) as total from accounts a
		where a.id in ${LIVE(userId)}`);
	const deltas = await db.execute<{ m: string; delta: string }>(sql`
		select to_char(t.occurred_on, 'YYYY-MM') as m,
			sum((case when t.account_id in ${LIVE(userId)}
					then case when t.kind = 'income' then t.amount else -t.amount end else 0 end)
				+ (case when t.to_account_id in ${LIVE(userId)} then t.amount else 0 end)) as delta
		from transactions t
		where t.account_id in ${LIVE(userId)} or t.to_account_id in ${LIVE(userId)}
		group by 1`);
	const byMonth = new Map(deltas.map((d) => [d.m, Number(d.delta)]));
	let running = Number(initial?.total ?? 0);
	const before = [...byMonth].filter(([m]) => m < months[0]).reduce((n, [, d]) => n + d, 0);
	running += before;
	return months.map((m) => (running += byMonth.get(m) ?? 0));
}

export type CategoryTotal = { key: string; label: string; total: number };

export const PRIVATE_LABEL = 'Autre catégorie';
export const NONE_LABEL = 'Sans catégorie';

/**
 * Operations of one kind in a month on the user's accounts, by top-level category. A category the
 * user cannot see (private to another member) is merged into one line without its name. Transfers
 * only count when they carry a category (savings), and once, from the account they leave.
 */
async function totalsByCategory(
	userId: string,
	month: string,
	kind: 'expense' | 'income' | 'transfer',
	noneLabel: string
): Promise<CategoryTotal[]> {
	const first = `${month}-01`;
	const rows = await db.execute<{ root: string | null; total: string }>(sql`
		select coalesce(c.parent_id, c.id) as root, sum(t.amount) as total
		from transactions t left join categories c on c.id = t.category_id
		where t.kind = ${kind}
			and t.account_id in (select account_id from account_members where user_id = ${userId})
			and (${kind} <> 'transfer' or t.category_id is not null)
			and t.occurred_on >= ${first}::date and t.occurred_on < ${first}::date + interval '1 month'
		group by 1`);
	const names = new Map(
		(await listCategories(userId, { archived: true }))
			.filter((c) => !c.parentId)
			.map((c) => [c.id, c.name])
	);
	const merged = new Map<string, CategoryTotal>();
	for (const r of rows) {
		const key = r.root === null ? 'none' : names.has(r.root) ? r.root : 'private';
		const label = key === 'none' ? noneLabel : key === 'private' ? PRIVATE_LABEL : names.get(key)!;
		const entry = merged.get(key) ?? { key, label, total: 0 };
		entry.total += Number(r.total);
		merged.set(key, entry);
	}
	return [...merged.values()].sort((a, b) => b.total - a.total);
}

export const spendingByCategory = (userId: string, month: string) =>
	totalsByCategory(userId, month, 'expense', NONE_LABEL);

/** Where the month's money came from and went, for the Sankey diagram. */
export async function monthFlows(userId: string, month: string) {
	const [income, expenses, savings] = await Promise.all([
		totalsByCategory(userId, month, 'income', 'Revenus'),
		totalsByCategory(userId, month, 'expense', NONE_LABEL),
		totalsByCategory(userId, month, 'transfer', 'Épargne')
	]);
	return { income, expenses, savings };
}
