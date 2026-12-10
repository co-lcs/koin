import { describe, expect, it } from 'vitest';
import { accountInput, formToObject, transactionInput } from './validation.js';

const A = '3f1d1c52-0000-4000-8000-000000000001';
const B = '3f1d1c52-0000-4000-8000-000000000002';

describe('transactionInput', () => {
	const base = {
		kind: 'expense',
		accountId: A,
		amount: '12,50',
		occurredOn: '2026-12-09',
		note: ''
	};

	it('converts the amount to cents and an empty note to null', () => {
		const r = transactionInput.parse(base);
		expect(r.amount).toBe(1250);
		expect(r.note).toBeNull();
		expect(r.toAccountId).toBeNull();
	});
	it('treats a missing note like an empty one', () => {
		const withoutNote: Record<string, unknown> = { ...base };
		delete withoutNote.note;
		expect(transactionInput.parse(withoutNote).note).toBeNull();
	});
	it('refuses zero, negative and malformed amounts', () => {
		for (const amount of ['0', '0,00', '-5', 'abc', '1,234'])
			expect(transactionInput.safeParse({ ...base, amount }).success).toBe(false);
	});
	it('normalises tags, limits them and drops them on a transfer', () => {
		expect(transactionInput.parse(base).tags).toEqual([]);
		expect(transactionInput.parse({ ...base, tags: ['Été', 'été, Ski'] }).tags).toEqual([
			'été',
			'ski'
		]);
		const many = Array.from({ length: 11 }, (_, i) => `t${i}`);
		expect(transactionInput.safeParse({ ...base, tags: many }).success).toBe(false);
		expect(transactionInput.safeParse({ ...base, tags: ['x'.repeat(31)] }).success).toBe(false);
		const transfer = { ...base, kind: 'transfer', toAccountId: B, tags: ['ski'] };
		expect(transactionInput.parse(transfer).tags).toEqual([]);
	});
	it('refuses impossible dates', () => {
		expect(transactionInput.safeParse({ ...base, occurredOn: '2026-02-31' }).success).toBe(false);
		expect(transactionInput.safeParse({ ...base, occurredOn: '09/12/2026' }).success).toBe(false);
	});
	it('requires a different destination for a transfer', () => {
		expect(transactionInput.safeParse({ ...base, kind: 'transfer' }).success).toBe(false);
		expect(transactionInput.safeParse({ ...base, kind: 'transfer', toAccountId: A }).success).toBe(
			false
		);
		const ok = transactionInput.parse({ ...base, kind: 'transfer', toAccountId: B });
		expect(ok.toAccountId).toBe(B);
	});
	it('drops a destination that is not a transfer', () => {
		expect(transactionInput.parse({ ...base, toAccountId: B }).toAccountId).toBeNull();
	});
});

describe('accountInput', () => {
	it('accepts a negative initial balance and defaults to zero', () => {
		const r = accountInput.parse({
			name: ' Carte ',
			type: 'card',
			initialBalance: '-20',
			memberIds: []
		});
		expect(r).toMatchObject({ name: 'Carte', initialBalance: -2000 });
		expect(accountInput.parse({ name: 'x', type: 'cash', memberIds: [] }).initialBalance).toBe(0);
	});
	it('rejects unknown types and blank names', () => {
		expect(accountInput.safeParse({ name: 'x', type: 'bitcoin', memberIds: [] }).success).toBe(
			false
		);
		expect(accountInput.safeParse({ name: '  ', type: 'cash', memberIds: [] }).success).toBe(false);
	});
});

describe('formToObject', () => {
	it('drops empty strings and collects multi-valued fields', () => {
		const f = new FormData();
		f.append('note', '');
		f.append('memberIds', A);
		f.append('memberIds', B);
		expect(formToObject(f, ['memberIds'])).toEqual({ memberIds: [A, B] });
		expect(formToObject(new FormData(), ['memberIds'])).toEqual({ memberIds: [] });
	});
});
