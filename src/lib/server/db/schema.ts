import {
	bigint,
	bigserial,
	boolean,
	index,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';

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

/** Security events only. Never store passwords, tokens, codes, emails or IP addresses here. */
export const auditLog = pgTable('audit_log', {
	id: bigserial('id', { mode: 'number' }).primaryKey(),
	at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
	userId: uuid('user_id'),
	event: text('event').notNull(),
	meta: jsonb('meta')
});
