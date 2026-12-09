import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Placeholder table so the first migration is real. Real domain tables arrive in later increments. */
export const appMeta = pgTable('app_meta', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});
