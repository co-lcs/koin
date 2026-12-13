import { monthLabel, shiftMonth } from '#lib/budget.js';
import { netWorthSeries, spendingByCategory } from '#lib/server/accounts/stats.js';
import { currentMonth } from '#lib/server/budget/service.js';
import { monthParam } from '#lib/server/budget/validation.js';

const WINDOW = 12;

export const load = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const wanted = monthParam.safeParse(url.searchParams.get('mois'));
	const now = currentMonth();
	// The future has no history to show.
	const month = wanted.success && wanted.data <= now ? wanted.data : now;
	const months = Array.from({ length: WINDOW }, (_, i) => shiftMonth(month, i - (WINDOW - 1)));
	const [values, categories] = await Promise.all([
		netWorthSeries(userId, months),
		spendingByCategory(userId, month)
	]);
	return {
		month,
		label: monthLabel(month),
		previous: shiftMonth(month, -1),
		next: month < now ? shiftMonth(month, 1) : null,
		months,
		values,
		categories
	};
};
