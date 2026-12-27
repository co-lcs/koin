import { todayParis } from '#lib/dates.js';
import { buildCashflow, periodEndingAt, parsePeriod, topSlices } from '#lib/reports.js';
import {
	cashflowTotals,
	netWorthSeries,
	spendingByCategory
} from '#lib/server/accounts/reports.js';
import { budgetSeries } from '#lib/server/budget/service.js';

export const load = async ({ locals, url }) => {
	const userId = locals.user!.id;
	const today = todayParis();
	const count = parsePeriod(url.searchParams.get('periode'));
	const period = periodEndingAt(today, count);

	const [netWorth, spending, cashflow, budget] = await Promise.all([
		netWorthSeries(userId, period.months),
		spendingByCategory(userId, period.from, period.to),
		cashflowTotals(userId, period.from, period.to),
		budgetSeries(userId, period.months, url.searchParams.get('budget'))
	]);

	return {
		period: String(count),
		months: period.months,
		netWorth,
		categories: topSlices(spending, 5),
		flow: buildCashflow({
			incomes: topSlices(cashflow.incomes, 4),
			expenses: topSlices(cashflow.expenses, 6),
			savings: cashflow.savings
		}),
		budget,
		exportFrom: period.from,
		exportTo: today
	};
};
