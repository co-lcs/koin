import { listRecurrences } from '#lib/server/accounts/recurrences.js';

export const load = async ({ locals }) => ({
	recurrences: (await listRecurrences(locals.user!.id)).map((r) => ({
		id: r.id,
		title:
			r.note ??
			r.categoryLabel ??
			(r.kind === 'transfer' ? 'Virement' : r.kind === 'income' ? 'Revenu' : 'Dépense'),
		accounts: r.toAccountName ? `${r.accountName} → ${r.toAccountName}` : r.accountName,
		signed: r.kind === 'income' ? r.amount : -r.amount,
		unit: r.unit,
		every: r.every,
		nextOn: r.nextOn,
		finished: r.finished,
		suspended: r.suspended
	}))
});
