import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import { proposal, shiftMonth, type AllocationMethod, type EnvelopeAmounts } from '#lib/budget.js';
import { todayParis } from '#lib/dates.js';
import { envelopeSpending } from '../accounts/spending.js';
import { listCategories, type CategoryView } from '../categories/service.js';
import { db } from '../db/index.js';
import { budgetIncomes, envelopeAllocations, users } from '../db/schema.js';

export const currentMonth = () => todayParis().slice(0, 7);
/** Months that can be written: the current one and the year that follows. */
export const isOpenMonth = (month: string) =>
	month >= currentMonth() && month <= shiftMonth(currentMonth(), 12);

export type Budget = { key: string; label: string };
export type Envelope = EnvelopeAmounts & { name: string };
export type BudgetView = {
	budgets: Budget[];
	key: string;
	month: string;
	editable: boolean;
	income: number;
	allocated: number;
	envelopes: Envelope[];
};

const keyOf = (memberIds: string[]) => [...memberIds].sort().join(',');
const isEnvelope = (c: CategoryView) => !c.parentId && c.kind !== 'income';

/** The personal budget, then one per group of people the user shares envelopes with. */
async function budgetsOf(userId: string, categories: CategoryView[]): Promise<Budget[]> {
	const shared = [
		...new Set(
			categories
				.filter((c) => isEnvelope(c) && c.memberIds.length > 1)
				.map((c) => keyOf(c.memberIds))
		)
	];
	const ids = [...new Set(shared.flatMap((k) => k.split(',')))].filter((id) => id !== userId);
	const names = ids.length
		? await db
				.select({ id: users.id, name: users.displayName })
				.from(users)
				.where(inArray(users.id, ids))
				.orderBy(asc(users.displayName))
		: [];
	return [
		{ key: userId, label: 'Perso' },
		...shared
			.map((key) => ({
				key,
				label:
					shared.length === 1
						? 'Commun'
						: `Commun · ${names
								.filter((n) => key.includes(n.id))
								.map((n) => n.name)
								.join(', ')}`
			}))
			.sort((a, b) => a.label.localeCompare(b.label, 'fr'))
	];
}

/** Planned amount of each envelope for a month: its latest row up to that month. */
async function allocationsFor(ids: string[], month: string): Promise<Map<string, number>> {
	if (ids.length === 0) return new Map();
	const rows = await db
		.selectDistinctOn([envelopeAllocations.categoryId], {
			id: envelopeAllocations.categoryId,
			amount: envelopeAllocations.amount
		})
		.from(envelopeAllocations)
		.where(
			and(
				inArray(envelopeAllocations.categoryId, ids),
				lte(envelopeAllocations.month, `${month}-01`)
			)
		)
		.orderBy(envelopeAllocations.categoryId, desc(envelopeAllocations.month));
	return new Map(rows.map((r) => [r.id, r.amount]));
}

/** `wanted` is ignored unless it is one of the user's budgets. */
export async function getBudget(
	userId: string,
	month: string,
	wanted?: string | null
): Promise<BudgetView> {
	const categories = await listCategories(userId, { archived: true });
	const budgets = await budgetsOf(userId, categories);
	const key = budgets.find((b) => b.key === wanted)?.key ?? userId;
	const mine = categories.filter((c) => isEnvelope(c) && keyOf(c.memberIds) === key);

	const previous = shiftMonth(month, -1);
	const ids = mine.map((c) => c.id);
	const [planned, plannedBefore, spent, spentBefore] = await Promise.all([
		allocationsFor(ids, month),
		allocationsFor(ids, previous),
		envelopeSpending(userId, month),
		envelopeSpending(userId, previous)
	]);

	const envelopes = mine.flatMap((c): Envelope[] => {
		const used = spent.get(c.id) ?? 0;
		// Archived envelopes disappear from the month of archiving, unless money was spent.
		const alive = !c.archivedMonth || month < c.archivedMonth;
		const allocated = alive || used > 0 ? (planned.get(c.id) ?? 0) : 0;
		const shown = used > 0 || (alive && (allocated > 0 || month >= currentMonth()));
		if (!shown) return [];
		// Nothing is overspent without a plan last month, nor by saving more than planned.
		const before = c.kind === 'expense' ? (plannedBefore.get(c.id) ?? 0) : 0;
		return [
			{
				id: c.id,
				name: c.name,
				kind: c.kind === 'savings' ? 'savings' : 'expense',
				allocated,
				spent: used,
				previousOver: before > 0 ? Math.max(0, (spentBefore.get(c.id) ?? 0) - before) : 0
			}
		];
	});

	const [income] = await db
		.select({ amount: budgetIncomes.amount })
		.from(budgetIncomes)
		.where(and(eq(budgetIncomes.budgetKey, key), lte(budgetIncomes.month, `${month}-01`)))
		.orderBy(desc(budgetIncomes.month))
		.limit(1);

	return {
		budgets,
		key,
		month,
		editable: isOpenMonth(month),
		income: income?.amount ?? 0,
		allocated: envelopes.reduce((sum, e) => sum + e.allocated, 0),
		envelopes
	};
}

