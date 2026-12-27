import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { categoryKindFor, categoryLabel } from '#lib/categories.js';
import { todayParis } from '#lib/dates.js';
import { db } from '../db/index.js';
import { categories, categoryMembers, users, type CategoryKind } from '../db/schema.js';
import type { CategoryInput, CategoryUpdate } from './validation.js';

/**
 * Every function takes the authenticated user's id. A category is visible to the members of its
 * top-level category (itself, or its parent). Only the owner changes it.
 */
// Columns are qualified by hand, for the same reason as in the accounts service.
const visibleTo = (userId: string) =>
	sql`coalesce("categories"."parent_id", "categories"."id") in
		(select category_id from category_members where user_id = ${userId})`;

export type CategoryView = {
	id: string;
	parentId: string | null;
	kind: CategoryKind;
	name: string;
	/** Includes the parent's name for a subcategory. */
	label: string;
	/** True when this category or its parent is archived. */
	archived: boolean;
	/** "YYYY-MM" of the archiving, of itself or its parent. */
	archivedMonth: string | null;
	isOwner: boolean;
	memberIds: string[];
};

const monthOf = (date: Date | null) => (date ? todayParis(date).slice(0, 7) : null);

/** Visible categories, sorted by label, each subcategory right after its parent. */
export async function listCategories(
	userId: string,
	opts: { archived?: boolean } = {}
): Promise<CategoryView[]> {
	const rows = await db
		.select({
			id: categories.id,
			parentId: categories.parentId,
			ownerId: categories.ownerId,
			kind: categories.kind,
			name: categories.name,
			archivedAt: categories.archivedAt
		})
		.from(categories)
		.where(visibleTo(userId));
	if (rows.length === 0) return [];

	const members = await db
		.select({ categoryId: categoryMembers.categoryId, userId: categoryMembers.userId })
		.from(categoryMembers)
		.where(
			inArray(
				categoryMembers.categoryId,
				rows.filter((r) => !r.parentId).map((r) => r.id)
			)
		);

	const byId = new Map(rows.map((r) => [r.id, r]));
	const collator = new Intl.Collator('fr');
	return rows
		.map((r) => {
			const parent = r.parentId ? byId.get(r.parentId) : undefined;
			const root = r.parentId ?? r.id;
			return {
				id: r.id,
				parentId: r.parentId,
				kind: r.kind,
				name: r.name,
				label: categoryLabel(r.name, parent?.name ?? null),
				archived: r.archivedAt !== null || (parent?.archivedAt ?? null) !== null,
				archivedMonth: monthOf(parent?.archivedAt ?? r.archivedAt),
				isOwner: r.ownerId === userId,
				memberIds: members.filter((m) => m.categoryId === root).map((m) => m.userId),
				sortKey: [parent?.name ?? r.name, root, parent ? r.name : '']
			};
		})
		.sort(
			(a, b) =>
				collator.compare(a.sortKey[0], b.sortKey[0]) ||
				a.sortKey[1].localeCompare(b.sortKey[1]) ||
				collator.compare(a.sortKey[2], b.sortKey[2])
		)
		.filter((c) => opts.archived || !c.archived)
		.map((c): CategoryView => ({
			id: c.id,
			parentId: c.parentId,
			kind: c.kind,
			name: c.name,
			label: c.label,
			archived: c.archived,
			archivedMonth: c.archivedMonth,
			isOwner: c.isOwner,
			memberIds: c.memberIds
		}));
}

export async function getCategory(userId: string, id: string): Promise<CategoryView | null> {
	const all = await listCategories(userId, { archived: true });
	return all.find((c) => c.id === id) ?? null;
}

/** Whether the user may put this category on an operation of that kind. */
export async function canAssign(userId: string, id: string, kind: string): Promise<boolean> {
	const category = await getCategory(userId, id);
	return !!category && !category.archived && category.kind === categoryKindFor(kind);
}

async function memberRows(userId: string, categoryId: string, ids: string[]) {
	const wanted = [...new Set(ids)].filter((id) => id !== userId);
	const found = wanted.length
		? await db
				.select({ id: users.id })
				.from(users)
				.where(and(inArray(users.id, wanted), isNull(users.disabledAt)))
		: [];
	return [userId, ...found.map((u) => u.id)].map((uid) => ({ categoryId, userId: uid }));
}

export async function createCategory(userId: string, input: CategoryInput): Promise<string> {
	const id = crypto.randomUUID();
	const members = await memberRows(userId, id, input.memberIds);
	await db.transaction(async (tx) => {
		await tx.insert(categories).values({ id, ownerId: userId, kind: input.kind, name: input.name });
		await tx.insert(categoryMembers).values(members);
	});
	return id;
}

/** Owner of an active top-level category only. It inherits the parent's kind and members. */
export async function createSubcategory(
	userId: string,
	parentId: string,
	name: string
): Promise<boolean> {
	const parent = await getCategory(userId, parentId);
	if (!parent || !parent.isOwner || parent.parentId || parent.archived) return false;
	await db.insert(categories).values({ ownerId: userId, parentId, kind: parent.kind, name });
	return true;
}

/** Owner only. Members apply to top-level categories and are ignored for subcategories. */
export async function updateCategory(
	userId: string,
	id: string,
	input: CategoryUpdate
): Promise<boolean> {
	const members = await memberRows(userId, id, input.memberIds);
	return db.transaction(async (tx) => {
		const [updated] = await tx
			.update(categories)
			.set({ name: input.name })
			.where(and(eq(categories.id, id), eq(categories.ownerId, userId)))
			.returning({ parentId: categories.parentId });
		if (!updated) return false;
		if (!updated.parentId) {
			await tx.delete(categoryMembers).where(eq(categoryMembers.categoryId, id));
			await tx.insert(categoryMembers).values(members);
		}
		return true;
	});
}

export async function setCategoryArchived(
	userId: string,
	id: string,
	archived: boolean
): Promise<boolean> {
	const rows = await db
		.update(categories)
		.set({ archivedAt: archived ? new Date() : null })
		.where(and(eq(categories.id, id), eq(categories.ownerId, userId)))
		.returning({ id: categories.id });
	return rows.length > 0;
}

/**
 * The top-level category (the envelope) of a category, and the people it belongs to. For the
 * notifications code only: it reads without a user and returns ids, never names.
 */
export async function envelopeAudience(
	categoryId: string
): Promise<{ rootId: string; memberIds: string[] } | null> {
	const [row] = await db
		.select({ parentId: categories.parentId })
		.from(categories)
		.where(eq(categories.id, categoryId))
		.limit(1);
	if (!row) return null;
	const rootId = row.parentId ?? categoryId;
	const members = await db
		.select({ id: categoryMembers.userId })
		.from(categoryMembers)
		.where(eq(categoryMembers.categoryId, rootId));
	return { rootId, memberIds: members.map((m) => m.id) };
}
