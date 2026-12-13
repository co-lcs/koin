import { monthLabel, OFTEN_OVER_MIN, overMonths, shiftMonth } from '#lib/budget.js';
import { monthFlows, netWorthSeries, spendingByCategory } from '#lib/server/accounts/stats.js';
import { currentMonth, getYear } from '#lib/server/budget/service.js';
import { monthParam } from '#lib/server/budget/validation.js';

const WINDOW = 12;

export const load = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const wanted = monthParam.safeParse(url.searchParams.get('mois'));
	const now = currentMonth();
	// The future has no history to show.
	const month = wanted.success && wanted.data <= now ? wanted.data : now;
	const months = Array.from({ length: WINDOW }, (_, i) => shiftMonth(month, i - (WINDOW - 1)));
	const [values, categories, flows, year] = await Promise.all([
		netWorthSeries(userId, months),
		spendingByCategory(userId, month),
		monthFlows(userId, month),
		getYear(userId, month, url.searchParams.get('budget'))
	]);
	const envelopes = year.envelopes.map((e) => ({
		...e,
		over: e.kind === 'expense' ? overMonths(e.rows) : 0
	}));
	const picked = envelopes.find((e) => e.id === url.searchParams.get('enveloppe'));
	return {
		month,
		label: monthLabel(month),
		previous: shiftMonth(month, -1),
		next: month < now ? shiftMonth(month, 1) : null,
		months,
		values,
		categories,
		flows,
		closed: month < now,
		monthRows: year.envelopes
			.map((e) => ({ id: e.id, name: e.name, kind: e.kind, ...e.rows[e.rows.length - 1] }))
			.filter((r) => r.planned > 0 || r.spent > 0),
		budgets: year.budgets,
		budget: year.key,
		envelopes: envelopes.map(({ id, name }) => ({ id, name })),
		often: envelopes
			.filter((e) => e.over >= OFTEN_OVER_MIN)
			.map(({ id, name, over }) => ({ id, name, over })),
		oftenOf: year.months.length - 1,
		selected: picked ?? envelopes.find((e) => e.over >= OFTEN_OVER_MIN) ?? envelopes[0] ?? null
	};
};
