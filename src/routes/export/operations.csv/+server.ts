import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { centsToCsv, toCsv } from '#lib/csv.js';
import { exportTransactions } from '#lib/server/accounts/service.js';

const KINDS = { expense: 'Dépense', income: 'Revenu', transfer: 'Virement' } as const;
const range = z.object({
	du: z.iso.date().optional(),
	au: z.iso.date().optional()
});

export const GET = async ({ locals, url }) => {
	const parsed = range.safeParse({
		du: url.searchParams.get('du') || undefined,
		au: url.searchParams.get('au') || undefined
	});
	if (!parsed.success) error(400, 'Dates invalides');
	const rows = await exportTransactions(locals.user!.id, {
		from: parsed.data.du,
		to: parsed.data.au
	});
	const body = toCsv(
		['Date', 'Compte', 'Type', 'Montant', 'Catégorie', 'Note', 'Tags', 'Vers le compte', 'Auteur'],
		rows.map((r) => [
			r.occurredOn,
			r.accountName,
			KINDS[r.kind],
			{ raw: centsToCsv(r.signed) },
			r.categoryLabel ?? '',
			r.note ?? '',
			r.tags.join(' '),
			r.toAccountName ?? '',
			r.authorName
		])
	);
	return new Response(body, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="koin-operations.csv"',
			'cache-control': 'private, no-store'
		}
	});
};
