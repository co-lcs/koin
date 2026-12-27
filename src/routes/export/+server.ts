import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { shiftMonth } from '#lib/budget.js';
import { todayParis } from '#lib/dates.js';
import { exportCsv } from '#lib/server/accounts/export.js';

const MAX_SPAN_DAYS = 3660;
const day = z.iso.date('Date invalide.');
const range = z
	.object({ du: day, au: day })
	.refine((r) => r.du <= r.au, 'La date de début doit précéder la date de fin.')
	.refine(
		(r) => (Date.parse(r.au) - Date.parse(r.du)) / 86_400_000 <= MAX_SPAN_DAYS,
		'La période est trop longue (10 ans au plus).'
	);

/** Operations the signed-in user can see, between two dates, as a spreadsheet-friendly CSV. */
export const GET = async ({ locals, url }) => {
	const today = todayParis();
	const parsed = range.safeParse({
		du: url.searchParams.get('du') ?? `${shiftMonth(today.slice(0, 7), -11)}-01`,
		au: url.searchParams.get('au') ?? today
	});
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Période invalide.');
	const { du, au } = parsed.data;

	const body = await exportCsv(locals.user!.id, du, au);
	return new Response(body, {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			// Only dates in the name: nothing about the person or the data.
			'Content-Disposition': `attachment; filename="koin-operations-${du}-${au}.csv"`,
			'Cache-Control': 'no-store'
		}
	});
};
