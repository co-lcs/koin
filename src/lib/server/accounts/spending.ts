import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';

/**
 * Amount used in a month ("YYYY-MM") by each envelope the user is a member of, by top-level
 * category id. Only totals leave this function: they include operations on accounts of other
 * members that the user cannot see, as long as their account belongs to a member of the envelope.
 * An expense split between members counts only for the share of the envelope's members.
 */
export async function envelopeSpending(
	userId: string,
	month: string
): Promise<Map<string, number>> {
	const first = `${month}-01`;
	const rows = await db.execute<{ root: string; total: string }>(sql`
		select coalesce(c.parent_id, c.id) as root,
			-- A split expense counts for the envelope only as much as its members bear of it.
			sum(case when exists (select 1 from transaction_shares s where s.transaction_id = t.id)
				then (select coalesce(sum(s.amount), 0) from transaction_shares s
					where s.transaction_id = t.id and s.user_id in
						(select cm2.user_id from category_members cm2
							where cm2.category_id = coalesce(c.parent_id, c.id)))
				else t.amount end) as total
		from transactions t
		join categories c on c.id = t.category_id
		where t.occurred_on >= ${first}::date and t.occurred_on < ${first}::date + interval '1 month'
			and coalesce(c.parent_id, c.id) in
				(select category_id from category_members where user_id = ${userId})
			and exists (select 1 from account_members am
				join category_members cm on cm.user_id = am.user_id
				where am.account_id = t.account_id and cm.category_id = coalesce(c.parent_id, c.id))
		group by 1`);
	return new Map(rows.map((r) => [r.root, Number(r.total)]));
}