async function writeAllocation(categoryId: string, month: string, amount: number) {
	await db
		.insert(envelopeAllocations)
		.values({ categoryId, month: `${month}-01`, amount })
		.onConflictDoUpdate({
			target: [envelopeAllocations.categoryId, envelopeAllocations.month],
			set: { amount }
		});
}

/** Any member of the envelope may plan it, for an open month. */
export async function setAllocation(
	userId: string,
	categoryId: string,
	month: string,
	amount: number
): Promise<boolean> {
	if (!isOpenMonth(month)) return false;
	const category = (await listCategories(userId)).find((c) => c.id === categoryId);
	if (!category || !isEnvelope(category)) return false;
	await writeAllocation(categoryId, month, amount);
	return true;
}

export async function setIncome(
	userId: string,
	key: string,
	month: string,
	amount: number
): Promise<boolean> {
	if (!isOpenMonth(month)) return false;
	const budgets = await budgetsOf(userId, await listCategories(userId, { archived: true }));
	if (!budgets.some((b) => b.key === key)) return false;
	await db
		.insert(budgetIncomes)
		.values({ budgetKey: key, month: `${month}-01`, amount })
		.onConflictDoUpdate({
			target: [budgetIncomes.budgetKey, budgetIncomes.month],
			set: { amount }
		});
	return true;
}

/** Computed again here: the amounts shown in the preview are never taken from the client. */
export async function distribute(
	userId: string,
	key: string,
	month: string,
	method: AllocationMethod
): Promise<boolean> {
	if (!isOpenMonth(month)) return false;
	const view = await getBudget(userId, month, key);
	if (view.key !== key) return false;
	for (const { id, add } of proposal(method, view.envelopes, view.income - view.allocated)) {
		const envelope = view.envelopes.find((e) => e.id === id)!;
		await writeAllocation(id, month, envelope.allocated + add);
	}
	return true;
}

export type YearRow = { month: string; planned: number; spent: number };
export type YearView = {
	budgets: Budget[];
	key: string;
	months: string[];
	envelopes: { id: string; name: string; kind: 'expense' | 'savings'; rows: YearRow[] }[];
};

/**
 * Planned and used amounts of each envelope of a budget over the 12 months ending at `month`.
 * Archived envelopes are left out unless money moved through them in the period.
 */
export async function getYear(
	userId: string,
	month: string,
	wanted?: string | null
): Promise<YearView> {
	const categories = await listCategories(userId, { archived: true });
	const budgets = await budgetsOf(userId, categories);
	const key = budgets.find((b) => b.key === wanted)?.key ?? userId;
	const mine = categories.filter((c) => isEnvelope(c) && keyOf(c.memberIds) === key);
	const months = Array.from({ length: 12 }, (_, i) => shiftMonth(month, i - 11));
	const ids = mine.map((c) => c.id);
	const perMonth = await Promise.all(
		months.map(async (m) => ({
			planned: await allocationsFor(ids, m),
			spent: await envelopeSpending(userId, m)
		}))
	);
	return {
		budgets,
		key,
		months,
		envelopes: mine.flatMap((c) => {
			const rows = months.map((m, i) => ({
				month: m,
				planned: !c.archivedMonth || m < c.archivedMonth ? (perMonth[i].planned.get(c.id) ?? 0) : 0,
				spent: perMonth[i].spent.get(c.id) ?? 0
			}));
			if (c.archived && rows.every((r) => r.spent === 0)) return [];
			return [
				{
					id: c.id,
					name: c.name,
					kind: c.kind === 'savings' ? ('savings' as const) : ('expense' as const),
					rows
				}
			];
		})
	};
}
