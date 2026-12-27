import { sql } from 'drizzle-orm';
import {
	bigint,
	bigserial,
	boolean,
	check,
	date,
	integer,
	primaryKey,
	index,
	type AnyPgColumn,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import { RECURRENCE_UNITS } from '../../recurrence.js';

/** Placeholder table so the first migration is real. Real domain tables arrive in later increments. */
export const appMeta = pgTable('app_meta', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const userRole = pgEnum('user_role', ['admin', 'member']);
export const THEMES = ['galet', 'ardoise', 'nuit', 'sepia'] as const;
export type Theme = (typeof THEMES)[number];
export const tokenKind = pgEnum('auth_token_kind', ['invite', 'reset']);

export const users = pgTable('users', {
	id: uuid('id').primaryKey().defaultRandom(),
	/** Always stored lowercase and trimmed. */
	email: text('email').notNull().unique(),
	displayName: text('display_name').notNull(),
	role: userRole('role').notNull().default('member'),
	/** Null until the invitation is accepted. */
	passwordHash: text('password_hash'),
	/** AES-256-GCM encrypted base32 secret (see crypto.ts). */
	totpSecretEnc: text('totp_secret_enc'),
	/** Null while enrolment is pending: the secret is not trusted until confirmed. */
	totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
	/** Last accepted time step, to reject replayed codes. */
	totpLastStep: bigint('totp_last_step', { mode: 'number' }),
	/** Admin-granted exemption from the second factor. */
	totpExempt: boolean('totp_exempt').notNull().default(false),
	/** Null follows the system (galet or ardoise). */
	theme: text('theme', { enum: THEMES }),
	disabledAt: timestamp('disabled_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const sessions = pgTable(
	'sessions',
	{
		/** SHA-256 of the cookie token: a database leak does not yield usable sessions. */
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		/** True between the password step and the second-factor step. */
		pending: boolean('pending').notNull().default(false),
		userAgent: text('user_agent'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

export const authTokens = pgTable(
	'auth_tokens',
	{
		/** SHA-256 of the token sent in the link. */
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		kind: tokenKind('kind').notNull(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true }),
		createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('auth_tokens_user_idx').on(t.userId)]
);

export const backupCodes = pgTable(
	'backup_codes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		codeHash: text('code_hash').notNull(),
		usedAt: timestamp('used_at', { withTimezone: true })
	},
	(t) => [unique('backup_codes_user_hash').on(t.userId, t.codeHash)]
);

/** One row per device a user can sign in with (WebAuthn). The public key is not a secret. */
export const passkeys = pgTable(
	'passkeys',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		/** base64url, as the browser sends it. */
		credentialId: text('credential_id').notNull().unique(),
		/** base64url COSE public key. */
		publicKey: text('public_key').notNull(),
		counter: bigint('counter', { mode: 'number' }).notNull().default(0),
		transports: text('transports').array(),
		name: text('name').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		lastUsedAt: timestamp('last_used_at', { withTimezone: true })
	},
	(t) => [index('passkeys_user_idx').on(t.userId)]
);

export const challengePurpose = pgEnum('webauthn_challenge_purpose', ['register', 'login']);

/** Single-use, short-lived challenges of WebAuthn ceremonies (survive a restart, refuse replays). */
export const webauthnChallenges = pgTable('webauthn_challenges', {
	id: uuid('id').primaryKey().defaultRandom(),
	purpose: challengePurpose('purpose').notNull(),
	/** Set for a registration (the signed-in user); null for a sign-in. */
	userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
	challenge: text('challenge').notNull(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
});

/** One row per browser that agreed to receive notifications. The endpoint acts as a sending right: never log it. */
export const pushSubscriptions = pgTable(
	'push_subscriptions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		endpoint: text('endpoint').notNull().unique(),
		p256dh: text('p256dh').notNull(),
		auth: text('auth').notNull(),
		/** "Chrome · Linux": lets the person recognise the device. */
		label: text('label').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
		/** Consecutive failed sends; the subscription is dropped past a limit. */
		failures: integer('failures').notNull().default(0)
	},
	(t) => [index('push_subscriptions_user_idx').on(t.userId)]
);

/** No row means every alert is on. */
export const notificationSettings = pgTable('notification_settings', {
	userId: uuid('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	envelopeOver: boolean('envelope_over').notNull().default(true),
	partnerActivity: boolean('partner_activity').notNull().default(true),
	recurrenceCreated: boolean('recurrence_created').notNull().default(true)
});

/** Alerts already sent, so that each is sent once (for example one per envelope and month). */
export const notificationLog = pgTable(
	'notification_log',
	{
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		kind: text('kind').notNull(),
		key: text('key').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.userId, t.kind, t.key] })]
);

/** Security events only. Never store passwords, tokens, codes, emails or IP addresses here. */
export const auditLog = pgTable('audit_log', {
	id: bigserial('id', { mode: 'number' }).primaryKey(),
	at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
	userId: uuid('user_id'),
	event: text('event').notNull(),
	meta: jsonb('meta')
});

export const ACCOUNT_TYPES = ['checking', 'savings', 'cash', 'card', 'investment'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const accountType = pgEnum('account_type', ACCOUNT_TYPES);

export const TRANSACTION_KINDS = ['expense', 'income', 'transfer', 'settlement'] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];
export const transactionKind = pgEnum('transaction_kind', TRANSACTION_KINDS);

export const accounts = pgTable('accounts', {
	id: uuid('id').primaryKey().defaultRandom(),
	/** Users are disabled, never deleted: an owner cannot vanish from under shared accounts. */
	ownerId: uuid('owner_id')
		.notNull()
		.references(() => users.id, { onDelete: 'restrict' }),
	name: text('name').notNull(),
	type: accountType('type').notNull(),
	/** Integer cents, may be negative (overdraft, credit card). */
	initialBalance: bigint('initial_balance', { mode: 'number' }).notNull().default(0),
	position: integer('position').notNull().default(0),
	archivedAt: timestamp('archived_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

/** Who may see and use an account. The owner is always a member. More than one member = shared. */
export const accountMembers = pgTable(
	'account_members',
	{
		accountId: uuid('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		/** Whole percent of shared expenses borne by this member. Null on every row = equal shares. */
		sharePercent: integer('share_percent')
	},
	(t) => [
		primaryKey({ columns: [t.accountId, t.userId] }),
		index('account_members_user_idx').on(t.userId),
		check(
			'account_members_share_percent',
			sql`${t.sharePercent} is null or ${t.sharePercent} between 0 and 100`
		)
	]
);

export const CATEGORY_KINDS = ['expense', 'income', 'savings'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];
export const categoryKind = pgEnum('category_kind', CATEGORY_KINDS);

/** Two levels at most (enforced by the service). A top-level expense or savings category is an
 * envelope. */
export const categories = pgTable(
	'categories',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		ownerId: uuid('owner_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		/** Null for a top-level category. */
		parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, {
			onDelete: 'restrict'
		}),
		kind: categoryKind('kind').notNull(),
		name: text('name').notNull(),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('categories_parent_idx').on(t.parentId)]
);

/** Who may see and use a top-level category and its subcategories. The owner is always a member. */
export const categoryMembers = pgTable(
	'category_members',
	{
		categoryId: uuid('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' })
	},
	(t) => [
		primaryKey({ columns: [t.categoryId, t.userId] }),
		index('category_members_user_idx').on(t.userId)
	]
);

export const transactions = pgTable(
	'transactions',
	{
		/** Generated by the client when possible, so a retried send cannot create a duplicate. */
		id: uuid('id').primaryKey().defaultRandom(),
		accountId: uuid('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		/** Destination of a transfer; null for expenses and income. */
		toAccountId: uuid('to_account_id').references(() => accounts.id, { onDelete: 'cascade' }),
		kind: transactionKind('kind').notNull(),
		/** Optional. A transfer may only carry a savings category (enforced by the service). */
		categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'restrict' }),
		/** Always positive integer cents: the kind gives the direction. */
		amount: bigint('amount', { mode: 'number' }).notNull(),
		occurredOn: date('occurred_on', { mode: 'string' }).notNull(),
		note: text('note'),
		/** Normalised by `parseTags`; everyone who sees the operation sees them. */
		tags: text('tags')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Settlement only: the member who receives the money (the author is the one who pays). */
		counterpartyId: uuid('counterparty_id').references(() => users.id, { onDelete: 'restrict' }),
		createdBy: uuid('created_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('transactions_account_date_idx').on(t.accountId, t.occurredOn),
		index('transactions_to_account_idx').on(t.toAccountId),
		index('transactions_category_idx').on(t.categoryId),
		check(
			'transactions_transfer_no_tags',
			sql`${t.kind} <> 'transfer' or cardinality(${t.tags}) = 0`
		),
		check('transactions_amount_positive', sql`${t.amount} > 0`),
		check(
			'transactions_settlement_shape',
			sql`(${t.kind} = 'settlement') = (${t.counterpartyId} is not null)
				and (${t.kind} <> 'settlement' or (cardinality(${t.tags}) = 0 and ${t.categoryId} is null))`
		),
		check(
			'transactions_transfer_target',
			sql`(${t.kind} = 'transfer') = (${t.toAccountId} is not null) and ${t.toAccountId} is distinct from ${t.accountId}`
		)
	]
);

/**
 * Who bears what in a shared expense, frozen when the expense is saved: changing the percentages
 * of an account later does not rewrite history. No rows = nothing to split (personal expense, or
 * an account with a single member). The payer is the author of the transaction.
 */
export const transactionShares = pgTable(
	'transaction_shares',
	{
		transactionId: uuid('transaction_id')
			.notNull()
			.references(() => transactions.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		amount: bigint('amount', { mode: 'number' }).notNull()
	},
	(t) => [
		primaryKey({ columns: [t.transactionId, t.userId] }),
		index('transaction_shares_user_idx').on(t.userId),
		check('transaction_shares_amount', sql`${t.amount} >= 0`)
	]
);

export const recurrenceUnit = pgEnum('recurrence_unit', RECURRENCE_UNITS);

/** A transaction created automatically at each due date. */
export const recurrences = pgTable(
	'recurrences',
	{
		/** From quick add, the id of the form: a retried send cannot create it twice. */
		id: uuid('id').primaryKey().defaultRandom(),
		accountId: uuid('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		toAccountId: uuid('to_account_id').references(() => accounts.id, { onDelete: 'cascade' }),
		kind: transactionKind('kind').notNull(),
		categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'restrict' }),
		amount: bigint('amount', { mode: 'number' }).notNull(),
		note: text('note'),
		tags: text('tags')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Expense borne by the payer alone, even on a shared account. */
		solo: boolean('solo').notNull().default(false),
		unit: recurrenceUnit('unit').notNull(),
		every: integer('every').notNull().default(1),
		/** Occurrences are counted from this date (see `occurrence`). */
		startOn: date('start_on', { mode: 'string' }).notNull(),
		nextIndex: integer('next_index').notNull(),
		nextOn: date('next_on', { mode: 'string' }).notNull(),
		/** Last possible date, inclusive. Null never ends. */
		endOn: date('end_on', { mode: 'string' }),
		/** Recorded as the author of the created transactions. */
		createdBy: uuid('created_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('recurrences_account_idx').on(t.accountId),
		index('recurrences_next_idx').on(t.nextOn),
		check('recurrences_amount_positive', sql`${t.amount} > 0`),
		check('recurrences_every_positive', sql`${t.every} > 0`),
		check(
			'recurrences_transfer_target',
			sql`(${t.kind} = 'transfer') = (${t.toAccountId} is not null) and ${t.toAccountId} is distinct from ${t.accountId}`
		),
		check(
			'recurrences_transfer_no_tags',
			sql`${t.kind} <> 'transfer' or cardinality(${t.tags}) = 0`
		)
	]
);

/**
 * Amount planned for an envelope from `month` (first day) onwards, until a later row replaces it.
 * Past months are never written, so their value cannot change afterwards.
 */
export const envelopeAllocations = pgTable(
	'envelope_allocations',
	{
		categoryId: uuid('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		month: date('month', { mode: 'string' }).notNull(),
		amount: bigint('amount', { mode: 'number' }).notNull()
	},
	(t) => [
		primaryKey({ columns: [t.categoryId, t.month] }),
		check('envelope_allocations_amount', sql`${t.amount} >= 0`)
	]
);

/** Expected income of a budget, carried forward like allocations. */
export const budgetIncomes = pgTable(
	'budget_incomes',
	{
		/** Sorted ids of the members: envelopes shared by the same people form one budget. */
		budgetKey: text('budget_key').notNull(),
		month: date('month', { mode: 'string' }).notNull(),
		amount: bigint('amount', { mode: 'number' }).notNull()
	},
	(t) => [
		primaryKey({ columns: [t.budgetKey, t.month] }),
		check('budget_incomes_amount', sql`${t.amount} >= 0`)
	]
);
