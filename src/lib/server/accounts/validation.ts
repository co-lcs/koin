import { z } from 'zod';
import { parseCents } from '#lib/accounts.js';
import { RECURRENCE_UNITS } from '#lib/recurrence.js';
import { MAX_TAG_LENGTH, MAX_TAGS, parseTags } from '#lib/tags.js';
import { validPercents } from '#lib/shares.js';
import { ACCOUNT_TYPES } from '../db/schema.js';

/** Kinds a person picks in the add/edit form. A settlement has its own form. */
const FORM_KINDS = ['expense', 'income', 'transfer'] as const;

const amount = z.string().transform((v, ctx) => {
	const cents = parseCents(v);
	if (cents === null) ctx.issues.push({ code: 'custom', message: 'Montant invalide.', input: v });
	return cents ?? 0;
});

/** An optional amount that may be negative (initial balance of an account). */
const signedAmount = amount.prefault('0');

export const accountInput = z.object({
	name: z.string().trim().min(1, 'Donne un nom au compte.').max(60, 'Nom trop long (60 max).'),
	type: z.enum(ACCOUNT_TYPES, 'Type de compte inconnu.'),
	initialBalance: signedAmount,
	/** Other members than the owner (who is always a member). */
	memberIds: z.array(z.uuid()).max(20),
	/** Whole percent borne by each member (owner included). Absent = equal shares. */
	shares: z
		.record(z.uuid(), z.number().int('Pourcentage invalide.').min(0).max(100))
		.optional()
		.refine(
			(r) => !r || Object.keys(r).length === 0 || validPercents(Object.values(r)),
			'Les parts doivent faire 100 % au total.'
		)
});
export type AccountInput = z.infer<typeof accountInput>;

const tags = z
	.array(z.string().max(500))
	.max(50)
	.default([])
	.transform(parseTags)
	.refine((list) => list.length <= MAX_TAGS, `Trop de tags (${MAX_TAGS} max).`)
	.refine(
		(list) => list.every((t) => t.length <= MAX_TAG_LENGTH),
		`Tag trop long (${MAX_TAG_LENGTH} max).`
	);

export const transactionInput = z
	.object({
		id: z.uuid().optional(),
		kind: z.enum(FORM_KINDS, 'Type d’opération inconnu.'),
		accountId: z.uuid('Choisis un compte.'),
		toAccountId: z.uuid().optional(),
		/** `keep` leaves a category the editor cannot see (private to another member) in place. */
		categoryId: z.union([z.uuid(), z.literal('keep')], 'Catégorie introuvable.').optional(),
		tags,
		/** `solo`: on a shared account, the payer bears the whole expense. */
		split: z.enum(['shared', 'solo'], 'Répartition inconnue.').default('shared'),
		amount: amount.refine((c) => c > 0, 'Le montant doit être supérieur à zéro.'),
		occurredOn: z.string('Choisis une date.').pipe(z.iso.date('Date invalide.')),
		note: z
			.string()
			.trim()
			.max(200, 'Note trop longue (200 max).')
			.optional()
			.transform((v) => v || null)
	})
	.superRefine((t, ctx) => {
		if (t.kind === 'transfer') {
			if (!t.toAccountId)
				ctx.addIssue({
					code: 'custom',
					path: ['toAccountId'],
					message: 'Choisis le compte de destination.'
				});
			else if (t.toAccountId === t.accountId)
				ctx.addIssue({
					code: 'custom',
					path: ['toAccountId'],
					message: 'Les deux comptes doivent être différents.'
				});
		}
	})
	.transform((t) => ({
		...t,
		toAccountId: t.kind === 'transfer' ? t.toAccountId! : null,
		categoryId: t.categoryId ?? null,
		tags: t.kind === 'transfer' ? [] : t.tags,
		solo: t.kind === 'expense' && t.split === 'solo'
	}));
export type TransactionInput = z.infer<typeof transactionInput>;

/** Money paid back to another member: leaves one of the payer's accounts, outside the envelopes. */
export const settlementInput = z.object({
	id: z.uuid().optional(),
	accountId: z.uuid('Choisis un compte.'),
	counterpartyId: z.uuid('Choisis la personne remboursée.'),
	amount: amount.refine((c) => c > 0, 'Le montant doit être supérieur à zéro.'),
	occurredOn: z.string('Choisis une date.').pipe(z.iso.date('Date invalide.')),
	note: z
		.string()
		.trim()
		.max(200, 'Note trop longue (200 max).')
		.optional()
		.transform((v) => v || null)
});
export type SettlementInput = z.infer<typeof settlementInput>;

/** Schedule fields, read from the same form as the transaction. No `repeat` means no recurrence. */
export const scheduleInput = z.object({
	repeat: z.enum(RECURRENCE_UNITS, 'Fréquence inconnue.').optional(),
	every: z.coerce
		.number('Intervalle invalide.')
		.int('Intervalle invalide.')
		.min(1, 'Intervalle invalide.')
		.max(60, 'Intervalle trop grand (60 max).')
		.default(1),
	endOn: z.iso.date('Date de fin invalide.').optional()
});
export type ScheduleInput = z.infer<typeof scheduleInput>;

/** First error message of a failed parse, for display. */
export function firstIssue(error: z.ZodError): string {
	return error.issues[0]?.message ?? 'Données invalides.';
}

/** Fields of a FormData as a plain object; empty strings are dropped so optional fields work. */
export function formToObject(data: FormData, multi: string[] = []): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const key of new Set(data.keys())) {
		if (multi.includes(key)) out[key] = data.getAll(key).map(String);
		else {
			const v = String(data.get(key) ?? '');
			if (v !== '') out[key] = v;
		}
	}
	for (const key of multi) out[key] ??= [];
	return out;
}

/** The account form: member checkboxes plus one `share_<userId>` percentage per member. */
export function accountFormToObject(data: FormData): Record<string, unknown> {
	const out = formToObject(data, ['memberIds']);
	const shares: Record<string, number> = {};
	for (const [key, value] of data.entries()) {
		if (!key.startsWith('share_') || String(value).trim() === '') continue;
		shares[key.slice('share_'.length)] = Number(value);
	}
	if (Object.keys(shares).length > 0) out.shares = shares;
	return out;
}
