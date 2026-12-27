import { sql } from 'drizzle-orm';
import { csvAmount, raw, toCsv, type Cell } from '#lib/csv.js';
import { db } from '../db/index.js';

/** The most rows one export may hold: a bound on memory, far above what a household enters. */
export const MAX_EXPORT_ROWS = 50_000;

const KIND_LABELS: Record<string, string> = {
	expense: 'Dépense',
	income: 'Revenu',
	transfer: 'Virement',
	settlement: 'Remboursement'
};

const HEADER = [
	'Date',
	'Compte',
	'Type',
	'Montant (€)',
	'Ma part (€)',
	'Catégorie',
	'Tags',
	'Note',
	'Auteur',
	'Autre compte ou bénéficiaire'
];

type Row = {
	day: string;
	kind: string;
	amount: string;
	note: string | null;
	tags: string[];
	account_name: string;
	to_name: string;
	from_mine: boolean;
	to_mine: boolean;
	category: string | null;
	author: string;
	counterparty: string | null;
	part: string | null;
};

/**
 * Every operation the user may see between two dates (inclusive), as a CSV for a French spreadsheet.
 * Visible means: on an account the user belongs to, or a transfer into one. A category or the other
 * side of a transfer is named only when the user is a member of it.
 */
export async function exportCsv(userId: string, from: string, to: string): Promise<string> {
	const mine = sql`(select account_id from account_members where user_id = ${userId})`;
	const rows = await db.execute<Row>(sql`
		select t.occurred_on::text as day, t.kind, t.amount::text as amount, t.note, t.tags,
			a.name as account_name, b.name as to_name,
			t.account_id in ${mine} as from_mine,
			coalesce(t.to_account_id in ${mine}, false) as to_mine,
			case when root.id in (select category_id from category_members where user_id = ${userId})
				then root.name end as category,
			au.display_name as author, cp.display_name as counterparty,
			case when t.kind <> 'expense' then null
				when exists (select 1 from transaction_shares s where s.transaction_id = t.id)
					then (select coalesce(sum(s.amount), 0) from transaction_shares s
						where s.transaction_id = t.id and s.user_id = ${userId})::text
				when t.created_by = ${userId} then t.amount::text
				else '0' end as part
		from transactions t
		join accounts a on a.id = t.account_id
		left join accounts b on b.id = t.to_account_id
		join users au on au.id = t.created_by
		left join users cp on cp.id = t.counterparty_id
		left join categories c on c.id = t.category_id
		left join categories root on root.id = coalesce(c.parent_id, c.id)
		where t.occurred_on between ${from}::date and ${to}::date
			and (t.account_id in ${mine} or t.to_account_id in ${mine})
		order by t.occurred_on desc, t.created_at desc
		limit ${MAX_EXPORT_ROWS}`);

	return toCsv(
		HEADER,
		rows.map((r): Cell[] => {
			const cents = Number(r.amount);
			// A transfer into the user's account only is seen from that account, as money coming in.
			const incoming = r.kind === 'transfer' && !r.from_mine;
			const signed = r.kind === 'income' || incoming ? cents : -cents;
			const other = incoming
				? 'Autre compte'
				: r.kind === 'transfer'
					? r.to_mine
						? r.to_name
						: 'Autre compte'
					: r.kind === 'settlement'
						? r.counterparty
						: null;
			return [
				r.day,
				incoming ? r.to_name : r.account_name,
				incoming ? 'Virement reçu' : (KIND_LABELS[r.kind] ?? r.kind),
				raw(csvAmount(signed)),
				r.part === null ? null : raw(csvAmount(-Number(r.part))),
				r.category,
				r.tags.join(' ') || null,
				r.note,
				r.author,
				other
			];
		})
	);
}
